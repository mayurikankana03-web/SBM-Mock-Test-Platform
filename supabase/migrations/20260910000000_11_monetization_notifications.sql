/*
  # Monetization + Notifications

  ## New tables
  - packages: subscription plans (price in INR, duration in days, features list)
  - coupons: percent / flat discount codes with limits and expiry
  - payments: one row per purchase attempt (manual UPI/bank reference verified by admin)
  - subscriptions: active / expired / revoked premium periods per student
  - notifications: announcements targeted at all / students / teachers / one user
  - notification_reads: per-user read receipts

  ## Functions (all SECURITY DEFINER, prices are always computed server-side)
  - validate_coupon(code, package_id)
  - submit_payment(package_id, coupon_code, reference, method)
  - admin_review_payment(payment_id, approve, note)
  - admin_grant_subscription(user_id, package_id)
  - admin_revoke_subscription(subscription_id, reason)
  - refresh_subscription_status()
  - mark_notification_read(id) / mark_all_notifications_read()

  ## Security
  - RLS enabled on every table
  - Students can only read their own payments / subscriptions
  - Only admins can write packages, coupons, notifications
  - profiles.subscription_status may now also be changed by the functions above
    (through a transaction-local flag), never directly by the client
*/

-- ============================================================
-- Allow trusted functions to flip subscription_status
-- ============================================================
CREATE OR REPLACE FUNCTION public.protect_profile_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can change user roles';
  END IF;
  IF NEW.subscription_status IS DISTINCT FROM OLD.subscription_status
     AND NOT public.is_admin()
     AND COALESCE(current_setting('app.allow_subscription_change', true), '') <> 'on' THEN
    RAISE EXCEPTION 'Only administrators can change subscription status';
  END IF;
  RETURN NEW;
END;
$$;

-- ============================================================
-- TABLE: packages
-- ============================================================
CREATE TABLE IF NOT EXISTS public.packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  price numeric(10,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  duration_days integer NOT NULL DEFAULT 30 CHECK (duration_days > 0),
  features jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_popular boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.packages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "packages_public_read" ON public.packages;
CREATE POLICY "packages_public_read" ON public.packages FOR SELECT
  TO anon, authenticated USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS "packages_admin_insert" ON public.packages;
CREATE POLICY "packages_admin_insert" ON public.packages FOR INSERT
  TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "packages_admin_update" ON public.packages;
CREATE POLICY "packages_admin_update" ON public.packages FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "packages_admin_delete" ON public.packages;
CREATE POLICY "packages_admin_delete" ON public.packages FOR DELETE
  TO authenticated USING (public.is_admin());

DROP TRIGGER IF EXISTS packages_updated_at ON public.packages;
CREATE TRIGGER packages_updated_at BEFORE UPDATE ON public.packages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- TABLE: coupons
-- ============================================================
CREATE TABLE IF NOT EXISTS public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL,
  description text NOT NULL DEFAULT '',
  discount_type text NOT NULL DEFAULT 'percent' CHECK (discount_type IN ('percent', 'flat')),
  discount_value numeric(10,2) NOT NULL CHECK (discount_value > 0),
  max_uses integer CHECK (max_uses IS NULL OR max_uses > 0),
  used_count integer NOT NULL DEFAULT 0,
  valid_from timestamptz NOT NULL DEFAULT now(),
  valid_until timestamptz,
  package_id uuid REFERENCES public.packages(id) ON DELETE CASCADE,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT coupons_percent_range CHECK (discount_type <> 'percent' OR discount_value <= 100)
);

CREATE UNIQUE INDEX IF NOT EXISTS coupons_code_upper_key ON public.coupons (upper(code));

ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "coupons_admin_all" ON public.coupons;
CREATE POLICY "coupons_admin_all" ON public.coupons FOR ALL
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP TRIGGER IF EXISTS coupons_updated_at ON public.coupons;
CREATE TRIGGER coupons_updated_at BEFORE UPDATE ON public.coupons
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- TABLE: payments
-- ============================================================
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  package_id uuid REFERENCES public.packages(id) ON DELETE SET NULL,
  coupon_id uuid REFERENCES public.coupons(id) ON DELETE SET NULL,
  package_name text NOT NULL DEFAULT '',
  original_amount numeric(10,2) NOT NULL DEFAULT 0,
  discount_amount numeric(10,2) NOT NULL DEFAULT 0,
  amount numeric(10,2) NOT NULL DEFAULT 0,
  method text NOT NULL DEFAULT 'upi',
  reference text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'rejected', 'refunded')),
  admin_note text NOT NULL DEFAULT '',
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS payments_user_id_idx ON public.payments(user_id);
CREATE INDEX IF NOT EXISTS payments_status_idx ON public.payments(status);
CREATE INDEX IF NOT EXISTS payments_created_at_idx ON public.payments(created_at DESC);

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "payments_select_own_or_admin" ON public.payments;
CREATE POLICY "payments_select_own_or_admin" ON public.payments FOR SELECT
  TO authenticated USING (auth.uid() = user_id OR public.is_admin());

-- no direct INSERT/UPDATE/DELETE policies: all writes go through the functions below

DROP TRIGGER IF EXISTS payments_updated_at ON public.payments;
CREATE TRIGGER payments_updated_at BEFORE UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- TABLE: subscriptions
-- ============================================================
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  package_id uuid REFERENCES public.packages(id) ON DELETE SET NULL,
  payment_id uuid REFERENCES public.payments(id) ON DELETE SET NULL,
  package_name text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'revoked')),
  source text NOT NULL DEFAULT 'payment' CHECK (source IN ('payment', 'admin_grant', 'coupon')),
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NOT NULL,
  revoked_reason text NOT NULL DEFAULT '',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS subscriptions_user_id_idx ON public.subscriptions(user_id);
CREATE INDEX IF NOT EXISTS subscriptions_status_idx ON public.subscriptions(status);

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "subscriptions_select_own_or_admin" ON public.subscriptions;
CREATE POLICY "subscriptions_select_own_or_admin" ON public.subscriptions FOR SELECT
  TO authenticated USING (auth.uid() = user_id OR public.is_admin());

DROP TRIGGER IF EXISTS subscriptions_updated_at ON public.subscriptions;
CREATE TRIGGER subscriptions_updated_at BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- TABLE: notifications + reads
-- ============================================================
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  message text NOT NULL DEFAULT '',
  audience text NOT NULL DEFAULT 'all' CHECK (audience IN ('all', 'students', 'teachers', 'user')),
  target_user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'info' CHECK (type IN ('info', 'success', 'warning', 'promo')),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notifications_user_target CHECK (audience <> 'user' OR target_user_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS notifications_created_at_idx ON public.notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_target_user_idx ON public.notifications(target_user_id);

CREATE TABLE IF NOT EXISTS public.notification_reads (
  notification_id uuid NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (notification_id, user_id)
);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_reads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notifications_select_visible" ON public.notifications;
CREATE POLICY "notifications_select_visible" ON public.notifications FOR SELECT
  TO authenticated USING (
    public.is_admin()
    OR audience = 'all'
    OR (audience = 'students' AND public.get_user_role() = 'student')
    OR (audience = 'teachers' AND public.get_user_role() = 'teacher')
    OR (audience = 'user' AND target_user_id = auth.uid())
  );

DROP POLICY IF EXISTS "notifications_admin_insert" ON public.notifications;
CREATE POLICY "notifications_admin_insert" ON public.notifications FOR INSERT
  TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "notifications_admin_delete" ON public.notifications;
CREATE POLICY "notifications_admin_delete" ON public.notifications FOR DELETE
  TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "notification_reads_select_own" ON public.notification_reads;
CREATE POLICY "notification_reads_select_own" ON public.notification_reads FOR SELECT
  TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "notification_reads_insert_own" ON public.notification_reads;
CREATE POLICY "notification_reads_insert_own" ON public.notification_reads FOR INSERT
  TO authenticated WITH CHECK (user_id = auth.uid());

-- ============================================================
-- INTERNAL: recompute profiles.subscription_status for one user
-- ============================================================
CREATE OR REPLACE FUNCTION public._sync_subscription_flag(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_active boolean;
BEGIN
  UPDATE public.subscriptions
     SET status = 'expired'
   WHERE user_id = p_user_id AND status = 'active' AND ends_at <= now();

  SELECT EXISTS (
    SELECT 1 FROM public.subscriptions
    WHERE user_id = p_user_id AND status = 'active' AND ends_at > now()
  ) INTO v_active;

  PERFORM set_config('app.allow_subscription_change', 'on', true);
  UPDATE public.profiles
     SET subscription_status = v_active
   WHERE id = p_user_id AND subscription_status IS DISTINCT FROM v_active;
  PERFORM set_config('app.allow_subscription_change', 'off', true);

  RETURN v_active;
END;
$$;

REVOKE ALL ON FUNCTION public._sync_subscription_flag(uuid) FROM PUBLIC, anon, authenticated;

-- ============================================================
-- INTERNAL: compute discount for a coupon row
-- ============================================================
CREATE OR REPLACE FUNCTION public._coupon_discount(p_coupon public.coupons, p_price numeric)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT LEAST(
    p_price,
    CASE WHEN p_coupon.discount_type = 'percent'
         THEN round(p_price * p_coupon.discount_value / 100, 2)
         ELSE p_coupon.discount_value END
  );
$$;

REVOKE ALL ON FUNCTION public._coupon_discount(public.coupons, numeric) FROM PUBLIC, anon, authenticated;

-- ============================================================
-- FUNCTION: validate_coupon
-- ============================================================
CREATE OR REPLACE FUNCTION public.validate_coupon(p_code text, p_package_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pkg public.packages;
  v_c public.coupons;
  v_discount numeric;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('valid', false, 'message', 'Please sign in first');
  END IF;

  SELECT * INTO v_pkg FROM public.packages WHERE id = p_package_id AND is_active;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'message', 'Package not available');
  END IF;

  SELECT * INTO v_c FROM public.coupons WHERE upper(code) = upper(trim(p_code));
  IF NOT FOUND OR NOT v_c.is_active THEN
    RETURN jsonb_build_object('valid', false, 'message', 'Invalid coupon code');
  END IF;
  IF v_c.valid_from > now() THEN
    RETURN jsonb_build_object('valid', false, 'message', 'This coupon is not active yet');
  END IF;
  IF v_c.valid_until IS NOT NULL AND v_c.valid_until < now() THEN
    RETURN jsonb_build_object('valid', false, 'message', 'This coupon has expired');
  END IF;
  IF v_c.max_uses IS NOT NULL AND v_c.used_count >= v_c.max_uses THEN
    RETURN jsonb_build_object('valid', false, 'message', 'This coupon has reached its usage limit');
  END IF;
  IF v_c.package_id IS NOT NULL AND v_c.package_id <> p_package_id THEN
    RETURN jsonb_build_object('valid', false, 'message', 'This coupon does not apply to the selected package');
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.payments
    WHERE user_id = auth.uid() AND coupon_id = v_c.id AND status IN ('pending', 'paid')
  ) THEN
    RETURN jsonb_build_object('valid', false, 'message', 'You have already used this coupon');
  END IF;

  v_discount := public._coupon_discount(v_c, v_pkg.price);
  RETURN jsonb_build_object(
    'valid', true,
    'message', 'Coupon applied',
    'code', v_c.code,
    'original', v_pkg.price,
    'discount', v_discount,
    'final', v_pkg.price - v_discount
  );
END;
$$;

-- ============================================================
-- FUNCTION: submit_payment (student)
-- ============================================================
CREATE OR REPLACE FUNCTION public.submit_payment(
  p_package_id uuid,
  p_coupon_code text DEFAULT NULL,
  p_reference text DEFAULT '',
  p_method text DEFAULT 'upi'
)
RETURNS public.payments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text;
  v_pkg public.packages;
  v_c public.coupons;
  v_discount numeric := 0;
  v_final numeric;
  v_pay public.payments;
  v_start timestamptz;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT role INTO v_role FROM public.profiles WHERE id = v_uid;
  IF v_role IS DISTINCT FROM 'student' THEN
    RAISE EXCEPTION 'Only students can purchase packages';
  END IF;

  SELECT * INTO v_pkg FROM public.packages WHERE id = p_package_id AND is_active;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Package not available';
  END IF;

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
    reviewed_at
  ) VALUES (
    v_uid, v_pkg.id, v_c.id, v_pkg.name,
    v_pkg.price, v_discount, v_final,
    CASE WHEN v_final = 0 THEN 'free' ELSE COALESCE(NULLIF(trim(p_method), ''), 'upi') END,
    trim(COALESCE(p_reference, '')),
    CASE WHEN v_final = 0 THEN 'paid' ELSE 'pending' END,
    CASE WHEN v_final = 0 THEN now() ELSE NULL END
  ) RETURNING * INTO v_pay;

  -- free packages / 100% coupons activate immediately
  IF v_final = 0 THEN
    SELECT COALESCE(max(ends_at), now()) INTO v_start
      FROM public.subscriptions
     WHERE user_id = v_uid AND status = 'active' AND ends_at > now();

    INSERT INTO public.subscriptions (user_id, package_id, payment_id, package_name, source, starts_at, ends_at, created_by)
    VALUES (v_uid, v_pkg.id, v_pay.id, v_pkg.name,
            CASE WHEN v_c.id IS NULL THEN 'payment' ELSE 'coupon' END,
            v_start, v_start + make_interval(days => v_pkg.duration_days), v_uid);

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

-- ============================================================
-- FUNCTION: admin_review_payment
-- ============================================================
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

    INSERT INTO public.subscriptions (user_id, package_id, payment_id, package_name, source, starts_at, ends_at, created_by)
    VALUES (v_pay.user_id, v_pay.package_id, v_pay.id, v_pay.package_name, 'payment',
            v_start, v_start + make_interval(days => v_days), auth.uid());

    UPDATE public.payments
       SET status = 'paid', admin_note = COALESCE(p_note, ''), reviewed_by = auth.uid(), reviewed_at = now()
     WHERE id = v_pay.id
     RETURNING * INTO v_pay;

    PERFORM public._sync_subscription_flag(v_pay.user_id);

    INSERT INTO public.notifications (title, message, audience, target_user_id, type, created_by)
    VALUES ('Premium activated 🎉',
            'Your payment for ' || v_pay.package_name || ' was verified. You now have access to all premium tests.',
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

-- ============================================================
-- FUNCTION: admin_grant_subscription
-- ============================================================
CREATE OR REPLACE FUNCTION public.admin_grant_subscription(
  p_user_id uuid,
  p_package_id uuid DEFAULT NULL,
  p_days integer DEFAULT NULL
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
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can grant subscriptions';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id AND role = 'student') THEN
    RAISE EXCEPTION 'Student not found';
  END IF;

  IF p_package_id IS NOT NULL THEN
    SELECT * INTO v_pkg FROM public.packages WHERE id = p_package_id;
  END IF;

  v_days := COALESCE(p_days, v_pkg.duration_days, 30);
  IF v_days <= 0 THEN
    RAISE EXCEPTION 'Duration must be positive';
  END IF;

  SELECT COALESCE(max(ends_at), now()) INTO v_start
    FROM public.subscriptions
   WHERE user_id = p_user_id AND status = 'active' AND ends_at > now();

  INSERT INTO public.subscriptions (user_id, package_id, package_name, source, starts_at, ends_at, created_by)
  VALUES (p_user_id, v_pkg.id, COALESCE(v_pkg.name, 'Manual grant'), 'admin_grant',
          v_start, v_start + make_interval(days => v_days), auth.uid())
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

-- ============================================================
-- FUNCTION: admin_revoke_subscription
-- ============================================================
CREATE OR REPLACE FUNCTION public.admin_revoke_subscription(
  p_subscription_id uuid,
  p_reason text DEFAULT ''
)
RETURNS public.subscriptions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub public.subscriptions;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can revoke subscriptions';
  END IF;

  UPDATE public.subscriptions
     SET status = 'revoked', revoked_reason = COALESCE(p_reason, '')
   WHERE id = p_subscription_id AND status = 'active'
   RETURNING * INTO v_sub;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active subscription not found';
  END IF;

  PERFORM public._sync_subscription_flag(v_sub.user_id);

  INSERT INTO public.audit_log (actor_id, target_id, action, old_status, new_status, reason)
  VALUES (auth.uid(), v_sub.user_id, 'subscription_revoked', 'active', 'revoked', COALESCE(p_reason, ''));

  RETURN v_sub;
END;
$$;

-- ============================================================
-- FUNCTION: refresh_subscription_status (called by the signed-in user)
-- ============================================================
CREATE OR REPLACE FUNCTION public.refresh_subscription_status()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;
  -- Admin-granted flags with no subscription row (legacy toggle) are left untouched
  IF NOT EXISTS (SELECT 1 FROM public.subscriptions WHERE user_id = auth.uid()) THEN
    RETURN COALESCE((SELECT subscription_status FROM public.profiles WHERE id = auth.uid()), false);
  END IF;
  RETURN public._sync_subscription_flag(auth.uid());
END;
$$;

-- ============================================================
-- FUNCTIONS: notification read receipts
-- ============================================================
CREATE OR REPLACE FUNCTION public.mark_all_notifications_read()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN 0;
  END IF;

  INSERT INTO public.notification_reads (notification_id, user_id)
  SELECT n.id, auth.uid()
    FROM public.notifications n
   WHERE (n.audience = 'all'
          OR (n.audience = 'students' AND public.get_user_role() = 'student')
          OR (n.audience = 'teachers' AND public.get_user_role() = 'teacher')
          OR (n.audience = 'user' AND n.target_user_id = auth.uid()))
     AND NOT EXISTS (
       SELECT 1 FROM public.notification_reads r
        WHERE r.notification_id = n.id AND r.user_id = auth.uid())
  ON CONFLICT DO NOTHING;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- ============================================================
-- Function privileges
-- ============================================================
REVOKE ALL ON FUNCTION public.validate_coupon(text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_payment(uuid, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_review_payment(uuid, boolean, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_grant_subscription(uuid, uuid, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_revoke_subscription(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.refresh_subscription_status() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.mark_all_notifications_read() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.validate_coupon(text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_payment(uuid, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_review_payment(uuid, boolean, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_grant_subscription(uuid, uuid, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_revoke_subscription(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_subscription_status() TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read() TO authenticated;

-- ============================================================
-- Seed packages (matches the old static pricing page)
-- ============================================================
INSERT INTO public.packages (name, slug, description, price, duration_days, features, is_popular, display_order)
VALUES
  ('Premium Monthly', 'premium-monthly', 'Full access to every premium mock test for one month.', 299, 30,
   '["Unlimited access to all premium tests","Detailed performance analytics","Multiple attempts per test","Question explanations","Priority support"]'::jsonb,
   false, 1),
  ('Premium Quarterly', 'premium-quarterly', 'Three months of premium access at a better price.', 799, 90,
   '["Everything in Premium Monthly","Save 11% versus monthly","Best for board exam preparation"]'::jsonb,
   true, 2),
  ('Premium Yearly', 'premium-yearly', 'A full year of premium preparation.', 2499, 365,
   '["Everything in Premium Monthly","Save 30% versus monthly","Full academic-year coverage"]'::jsonb,
   false, 3)
ON CONFLICT (slug) DO NOTHING;
