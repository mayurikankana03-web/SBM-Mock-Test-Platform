/*
  # Migration 12 — attempt rules, security hardening, subject packages, contact, settings

  Run AFTER migrations 01-11. Never edits earlier migrations.

  ## 1. Test attempts
  - mock_tests.max_attempts: NULL now means UNLIMITED (a number > 0 is a limit).
    Old rows with 0 or less become NULL (unlimited).
  - start_test_attempt: resumes an open attempt instead of creating duplicates,
    counts only finished attempts, checks account status + subject access.
  - get_attempt_questions / save_answers / submit_test_attempt /
    auto_submit_test_attempt / get_attempt_review: all server-side.
  - Timer is enforced by the database (30 second grace).
  - Scoring is calculated only in PostgreSQL; unanswered questions are counted.

  ## 2. Security fixes
  - Students could read question_options.is_correct (answer leak) -> fixed.
  - Students could UPDATE their own test_attempts score/status -> fixed.
  - Students could rewrite attempt_answers marks and call grade_attempt -> fixed.
  - Pending teachers could approve themselves via teacher_profiles -> fixed.
  - Suspended users could re-activate themselves via profiles -> fixed.
  - Teachers could write questions for any subject -> now limited to assigned subjects.
  - Students could read unpublished tests, all questions and explanations -> fixed.

  ## 3. Packages
  - packages.subject_limit (NULL = all subjects). One-subject and three-subject
    packages added. subscriptions store the chosen subjects.

  ## 4. New tables
  - contact_messages (public insert, admin read)
  - site_settings (admin edit; payment_* keys are readable by signed-in users only)

  ## 5. Other
  - question_options.image_url for option images
*/

-- ============================================================
-- 0. Cleanup of legacy data so new constraints can be created
-- ============================================================
UPDATE public.mock_tests SET max_attempts = NULL WHERE max_attempts IS NOT NULL AND max_attempts <= 0;

UPDATE public.test_attempts
   SET status = 'abandoned'
 WHERE status = 'in_progress'
   AND id NOT IN (
     SELECT DISTINCT ON (test_id, student_id) id
       FROM public.test_attempts
      WHERE status = 'in_progress'
      ORDER BY test_id, student_id, started_at DESC
   );

-- ============================================================
-- 1. Columns, constraints, indexes
-- ============================================================
ALTER TABLE public.mock_tests ALTER COLUMN max_attempts DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mock_tests_max_attempts_positive') THEN
    ALTER TABLE public.mock_tests
      ADD CONSTRAINT mock_tests_max_attempts_positive CHECK (max_attempts IS NULL OR max_attempts > 0);
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS test_attempts_one_active_idx
  ON public.test_attempts (test_id, student_id) WHERE status = 'in_progress';

ALTER TABLE public.question_options ADD COLUMN IF NOT EXISTS image_url text;

ALTER TABLE public.packages
  ADD COLUMN IF NOT EXISTS subject_limit integer CHECK (subject_limit IS NULL OR subject_limit > 0);

ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS all_subjects boolean NOT NULL DEFAULT true;
ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS subject_ids uuid[] NOT NULL DEFAULT '{}';
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS subject_ids uuid[] NOT NULL DEFAULT '{}';

-- ============================================================
-- 2. Profile / teacher protection triggers
--    auth.uid() IS NULL means SQL editor or service role: allowed.
-- ============================================================
CREATE OR REPLACE FUNCTION public.protect_profile_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Only administrators can change user roles';
    END IF;
    IF NEW.account_status IS DISTINCT FROM OLD.account_status THEN
      RAISE EXCEPTION 'Only administrators can change account status';
    END IF;
    IF NEW.subscription_status IS DISTINCT FROM OLD.subscription_status
       AND COALESCE(current_setting('app.allow_subscription_change', true), '') <> 'on' THEN
      RAISE EXCEPTION 'Only administrators can change subscription status';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_teacher_profile_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF NEW.status IS DISTINCT FROM OLD.status
       OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
       OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
       OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason
       OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RAISE EXCEPTION 'Only administrators can change teacher approval details';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_teacher_profile_fields_trigger ON public.teacher_profiles;
CREATE TRIGGER protect_teacher_profile_fields_trigger
  BEFORE UPDATE ON public.teacher_profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_teacher_profile_fields();

-- ============================================================
-- 3. Subject access helpers
-- ============================================================
CREATE OR REPLACE FUNCTION public.user_has_subject_access(p_user_id uuid, p_subject_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    EXISTS (
      SELECT 1 FROM public.subscriptions s
       WHERE s.user_id = p_user_id
         AND s.status = 'active'
         AND s.starts_at <= now()
         AND s.ends_at > now()
         AND (s.all_subjects OR (p_subject_id IS NOT NULL AND p_subject_id = ANY (s.subject_ids)))
    )
    OR EXISTS (
      -- legacy flag set by an admin before subscriptions existed
      SELECT 1 FROM public.profiles p
       WHERE p.id = p_user_id
         AND p.subscription_status
         AND NOT EXISTS (SELECT 1 FROM public.subscriptions s2 WHERE s2.user_id = p.id)
    );
$$;

REVOKE ALL ON FUNCTION public.user_has_subject_access(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_my_access()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_all boolean := false;
  v_ids uuid[] := '{}';
  v_ends timestamptz;
  v_legacy boolean := false;
  v_has_rows boolean := false;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('active', false, 'all_subjects', false, 'subject_ids', '[]'::jsonb, 'ends_at', NULL);
  END IF;

  SELECT COALESCE(bool_or(s.all_subjects), false), max(s.ends_at)
    INTO v_all, v_ends
    FROM public.subscriptions s
   WHERE s.user_id = auth.uid() AND s.status = 'active' AND s.starts_at <= now() AND s.ends_at > now();

  SELECT COALESCE(array_agg(DISTINCT sid), '{}'::uuid[])
    INTO v_ids
    FROM public.subscriptions s, unnest(s.subject_ids) AS sid
   WHERE s.user_id = auth.uid() AND s.status = 'active' AND s.starts_at <= now() AND s.ends_at > now();

  SELECT EXISTS (SELECT 1 FROM public.subscriptions WHERE user_id = auth.uid()) INTO v_has_rows;
  SELECT COALESCE(subscription_status, false) INTO v_legacy FROM public.profiles WHERE id = auth.uid();

  IF v_legacy AND NOT v_has_rows THEN
    v_all := true;
  END IF;

  RETURN jsonb_build_object(
    'active', (v_all OR cardinality(v_ids) > 0),
    'all_subjects', v_all,
    'subject_ids', to_jsonb(v_ids),
    'ends_at', v_ends
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.can_access_test(p_test_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_test public.mock_tests;
BEGIN
  SELECT * INTO v_test FROM public.mock_tests WHERE id = p_test_id AND is_published;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  IF v_test.is_free THEN
    RETURN true;
  END IF;
  RETURN public.user_has_subject_access(auth.uid(), v_test.subject_id);
END;
$$;

CREATE OR REPLACE FUNCTION public._normalize_subjects(p_limit integer, p_ids uuid[])
RETURNS uuid[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ids uuid[];
  v_valid integer;
  v_required integer;
BEGIN
  IF p_limit IS NULL THEN
    RETURN '{}'::uuid[];
  END IF;

  SELECT COALESCE(array_agg(DISTINCT x), '{}'::uuid[])
    INTO v_ids
    FROM unnest(COALESCE(p_ids, '{}'::uuid[])) AS x;

  SELECT count(*) INTO v_valid FROM public.subjects WHERE id = ANY (v_ids) AND is_active;
  IF v_valid <> cardinality(v_ids) THEN
    RAISE EXCEPTION 'One or more selected subjects are not available';
  END IF;

  SELECT LEAST(p_limit, count(*)) INTO v_required FROM public.subjects WHERE is_active;
  IF cardinality(v_ids) <> v_required THEN
    RAISE EXCEPTION 'Please select exactly % subject(s)', v_required;
  END IF;

  RETURN v_ids;
END;
$$;

REVOKE ALL ON FUNCTION public._normalize_subjects(integer, uuid[]) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.get_my_access() TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_access_test(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.get_my_access() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_access_test(uuid) FROM PUBLIC, anon;

-- ============================================================
-- 4. Payment / subscription functions with subject scope
-- ============================================================
DROP FUNCTION IF EXISTS public.submit_payment(uuid, text, text, text);
DROP FUNCTION IF EXISTS public.admin_grant_subscription(uuid, uuid, integer);

CREATE OR REPLACE FUNCTION public.submit_payment(
  p_package_id uuid,
  p_coupon_code text DEFAULT NULL,
  p_reference text DEFAULT '',
  p_method text DEFAULT 'upi',
  p_subject_ids uuid[] DEFAULT '{}'
)
RETURNS public.payments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text;
  v_status text;
  v_pkg public.packages;
  v_c public.coupons;
  v_discount numeric := 0;
  v_final numeric;
  v_pay public.payments;
  v_start timestamptz;
  v_subjects uuid[];
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT role, account_status INTO v_role, v_status FROM public.profiles WHERE id = v_uid;
  IF v_role IS DISTINCT FROM 'student' THEN
    RAISE EXCEPTION 'Only students can purchase packages';
  END IF;
  IF v_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'Your account is not active';
  END IF;

  SELECT * INTO v_pkg FROM public.packages WHERE id = p_package_id AND is_active;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Package not available';
  END IF;

  v_subjects := public._normalize_subjects(v_pkg.subject_limit, p_subject_ids);

  IF EXISTS (SELECT 1 FROM public.payments WHERE user_id = v_uid AND status = 'pending') THEN
    RAISE EXCEPTION 'You already have a payment waiting for verification';
  END IF;

  IF p_coupon_code IS NOT NULL AND length(trim(p_coupon_code)) > 0 THEN
    SELECT * INTO v_c FROM public.coupons
     WHERE upper(code) = upper(trim(p_coupon_code))
     FOR UPDATE;
    IF NOT FOUND OR NOT v_c.is_active
       OR v_c.valid_from > now()
       OR (v_c.valid_until IS NOT NULL AND v_c.valid_until < now())
       OR (v_c.max_uses IS NOT NULL AND v_c.used_count >= v_c.max_uses)
       OR (v_c.package_id IS NOT NULL AND v_c.package_id <> p_package_id)
       OR EXISTS (SELECT 1 FROM public.payments
                  WHERE user_id = v_uid AND coupon_id = v_c.id AND status IN ('pending', 'paid')) THEN
      RAISE EXCEPTION 'Coupon is not valid';
    END IF;
    v_discount := public._coupon_discount(v_c, v_pkg.price);
    UPDATE public.coupons SET used_count = used_count + 1 WHERE id = v_c.id;
  END IF;

  v_final := v_pkg.price - v_discount;

  IF v_final > 0 AND length(trim(COALESCE(p_reference, ''))) < 4 THEN
    RAISE EXCEPTION 'Please enter your payment reference / transaction ID';
  END IF;

  INSERT INTO public.payments (
    user_id, package_id, coupon_id, package_name,
    original_amount, discount_amount, amount, method, reference, status,
    reviewed_at, subject_ids
  ) VALUES (
    v_uid, v_pkg.id, v_c.id, v_pkg.name,
    v_pkg.price, v_discount, v_final,
    CASE WHEN v_final = 0 THEN 'free' ELSE COALESCE(NULLIF(trim(p_method), ''), 'upi') END,
    trim(COALESCE(p_reference, '')),
    CASE WHEN v_final = 0 THEN 'paid' ELSE 'pending' END,
    CASE WHEN v_final = 0 THEN now() ELSE NULL END,
    v_subjects
  ) RETURNING * INTO v_pay;

  IF v_final = 0 THEN
    SELECT COALESCE(max(ends_at), now()) INTO v_start
      FROM public.subscriptions
     WHERE user_id = v_uid AND status = 'active' AND ends_at > now();

    INSERT INTO public.subscriptions (
      user_id, package_id, payment_id, package_name, source,
      starts_at, ends_at, created_by, all_subjects, subject_ids
    ) VALUES (
      v_uid, v_pkg.id, v_pay.id, v_pkg.name,
      CASE WHEN v_c.id IS NULL THEN 'payment' ELSE 'coupon' END,
      v_start, v_start + make_interval(days => v_pkg.duration_days), v_uid,
      (cardinality(v_subjects) = 0), v_subjects
    );

    PERFORM public._sync_subscription_flag(v_uid);
  ELSE
    INSERT INTO public.notifications (title, message, audience, target_user_id, type, created_by)
    VALUES ('Payment received',
            'We received your payment reference for ' || v_pkg.name || '. Premium access will be activated as soon as it is verified.',
            'user', v_uid, 'info', NULL);
  END IF;

  RETURN v_pay;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_review_payment(
  p_payment_id uuid,
  p_approve boolean,
  p_note text DEFAULT ''
)
RETURNS public.payments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pay public.payments;
  v_pkg public.packages;
  v_start timestamptz;
  v_days integer;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can review payments';
  END IF;

  SELECT * INTO v_pay FROM public.payments WHERE id = p_payment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment not found';
  END IF;
  IF v_pay.status <> 'pending' THEN
    RAISE EXCEPTION 'This payment has already been reviewed';
  END IF;

  IF p_approve THEN
    SELECT * INTO v_pkg FROM public.packages WHERE id = v_pay.package_id;
    v_days := COALESCE(v_pkg.duration_days, 30);

    SELECT COALESCE(max(ends_at), now()) INTO v_start
      FROM public.subscriptions
     WHERE user_id = v_pay.user_id AND status = 'active' AND ends_at > now();

    INSERT INTO public.subscriptions (
      user_id, package_id, payment_id, package_name, source,
      starts_at, ends_at, created_by, all_subjects, subject_ids
    ) VALUES (
      v_pay.user_id, v_pay.package_id, v_pay.id, v_pay.package_name, 'payment',
      v_start, v_start + make_interval(days => v_days), auth.uid(),
      (cardinality(v_pay.subject_ids) = 0), v_pay.subject_ids
    );

    UPDATE public.payments
       SET status = 'paid', admin_note = COALESCE(p_note, ''), reviewed_by = auth.uid(), reviewed_at = now()
     WHERE id = v_pay.id
     RETURNING * INTO v_pay;

    PERFORM public._sync_subscription_flag(v_pay.user_id);

    INSERT INTO public.notifications (title, message, audience, target_user_id, type, created_by)
    VALUES ('Premium activated',
            'Your payment for ' || v_pay.package_name || ' was verified. Your premium tests are now unlocked.',
            'user', v_pay.user_id, 'success', auth.uid());
  ELSE
    UPDATE public.payments
       SET status = 'rejected', admin_note = COALESCE(p_note, ''), reviewed_by = auth.uid(), reviewed_at = now()
     WHERE id = v_pay.id
     RETURNING * INTO v_pay;

    IF v_pay.coupon_id IS NOT NULL THEN
      UPDATE public.coupons SET used_count = GREATEST(used_count - 1, 0) WHERE id = v_pay.coupon_id;
    END IF;

    INSERT INTO public.notifications (title, message, audience, target_user_id, type, created_by)
    VALUES ('Payment could not be verified',
            'We could not verify your payment for ' || v_pay.package_name || '.'
              || CASE WHEN length(COALESCE(p_note, '')) > 0 THEN ' Reason: ' || p_note ELSE '' END
              || ' Please check the details and try again.',
            'user', v_pay.user_id, 'warning', auth.uid());
  END IF;

  INSERT INTO public.audit_log (actor_id, target_id, action, old_status, new_status, reason)
  VALUES (auth.uid(), v_pay.user_id,
          CASE WHEN p_approve THEN 'payment_approved' ELSE 'payment_rejected' END,
          'pending', v_pay.status, COALESCE(p_note, ''));

  RETURN v_pay;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_grant_subscription(
  p_user_id uuid,
  p_package_id uuid DEFAULT NULL,
  p_days integer DEFAULT NULL,
  p_subject_ids uuid[] DEFAULT '{}'
)
RETURNS public.subscriptions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pkg public.packages;
  v_days integer;
  v_start timestamptz;
  v_sub public.subscriptions;
  v_subjects uuid[] := '{}';
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can grant subscriptions';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id AND role = 'student') THEN
    RAISE EXCEPTION 'Student not found';
  END IF;

  IF p_package_id IS NOT NULL THEN
    SELECT * INTO v_pkg FROM public.packages WHERE id = p_package_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Package not found';
    END IF;
    v_subjects := public._normalize_subjects(v_pkg.subject_limit, p_subject_ids);
  ELSIF cardinality(COALESCE(p_subject_ids, '{}'::uuid[])) > 0 THEN
    v_subjects := p_subject_ids;
  END IF;

  v_days := COALESCE(p_days, v_pkg.duration_days, 30);
  IF v_days <= 0 THEN
    RAISE EXCEPTION 'Duration must be positive';
  END IF;

  SELECT COALESCE(max(ends_at), now()) INTO v_start
    FROM public.subscriptions
   WHERE user_id = p_user_id AND status = 'active' AND ends_at > now();

  INSERT INTO public.subscriptions (
    user_id, package_id, package_name, source, starts_at, ends_at, created_by, all_subjects, subject_ids
  ) VALUES (
    p_user_id, v_pkg.id, COALESCE(v_pkg.name, 'Manual grant'), 'admin_grant',
    v_start, v_start + make_interval(days => v_days), auth.uid(),
    (cardinality(v_subjects) = 0), v_subjects
  )
  RETURNING * INTO v_sub;

  PERFORM public._sync_subscription_flag(p_user_id);

  INSERT INTO public.notifications (title, message, audience, target_user_id, type, created_by)
  VALUES ('Premium access granted',
          'An administrator granted you premium access for ' || v_days || ' days.',
          'user', p_user_id, 'success', auth.uid());

  INSERT INTO public.audit_log (actor_id, target_id, action, old_status, new_status, reason)
  VALUES (auth.uid(), p_user_id, 'subscription_granted', 'free', 'premium', v_days || ' days');

  RETURN v_sub;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_payment(uuid, text, text, text, uuid[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_grant_subscription(uuid, uuid, integer, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_payment(uuid, text, text, text, uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_grant_subscription(uuid, uuid, integer, uuid[]) TO authenticated;

-- ============================================================
-- 5. Attempt engine
-- ============================================================
CREATE OR REPLACE FUNCTION public._attempt_deadline(p_attempt_id uuid)
RETURNS timestamptz
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN t.timer_enabled
              THEN a.started_at + make_interval(mins => t.duration_minutes)
              ELSE NULL END
    FROM public.test_attempts a
    JOIN public.mock_tests t ON t.id = a.test_id
   WHERE a.id = p_attempt_id;
$$;

CREATE OR REPLACE FUNCTION public._attempt_is_open(p_attempt_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((
    SELECT a.status = 'in_progress'
           AND (public._attempt_deadline(a.id) IS NULL
                OR now() <= public._attempt_deadline(a.id) + interval '30 seconds')
      FROM public.test_attempts a
     WHERE a.id = p_attempt_id
  ), false);
$$;

CREATE OR REPLACE FUNCTION public._finalize_attempt(p_attempt_id uuid, p_status text)
RETURNS public.test_attempts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_attempt public.test_attempts;
  v_deadline timestamptz;
  v_sub_at timestamptz := now();
  v_status text := p_status;
  v_total numeric := 0;
  v_score numeric := 0;
  v_correct integer := 0;
  v_wrong integer := 0;
  v_unans integer := 0;
  v_pct numeric := 0;
BEGIN
  SELECT * INTO v_attempt FROM public.test_attempts WHERE id = p_attempt_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attempt not found';
  END IF;

  -- already finished: return as is (makes double submits harmless)
  IF v_attempt.status <> 'in_progress' THEN
    RETURN v_attempt;
  END IF;

  v_deadline := public._attempt_deadline(p_attempt_id);
  IF v_deadline IS NOT NULL AND now() > v_deadline THEN
    v_sub_at := v_deadline;
    v_status := 'auto_submitted';
  END IF;

  -- make sure every question has an answer row (unanswered ones count as unanswered)
  INSERT INTO public.attempt_answers (attempt_id, question_id)
  SELECT p_attempt_id, mtq.question_id
    FROM public.mock_test_questions mtq
   WHERE mtq.test_id = v_attempt.test_id
  ON CONFLICT (attempt_id, question_id) DO NOTHING;

  UPDATE public.attempt_answers aa
     SET is_answered = (aa.selected_option_id IS NOT NULL),
         is_correct = COALESCE((
           SELECT o.is_correct FROM public.question_options o
            WHERE o.id = aa.selected_option_id AND o.question_id = aa.question_id
         ), false),
         marks_awarded = CASE
           WHEN aa.selected_option_id IS NULL THEN 0
           WHEN COALESCE((
             SELECT o.is_correct FROM public.question_options o
              WHERE o.id = aa.selected_option_id AND o.question_id = aa.question_id
           ), false) THEN mtq.marks
           ELSE -mtq.negative_marks
         END
    FROM public.mock_test_questions mtq
   WHERE aa.attempt_id = p_attempt_id
     AND mtq.test_id = v_attempt.test_id
     AND mtq.question_id = aa.question_id;

  SELECT COALESCE(SUM(mtq.marks), 0),
         COALESCE(SUM(aa.marks_awarded), 0),
         COUNT(*) FILTER (WHERE aa.is_correct),
         COUNT(*) FILTER (WHERE aa.is_answered AND NOT aa.is_correct),
         COUNT(*) FILTER (WHERE NOT aa.is_answered)
    INTO v_total, v_score, v_correct, v_wrong, v_unans
    FROM public.mock_test_questions mtq
    LEFT JOIN public.attempt_answers aa
           ON aa.question_id = mtq.question_id AND aa.attempt_id = p_attempt_id
   WHERE mtq.test_id = v_attempt.test_id;

  IF v_total > 0 THEN
    v_pct := ROUND((GREATEST(v_score, 0) / v_total) * 100, 2);
  END IF;

  UPDATE public.test_attempts
     SET status = v_status,
         submitted_at = v_sub_at,
         score = v_score,
         total_marks = v_total,
         percentage = v_pct,
         correct_count = v_correct,
         wrong_count = v_wrong,
         unanswered_count = v_unans,
         time_taken_seconds = GREATEST(0, EXTRACT(EPOCH FROM (v_sub_at - started_at))::integer)
   WHERE id = p_attempt_id
   RETURNING * INTO v_attempt;

  RETURN v_attempt;
END;
$$;

REVOKE ALL ON FUNCTION public._attempt_deadline(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._attempt_is_open(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._finalize_attempt(uuid, text) FROM PUBLIC, anon, authenticated;

-- old grading function must not be callable by clients
REVOKE ALL ON FUNCTION public.grade_attempt(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.start_test_attempt(p_test_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text;
  v_acc text;
  v_test public.mock_tests;
  v_open public.test_attempts;
  v_done integer;
  v_qcount integer;
  v_total numeric;
  v_attempt_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Please sign in to start a test';
  END IF;

  SELECT role, account_status INTO v_role, v_acc FROM public.profiles WHERE id = v_uid;
  IF v_role IS DISTINCT FROM 'student' THEN
    RAISE EXCEPTION 'Only students can attempt tests';
  END IF;
  IF v_acc IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'Your account is not active';
  END IF;

  SELECT * INTO v_test FROM public.mock_tests WHERE id = p_test_id AND is_published;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Test not found or not published';
  END IF;

  -- one start at a time per student and test (stops double-tap duplicates)
  PERFORM pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_test_id::text, 0));

  IF NOT v_test.is_free AND NOT public.user_has_subject_access(v_uid, v_test.subject_id) THEN
    RAISE EXCEPTION 'This is a premium test. Please subscribe to a package that includes this subject.';
  END IF;

  SELECT count(*), COALESCE(sum(marks), 0) INTO v_qcount, v_total
    FROM public.mock_test_questions WHERE test_id = p_test_id;
  IF v_qcount = 0 THEN
    RAISE EXCEPTION 'This test has no questions yet';
  END IF;

  -- resume the open attempt if there is one, close it if its time is over
  SELECT * INTO v_open FROM public.test_attempts
   WHERE test_id = p_test_id AND student_id = v_uid AND status = 'in_progress'
   ORDER BY started_at DESC LIMIT 1;

  IF FOUND THEN
    IF public._attempt_is_open(v_open.id) THEN
      UPDATE public.test_attempts SET status = 'abandoned'
       WHERE test_id = p_test_id AND student_id = v_uid AND status = 'in_progress' AND id <> v_open.id;
      RETURN v_open.id;
    END IF;
    PERFORM public._finalize_attempt(v_open.id, 'auto_submitted');
  END IF;

  -- only finished attempts use up the allowance; NULL = unlimited
  SELECT count(*) INTO v_done FROM public.test_attempts
   WHERE test_id = p_test_id AND student_id = v_uid AND status IN ('submitted', 'auto_submitted');

  IF v_test.max_attempts IS NOT NULL AND v_done >= v_test.max_attempts THEN
    RAISE EXCEPTION 'You have used all % attempt(s) allowed for this test.', v_test.max_attempts;
  END IF;

  INSERT INTO public.test_attempts (test_id, student_id, status, total_marks, started_at)
  VALUES (p_test_id, v_uid, 'in_progress', v_total, now())
  RETURNING id INTO v_attempt_id;

  RETURN v_attempt_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_attempt_questions(p_attempt_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_a public.test_attempts;
  v_t public.mock_tests;
  v_deadline timestamptz;
  v_questions jsonb;
  v_answers jsonb;
BEGIN
  SELECT * INTO v_a FROM public.test_attempts WHERE id = p_attempt_id AND student_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attempt not found';
  END IF;

  IF v_a.status = 'in_progress' AND NOT public._attempt_is_open(p_attempt_id) THEN
    v_a := public._finalize_attempt(p_attempt_id, 'auto_submitted');
  END IF;

  IF v_a.status <> 'in_progress' THEN
    RETURN jsonb_build_object('attempt_id', v_a.id, 'status', v_a.status);
  END IF;

  SELECT * INTO v_t FROM public.mock_tests WHERE id = v_a.test_id;
  v_deadline := public._attempt_deadline(p_attempt_id);

  SELECT COALESCE(jsonb_agg(
           jsonb_build_object(
             'question_id', q.id,
             'question_type', q.question_type,
             'question_text', q.question_text,
             'question_text_asm', q.question_text_asm,
             'question_text_hin', q.question_text_hin,
             'image_url', q.image_url,
             'marks', mtq.marks,
             'negative_marks', mtq.negative_marks,
             'options', (
               SELECT COALESCE(jsonb_agg(
                        jsonb_build_object(
                          'id', o.id,
                          'label', o.option_label,
                          'text', o.option_text,
                          'text_asm', o.option_text_asm,
                          'text_hin', o.option_text_hin,
                          'image_url', o.image_url
                        ) ORDER BY o.display_order), '[]'::jsonb)
                 FROM public.question_options o
                WHERE o.question_id = q.id
             )
           ) ORDER BY mtq.display_order), '[]'::jsonb)
    INTO v_questions
    FROM public.mock_test_questions mtq
    JOIN public.questions q ON q.id = mtq.question_id
   WHERE mtq.test_id = v_a.test_id;

  SELECT COALESCE(jsonb_object_agg(question_id::text, selected_option_id), '{}'::jsonb)
    INTO v_answers
    FROM public.attempt_answers
   WHERE attempt_id = p_attempt_id AND selected_option_id IS NOT NULL;

  RETURN jsonb_build_object(
    'attempt_id', v_a.id,
    'status', v_a.status,
    'test', jsonb_build_object(
      'id', v_t.id,
      'title', v_t.title,
      'duration_minutes', v_t.duration_minutes,
      'timer_enabled', v_t.timer_enabled,
      'total_marks', v_a.total_marks
    ),
    'started_at', v_a.started_at,
    'server_now', now(),
    'deadline', v_deadline,
    'questions', v_questions,
    'answers', v_answers
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.save_answers(p_attempt_id uuid, p_answers jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_test_id uuid;
BEGIN
  SELECT test_id INTO v_test_id FROM public.test_attempts
   WHERE id = p_attempt_id AND student_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attempt not found';
  END IF;
  IF NOT public._attempt_is_open(p_attempt_id) THEN
    RAISE EXCEPTION 'This attempt is closed. Time may be over.';
  END IF;
  IF p_answers IS NULL OR jsonb_typeof(p_answers) <> 'array' THEN
    RAISE EXCEPTION 'Answers must be a list';
  END IF;
  IF jsonb_array_length(p_answers) > 500 THEN
    RAISE EXCEPTION 'Too many answers in one request';
  END IF;

  INSERT INTO public.attempt_answers (attempt_id, question_id, selected_option_id, is_answered)
  SELECT p_attempt_id, x.qid, x.oid, (x.oid IS NOT NULL)
    FROM (
      SELECT DISTINCT ON (e.val ->> 'question_id')
             (e.val ->> 'question_id')::uuid AS qid,
             NULLIF(e.val ->> 'option_id', '')::uuid AS oid
        FROM jsonb_array_elements(p_answers) WITH ORDINALITY AS e(val, ord)
       ORDER BY (e.val ->> 'question_id'), e.ord DESC
    ) x
    JOIN public.mock_test_questions mtq ON mtq.test_id = v_test_id AND mtq.question_id = x.qid
   WHERE x.oid IS NULL
      OR EXISTS (SELECT 1 FROM public.question_options o WHERE o.id = x.oid AND o.question_id = x.qid)
  ON CONFLICT (attempt_id, question_id) DO UPDATE
     SET selected_option_id = EXCLUDED.selected_option_id,
         is_answered = EXCLUDED.is_answered;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_test_attempt(p_attempt_id uuid)
RETURNS public.test_attempts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.test_attempts WHERE id = p_attempt_id AND student_id = auth.uid()) THEN
    RAISE EXCEPTION 'You can only submit your own attempt';
  END IF;
  RETURN public._finalize_attempt(p_attempt_id, 'submitted');
END;
$$;

CREATE OR REPLACE FUNCTION public.auto_submit_test_attempt(p_attempt_id uuid)
RETURNS public.test_attempts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.test_attempts WHERE id = p_attempt_id AND student_id = auth.uid()) THEN
    RAISE EXCEPTION 'You can only submit your own attempt';
  END IF;
  RETURN public._finalize_attempt(p_attempt_id, 'auto_submitted');
END;
$$;

CREATE OR REPLACE FUNCTION public.get_attempt_review(p_attempt_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_a public.test_attempts;
  v_t public.mock_tests;
  v_items jsonb;
BEGIN
  SELECT * INTO v_a FROM public.test_attempts WHERE id = p_attempt_id AND student_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attempt not found';
  END IF;
  IF v_a.status = 'in_progress' THEN
    RAISE EXCEPTION 'Finish the test to see the result';
  END IF;

  SELECT * INTO v_t FROM public.mock_tests WHERE id = v_a.test_id;

  SELECT COALESCE(jsonb_agg(
           jsonb_build_object(
             'question_id', q.id,
             'question_text', q.question_text,
             'question_text_asm', q.question_text_asm,
             'question_text_hin', q.question_text_hin,
             'image_url', q.image_url,
             'explanation', q.explanation,
             'explanation_asm', q.explanation_asm,
             'explanation_hin', q.explanation_hin,
             'marks', mtq.marks,
             'negative_marks', mtq.negative_marks,
             'marks_awarded', COALESCE(aa.marks_awarded, 0),
             'is_answered', COALESCE(aa.is_answered, false),
             'is_correct', COALESCE(aa.is_correct, false),
             'selected_option_id', aa.selected_option_id,
             'options', (
               SELECT COALESCE(jsonb_agg(
                        jsonb_build_object(
                          'id', o.id,
                          'label', o.option_label,
                          'text', o.option_text,
                          'text_asm', o.option_text_asm,
                          'text_hin', o.option_text_hin,
                          'image_url', o.image_url,
                          'is_correct', o.is_correct
                        ) ORDER BY o.display_order), '[]'::jsonb)
                 FROM public.question_options o
                WHERE o.question_id = q.id
             )
           ) ORDER BY mtq.display_order), '[]'::jsonb)
    INTO v_items
    FROM public.mock_test_questions mtq
    JOIN public.questions q ON q.id = mtq.question_id
    LEFT JOIN public.attempt_answers aa
           ON aa.attempt_id = p_attempt_id AND aa.question_id = mtq.question_id
   WHERE mtq.test_id = v_a.test_id;

  RETURN jsonb_build_object(
    'attempt', to_jsonb(v_a),
    'test', jsonb_build_object('id', v_t.id, 'title', v_t.title, 'max_attempts', v_t.max_attempts, 'duration_minutes', v_t.duration_minutes),
    'items', v_items
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_subject_counts(p_subject_ids uuid[])
RETURNS TABLE (subject_id uuid, question_count bigint, test_count bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.id,
         (SELECT count(*) FROM public.questions q WHERE q.subject_id = s.id AND q.is_active),
         (SELECT count(*) FROM public.mock_tests t WHERE t.subject_id = s.id AND t.is_published)
    FROM public.subjects s
   WHERE s.id = ANY (p_subject_ids);
$$;

REVOKE ALL ON FUNCTION public.start_test_attempt(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_attempt_questions(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_answers(uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_test_attempt(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.auto_submit_test_attempt(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_attempt_review(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_subject_counts(uuid[]) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.start_test_attempt(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_attempt_questions(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_answers(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_test_attempt(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.auto_submit_test_attempt(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_attempt_review(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_subject_counts(uuid[]) TO authenticated;

-- ============================================================
-- 6. RLS hardening
-- ============================================================

-- test_attempts: no direct student writes
DROP POLICY IF EXISTS "select_own_or_admin_attempts" ON public.test_attempts;
CREATE POLICY "select_own_or_admin_attempts" ON public.test_attempts FOR SELECT
  TO authenticated USING (
    auth.uid() = student_id
    OR public.is_admin()
    OR (public.is_approved_teacher() AND EXISTS (
          SELECT 1 FROM public.mock_tests t
           WHERE t.id = test_attempts.test_id AND t.created_by = auth.uid()))
  );

DROP POLICY IF EXISTS "insert_student_attempts" ON public.test_attempts;

DROP POLICY IF EXISTS "update_own_or_admin_attempts" ON public.test_attempts;
DROP POLICY IF EXISTS "update_admin_attempts" ON public.test_attempts;
CREATE POLICY "update_admin_attempts" ON public.test_attempts FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- attempt_answers: students read only; saving goes through save_answers()
DROP POLICY IF EXISTS "select_own_or_admin_answers" ON public.attempt_answers;
CREATE POLICY "select_own_or_admin_answers" ON public.attempt_answers FOR SELECT
  TO authenticated USING (
    EXISTS (SELECT 1 FROM public.test_attempts ta
             WHERE ta.id = attempt_answers.attempt_id
               AND (ta.student_id = auth.uid() OR public.is_admin()))
  );

DROP POLICY IF EXISTS "insert_student_answers" ON public.attempt_answers;
DROP POLICY IF EXISTS "update_own_or_admin_answers" ON public.attempt_answers;
DROP POLICY IF EXISTS "update_admin_answers" ON public.attempt_answers;
CREATE POLICY "update_admin_answers" ON public.attempt_answers FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- questions: staff only (students receive questions through get_attempt_questions)
DROP POLICY IF EXISTS "select_questions" ON public.questions;
CREATE POLICY "select_questions" ON public.questions FOR SELECT
  TO authenticated USING (public.is_admin_or_approved_teacher());

DROP POLICY IF EXISTS "insert_admin_teacher_questions" ON public.questions;
CREATE POLICY "insert_admin_teacher_questions" ON public.questions FOR INSERT
  TO authenticated WITH CHECK (
    public.is_admin()
    OR (public.is_approved_teacher() AND subject_id IS NOT NULL AND public.can_teacher_access_subject(subject_id))
  );

DROP POLICY IF EXISTS "update_admin_teacher_questions" ON public.questions;
CREATE POLICY "update_admin_teacher_questions" ON public.questions FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    OR (public.is_approved_teacher() AND subject_id IS NOT NULL AND public.can_teacher_access_subject(subject_id))
  )
  WITH CHECK (
    public.is_admin()
    OR (public.is_approved_teacher() AND subject_id IS NOT NULL AND public.can_teacher_access_subject(subject_id))
  );

-- question_options: staff only; teachers only for questions in their subjects
DROP POLICY IF EXISTS "select_question_options_student" ON public.question_options;
DROP POLICY IF EXISTS "select_question_options_staff" ON public.question_options;
CREATE POLICY "select_question_options_staff" ON public.question_options FOR SELECT
  TO authenticated USING (public.is_admin_or_approved_teacher());

DROP POLICY IF EXISTS "insert_admin_teacher_options" ON public.question_options;
CREATE POLICY "insert_admin_teacher_options" ON public.question_options FOR INSERT
  TO authenticated WITH CHECK (
    public.is_admin()
    OR (public.is_approved_teacher() AND EXISTS (
          SELECT 1 FROM public.questions q
           WHERE q.id = question_options.question_id
             AND q.subject_id IS NOT NULL
             AND public.can_teacher_access_subject(q.subject_id)))
  );

DROP POLICY IF EXISTS "update_admin_teacher_options" ON public.question_options;
CREATE POLICY "update_admin_teacher_options" ON public.question_options FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    OR (public.is_approved_teacher() AND EXISTS (
          SELECT 1 FROM public.questions q
           WHERE q.id = question_options.question_id
             AND q.subject_id IS NOT NULL
             AND public.can_teacher_access_subject(q.subject_id)))
  )
  WITH CHECK (
    public.is_admin()
    OR (public.is_approved_teacher() AND EXISTS (
          SELECT 1 FROM public.questions q
           WHERE q.id = question_options.question_id
             AND q.subject_id IS NOT NULL
             AND public.can_teacher_access_subject(q.subject_id)))
  );

DROP POLICY IF EXISTS "delete_admin_teacher_options" ON public.question_options;
CREATE POLICY "delete_admin_teacher_options" ON public.question_options FOR DELETE
  TO authenticated USING (
    public.is_admin()
    OR (public.is_approved_teacher() AND EXISTS (
          SELECT 1 FROM public.questions q
           WHERE q.id = question_options.question_id
             AND q.subject_id IS NOT NULL
             AND public.can_teacher_access_subject(q.subject_id)))
  );

-- the old student view listed every option of every question: close it
REVOKE ALL ON public.student_question_options FROM PUBLIC, anon, authenticated;

-- mock_tests: students see published tests; staff see their own; admin sees all
DROP POLICY IF EXISTS "select_mock_tests" ON public.mock_tests;
CREATE POLICY "select_mock_tests" ON public.mock_tests FOR SELECT
  TO authenticated USING (is_published OR created_by = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "insert_admin_teacher_tests" ON public.mock_tests;
CREATE POLICY "insert_admin_teacher_tests" ON public.mock_tests FOR INSERT
  TO authenticated WITH CHECK (
    public.is_admin() OR (public.is_approved_teacher() AND created_by = auth.uid())
  );

DROP POLICY IF EXISTS "update_admin_teacher_tests" ON public.mock_tests;
CREATE POLICY "update_admin_teacher_tests" ON public.mock_tests FOR UPDATE
  TO authenticated
  USING (public.is_admin() OR (public.is_approved_teacher() AND created_by = auth.uid()))
  WITH CHECK (public.is_admin() OR (public.is_approved_teacher() AND created_by = auth.uid()));

-- mock_test_questions
DROP POLICY IF EXISTS "select_mtq" ON public.mock_test_questions;
CREATE POLICY "select_mtq" ON public.mock_test_questions FOR SELECT
  TO authenticated USING (
    public.is_admin_or_approved_teacher()
    OR EXISTS (SELECT 1 FROM public.mock_tests t WHERE t.id = mock_test_questions.test_id AND t.is_published)
  );

DROP POLICY IF EXISTS "insert_admin_teacher_mtq" ON public.mock_test_questions;
CREATE POLICY "insert_admin_teacher_mtq" ON public.mock_test_questions FOR INSERT
  TO authenticated WITH CHECK (
    public.is_admin()
    OR (public.is_approved_teacher() AND EXISTS (
          SELECT 1 FROM public.mock_tests t
           WHERE t.id = mock_test_questions.test_id AND t.created_by = auth.uid()))
  );

DROP POLICY IF EXISTS "update_admin_teacher_mtq" ON public.mock_test_questions;
CREATE POLICY "update_admin_teacher_mtq" ON public.mock_test_questions FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    OR (public.is_approved_teacher() AND EXISTS (
          SELECT 1 FROM public.mock_tests t
           WHERE t.id = mock_test_questions.test_id AND t.created_by = auth.uid()))
  )
  WITH CHECK (
    public.is_admin()
    OR (public.is_approved_teacher() AND EXISTS (
          SELECT 1 FROM public.mock_tests t
           WHERE t.id = mock_test_questions.test_id AND t.created_by = auth.uid()))
  );

DROP POLICY IF EXISTS "delete_admin_teacher_mtq" ON public.mock_test_questions;
CREATE POLICY "delete_admin_teacher_mtq" ON public.mock_test_questions FOR DELETE
  TO authenticated USING (
    public.is_admin()
    OR (public.is_approved_teacher() AND EXISTS (
          SELECT 1 FROM public.mock_tests t
           WHERE t.id = mock_test_questions.test_id AND t.created_by = auth.uid()))
  );

-- ============================================================
-- 7. contact_messages
-- ============================================================
CREATE TABLE IF NOT EXISTS public.contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  email text NOT NULL CHECK (char_length(email) BETWEEN 5 AND 254 AND position('@' in email) > 1),
  subject text NOT NULL DEFAULT '' CHECK (char_length(subject) <= 200),
  message text NOT NULL CHECK (char_length(trim(message)) BETWEEN 5 AND 5000),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'read', 'replied', 'archived')),
  handled_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS contact_messages_status_idx ON public.contact_messages(status);
CREATE INDEX IF NOT EXISTS contact_messages_created_at_idx ON public.contact_messages(created_at DESC);

ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "contact_insert_public" ON public.contact_messages;
CREATE POLICY "contact_insert_public" ON public.contact_messages FOR INSERT
  TO anon, authenticated WITH CHECK (status = 'new' AND handled_by IS NULL);

DROP POLICY IF EXISTS "contact_admin_select" ON public.contact_messages;
CREATE POLICY "contact_admin_select" ON public.contact_messages FOR SELECT
  TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "contact_admin_update" ON public.contact_messages;
CREATE POLICY "contact_admin_update" ON public.contact_messages FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "contact_admin_delete" ON public.contact_messages;
CREATE POLICY "contact_admin_delete" ON public.contact_messages FOR DELETE
  TO authenticated USING (public.is_admin());

DROP TRIGGER IF EXISTS contact_messages_updated_at ON public.contact_messages;
CREATE TRIGGER contact_messages_updated_at BEFORE UPDATE ON public.contact_messages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- 8. site_settings
-- ============================================================
CREATE TABLE IF NOT EXISTS public.site_settings (
  key text PRIMARY KEY,
  value text NOT NULL DEFAULT '',
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "site_settings_read" ON public.site_settings;
CREATE POLICY "site_settings_read" ON public.site_settings FOR SELECT
  TO anon, authenticated USING (left(key, 8) <> 'payment_' OR auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "site_settings_admin_insert" ON public.site_settings;
CREATE POLICY "site_settings_admin_insert" ON public.site_settings FOR INSERT
  TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "site_settings_admin_update" ON public.site_settings;
CREATE POLICY "site_settings_admin_update" ON public.site_settings FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "site_settings_admin_delete" ON public.site_settings;
CREATE POLICY "site_settings_admin_delete" ON public.site_settings FOR DELETE
  TO authenticated USING (public.is_admin());

INSERT INTO public.site_settings (key, value) VALUES
  ('site_name', 'Smart Business Model'),
  ('contact_email', ''),
  ('contact_phone', ''),
  ('contact_address', ''),
  ('payment_upi_id', ''),
  ('payment_payee_name', 'Smart Business Model'),
  ('payment_instructions', 'Pay the exact amount using any UPI app, then paste the transaction / UTR number.')
ON CONFLICT (key) DO NOTHING;

-- ============================================================
-- 9. Subject-scoped starter packages (edit prices in Admin > Packages)
-- ============================================================
INSERT INTO public.packages (name, slug, description, price, duration_days, features, is_popular, display_order, subject_limit)
VALUES
  ('One Subject', 'one-subject', 'Unlock premium tests for any one subject you choose.', 149, 30,
   '["Premium tests for 1 subject of your choice","Detailed result analysis","Question explanations"]'::jsonb,
   false, 0, 1),
  ('Three Subjects', 'three-subjects', 'Unlock premium tests for three subjects you choose.', 349, 30,
   '["Premium tests for 3 subjects of your choice","Detailed result analysis","Question explanations"]'::jsonb,
   false, 0, 3)
ON CONFLICT (slug) DO NOTHING;

UPDATE public.packages SET name = 'All Subjects Monthly', display_order = 3
 WHERE slug = 'premium-monthly' AND subject_limit IS NULL AND name = 'Premium Monthly';
