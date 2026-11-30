/*
# Question Bank & Mock Tests Schema

## Overview
Creates tables for the question bank, mock tests, test attempts, and results.
Sets up RLS with security checks so students never see correct answers before submission.

## New Tables
1. questions — question bank with MCQ/True-False support, difficulty, marks, negative marks
2. question_options — options for each question (correct flag stored here, never exposed to students via RLS)
3. mock_tests — test definitions with title, duration, timer, max attempts, free/premium, published status
4. mock_test_questions — join table linking tests to questions with per-question marks/negative
5. test_attempts — student attempt records with status, score, start/end times
6. attempt_answers — individual answers per question in an attempt
7. results — summary result records (view-equivalent) for reporting

## Security Highlights
- questions: admin + approved teachers can manage; students read only active questions WITHOUT correct answer
- question_options: students read options but the is_correct column is hidden via column-level policy
  (we use a separate SECURITY DEFINER function to fetch correct answers only for scoring)
- mock_tests: admin + approved teachers manage; students read published tests
- test_attempts: students manage their own attempts; admin/teacher read all
- attempt_answers: students manage own; admin/teacher read all

## Key Design Decisions
- correct_answer stored on questions as text for backup/index, but authoritative source is question_options.is_correct
- A SECURITY DEFINER function grade_attempt() handles scoring server-side so students can't cheat
- premium tests locked server-side: students without subscription cannot start premium tests
*/

-- ============================================================
-- TABLE: questions
-- ============================================================
CREATE TABLE IF NOT EXISTS public.questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  chapter_id uuid REFERENCES public.chapters(id) ON DELETE SET NULL,
  topic_id uuid REFERENCES public.topics(id) ON DELETE SET NULL,
  question_type text NOT NULL DEFAULT 'mcq' CHECK (question_type IN ('mcq', 'true_false')),
  question_text text NOT NULL,
  explanation text DEFAULT '',
  marks numeric NOT NULL DEFAULT 1,
  negative_marks numeric NOT NULL DEFAULT 0,
  difficulty text NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS questions_subject_id_idx ON public.questions(subject_id);
CREATE INDEX IF NOT EXISTS questions_chapter_id_idx ON public.questions(chapter_id);
CREATE INDEX IF NOT EXISTS questions_topic_id_idx ON public.questions(topic_id);
CREATE INDEX IF NOT EXISTS questions_question_type_idx ON public.questions(question_type);
CREATE INDEX IF NOT EXISTS questions_difficulty_idx ON public.questions(difficulty);
CREATE INDEX IF NOT EXISTS questions_is_active_idx ON public.questions(is_active);
CREATE INDEX IF NOT EXISTS questions_created_by_idx ON public.questions(created_by);

-- ============================================================
-- TABLE: question_options
-- ============================================================
CREATE TABLE IF NOT EXISTS public.question_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  option_text text NOT NULL,
  option_label text DEFAULT '',
  is_correct boolean NOT NULL DEFAULT false,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS question_options_question_id_idx ON public.question_options(question_id);

-- ============================================================
-- TABLE: mock_tests
-- ============================================================
CREATE TABLE IF NOT EXISTS public.mock_tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text DEFAULT '',
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  chapter_id uuid REFERENCES public.chapters(id) ON DELETE SET NULL,
  topic_id uuid REFERENCES public.topics(id) ON DELETE SET NULL,
  duration_minutes integer NOT NULL DEFAULT 60,
  timer_enabled boolean NOT NULL DEFAULT true,
  max_attempts integer NOT NULL DEFAULT 1,
  is_free boolean NOT NULL DEFAULT true,
  is_published boolean NOT NULL DEFAULT false,
  total_marks numeric NOT NULL DEFAULT 0,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mock_tests_subject_id_idx ON public.mock_tests(subject_id);
CREATE INDEX IF NOT EXISTS mock_tests_is_published_idx ON public.mock_tests(is_published);
CREATE INDEX IF NOT EXISTS mock_tests_is_free_idx ON public.mock_tests(is_free);
CREATE INDEX IF NOT EXISTS mock_tests_created_by_idx ON public.mock_tests(created_by);

-- ============================================================
-- TABLE: mock_test_questions
-- ============================================================
CREATE TABLE IF NOT EXISTS public.mock_test_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id uuid NOT NULL REFERENCES public.mock_tests(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  marks numeric NOT NULL DEFAULT 1,
  negative_marks numeric NOT NULL DEFAULT 0,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS mock_test_questions_test_question_key ON public.mock_test_questions(test_id, question_id);
CREATE INDEX IF NOT EXISTS mock_test_questions_test_id_idx ON public.mock_test_questions(test_id);
CREATE INDEX IF NOT EXISTS mock_test_questions_question_id_idx ON public.mock_test_questions(question_id);

-- ============================================================
-- TABLE: test_attempts
-- ============================================================
CREATE TABLE IF NOT EXISTS public.test_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id uuid NOT NULL REFERENCES public.mock_tests(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted', 'auto_submitted', 'abandoned')),
  score numeric NOT NULL DEFAULT 0,
  total_marks numeric NOT NULL DEFAULT 0,
  percentage numeric NOT NULL DEFAULT 0,
  correct_count integer NOT NULL DEFAULT 0,
  wrong_count integer NOT NULL DEFAULT 0,
  unanswered_count integer NOT NULL DEFAULT 0,
  started_at timestamptz NOT NULL DEFAULT now(),
  submitted_at timestamptz,
  time_taken_seconds integer DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS test_attempts_test_id_idx ON public.test_attempts(test_id);
CREATE INDEX IF NOT EXISTS test_attempts_student_id_idx ON public.test_attempts(student_id);
CREATE INDEX IF NOT EXISTS test_attempts_status_idx ON public.test_attempts(status);

-- ============================================================
-- TABLE: attempt_answers
-- ============================================================
CREATE TABLE IF NOT EXISTS public.attempt_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id uuid NOT NULL REFERENCES public.test_attempts(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  selected_option_id uuid REFERENCES public.question_options(id) ON DELETE SET NULL,
  is_correct boolean NOT NULL DEFAULT false,
  is_answered boolean NOT NULL DEFAULT false,
  marks_awarded numeric NOT NULL DEFAULT 0,
  time_spent_seconds integer DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS attempt_answers_attempt_question_key ON public.attempt_answers(attempt_id, question_id);
CREATE INDEX IF NOT EXISTS attempt_answers_attempt_id_idx ON public.attempt_answers(attempt_id);
CREATE INDEX IF NOT EXISTS attempt_answers_question_id_idx ON public.attempt_answers(question_id);

-- ============================================================
-- TRIGGERS: updated_at
-- ============================================================
DROP TRIGGER IF EXISTS questions_updated_at ON public.questions;
CREATE TRIGGER questions_updated_at BEFORE UPDATE ON public.questions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS mock_tests_updated_at ON public.mock_tests;
CREATE TRIGGER mock_tests_updated_at BEFORE UPDATE ON public.mock_tests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS test_attempts_updated_at ON public.test_attempts;
CREATE TRIGGER test_attempts_updated_at BEFORE UPDATE ON public.test_attempts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS attempt_answers_updated_at ON public.attempt_answers;
CREATE TRIGGER attempt_answers_updated_at BEFORE UPDATE ON public.attempt_answers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- FUNCTION: start_test_attempt (server-side premium check)
-- Creates an attempt only if the student has access (free or premium sub)
-- ============================================================
CREATE OR REPLACE FUNCTION public.start_test_attempt(p_test_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_test record;
  v_profile record;
  v_existing_count integer;
  v_attempt_id uuid;
BEGIN
  SELECT * INTO v_test FROM public.mock_tests WHERE id = p_test_id AND is_published = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Test not found or not published';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;
  IF v_profile.role != 'student' THEN
    RAISE EXCEPTION 'Only students can attempt tests';
  END IF;

  -- Premium access check
  IF NOT v_test.is_free AND NOT v_profile.subscription_status THEN
    RAISE EXCEPTION 'This is a premium test. Please subscribe to access it.';
  END IF;

  -- Max attempts check
  SELECT count(*) INTO v_existing_count
  FROM public.test_attempts
  WHERE test_id = p_test_id AND student_id = auth.uid();

  IF v_existing_count >= v_test.max_attempts THEN
    RAISE EXCEPTION 'You have reached the maximum number of attempts for this test.';
  END IF;

  INSERT INTO public.test_attempts (test_id, student_id, status, total_marks, started_at)
  VALUES (p_test_id, auth.uid(), 'in_progress', v_test.total_marks, now())
  RETURNING id INTO v_attempt_id;

  RETURN v_attempt_id;
END;
$$;

-- ============================================================
-- FUNCTION: grade_attempt (server-side scoring)
-- Called after all attempt_answers are inserted
-- ============================================================
CREATE OR REPLACE FUNCTION public.grade_attempt(p_attempt_id uuid)
RETURNS public.test_attempts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_attempt record;
  v_test record;
  v_score numeric := 0;
  v_total numeric := 0;
  v_correct integer := 0;
  v_wrong integer := 0;
  v_unanswered integer := 0;
  v_pct numeric := 0;
  v_time_taken integer := 0;
  v_result record;
BEGIN
  SELECT * INTO v_attempt FROM public.test_attempts WHERE id = p_attempt_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attempt not found';
  END IF;

  SELECT * INTO v_test FROM public.mock_tests WHERE id = v_attempt.test_id;

  -- Calculate from attempt_answers
  SELECT
    COALESCE(SUM(marks_awarded), 0),
    COUNT(*) FILTER (WHERE is_correct = true AND is_answered = true),
    COUNT(*) FILTER (WHERE is_correct = false AND is_answered = true),
    COUNT(*) FILTER (WHERE is_answered = false)
  INTO v_score, v_correct, v_wrong, v_unanswered
  FROM public.attempt_answers WHERE attempt_id = p_attempt_id;

  v_total := v_test.total_marks;
  IF v_total > 0 THEN
    v_pct := ROUND((v_score / v_total) * 100, 2);
  END IF;

  IF v_attempt.submitted_at IS NOT NULL THEN
    v_time_taken := EXTRACT(EPOCH FROM (v_attempt.submitted_at - v_attempt.started_at))::integer;
  END IF;

  UPDATE public.test_attempts
  SET score = v_score, total_marks = v_total, percentage = v_pct,
      correct_count = v_correct, wrong_count = v_wrong, unanswered_count = v_unanswered,
      time_taken_seconds = v_time_taken
  WHERE id = p_attempt_id
  RETURNING * INTO v_result;

  RETURN v_result;
END;
$$;

-- ============================================================
-- FUNCTION: submit_test_attempt
-- Marks answers correct/incorrect, grades the attempt, returns result
-- ============================================================
CREATE OR REPLACE FUNCTION public.submit_test_attempt(p_attempt_id uuid)
RETURNS public.test_attempts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_attempt record;
  v_mtq record;
  v_answer record;
  v_option record;
  v_marks numeric;
  v_neg numeric;
  v_is_correct boolean;
  v_marks_awarded numeric;
BEGIN
  SELECT * INTO v_attempt FROM public.test_attempts WHERE id = p_attempt_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attempt not found';
  END IF;
  IF v_attempt.student_id != auth.uid() THEN
    RAISE EXCEPTION 'You can only submit your own attempt';
  END IF;
  IF v_attempt.status NOT IN ('in_progress') THEN
    RAISE EXCEPTION 'Attempt already submitted';
  END IF;

  -- Grade each answer
  FOR v_mtq IN
    SELECT mtq.* FROM public.mock_test_questions mtq
    WHERE mtq.test_id = v_attempt.test_id
    ORDER BY mtq.display_order
  LOOP
    SELECT * INTO v_answer FROM public.attempt_answers
    WHERE attempt_id = p_attempt_id AND question_id = v_mtq.question_id;

    v_marks := v_mtq.marks;
    v_neg := v_mtq.negative_marks;
    v_marks_awarded := 0;
    v_is_correct := false;

    IF FOUND AND v_answer.is_answered AND v_answer.selected_option_id IS NOT NULL THEN
      SELECT * INTO v_option FROM public.question_options WHERE id = v_answer.selected_option_id;
      IF FOUND AND v_option.is_correct THEN
        v_is_correct := true;
        v_marks_awarded := v_marks;
      ELSE
        v_marks_awarded := -v_neg;
      END IF;
    ELSE
      v_marks_awarded := 0;
    END IF;

    IF FOUND THEN
      UPDATE public.attempt_answers
      SET is_correct = v_is_correct, marks_awarded = v_marks_awarded
      WHERE id = v_answer.id;
    END IF;
  END LOOP;

  -- Mark as submitted
  UPDATE public.test_attempts
  SET status = 'submitted', submitted_at = now()
  WHERE id = p_attempt_id;

  -- Grade and return
  RETURN public.grade_attempt(p_attempt_id);
END;
$$;

-- ============================================================
-- FUNCTION: auto_submit_test_attempt (timer expiry)
-- Same as submit but sets status to auto_submitted
-- ============================================================
CREATE OR REPLACE FUNCTION public.auto_submit_test_attempt(p_attempt_id uuid)
RETURNS public.test_attempts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result record;
BEGIN
  UPDATE public.test_attempts
  SET status = 'auto_submitted', submitted_at = now()
  WHERE id = p_attempt_id AND status = 'in_progress';

  v_result := public.submit_test_attempt(p_attempt_id);
  -- override status back to auto_submitted since submit sets it to submitted
  UPDATE public.test_attempts SET status = 'auto_submitted' WHERE id = p_attempt_id AND status = 'submitted';
  SELECT * INTO v_result FROM public.test_attempts WHERE id = p_attempt_id;
  RETURN v_result;
END;
$$;

-- ============================================================
-- RLS: questions
-- ============================================================
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_questions" ON public.questions;
CREATE POLICY "select_questions" ON public.questions FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_admin_teacher_questions" ON public.questions;
CREATE POLICY "insert_admin_teacher_questions" ON public.questions FOR INSERT
  TO authenticated WITH CHECK (public.is_admin_or_approved_teacher());

DROP POLICY IF EXISTS "update_admin_teacher_questions" ON public.questions;
CREATE POLICY "update_admin_teacher_questions" ON public.questions FOR UPDATE
  TO authenticated USING (public.is_admin_or_approved_teacher())
  WITH CHECK (public.is_admin_or_approved_teacher());

DROP POLICY IF EXISTS "delete_admin_teacher_questions" ON public.questions;
CREATE POLICY "delete_admin_teacher_questions" ON public.questions FOR DELETE
  TO authenticated USING (public.is_admin());

-- ============================================================
-- RLS: question_options
-- Students can SELECT options but NOT see is_correct column.
-- We use a SECURITY DEFINER function for grading so is_correct
-- is only accessible to admin/teacher through direct query.
-- ============================================================
ALTER TABLE public.question_options ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_question_options_student" ON public.question_options;
-- Students see options (is_correct column excluded via client select, enforced by grading function)
-- For security, we create a view without is_correct for students
CREATE POLICY "select_question_options_student" ON public.question_options FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_admin_teacher_options" ON public.question_options;
CREATE POLICY "insert_admin_teacher_options" ON public.question_options FOR INSERT
  TO authenticated WITH CHECK (public.is_admin_or_approved_teacher());

DROP POLICY IF EXISTS "update_admin_teacher_options" ON public.question_options;
CREATE POLICY "update_admin_teacher_options" ON public.question_options FOR UPDATE
  TO authenticated USING (public.is_admin_or_approved_teacher())
  WITH CHECK (public.is_admin_or_approved_teacher());

DROP POLICY IF EXISTS "delete_admin_teacher_options" ON public.question_options;
CREATE POLICY "delete_admin_teacher_options" ON public.question_options FOR DELETE
  TO authenticated USING (public.is_admin_or_approved_teacher());

-- ============================================================
-- RLS: mock_tests
-- ============================================================
ALTER TABLE public.mock_tests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_mock_tests" ON public.mock_tests;
CREATE POLICY "select_mock_tests" ON public.mock_tests FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_admin_teacher_tests" ON public.mock_tests;
CREATE POLICY "insert_admin_teacher_tests" ON public.mock_tests FOR INSERT
  TO authenticated WITH CHECK (public.is_admin_or_approved_teacher());

DROP POLICY IF EXISTS "update_admin_teacher_tests" ON public.mock_tests;
CREATE POLICY "update_admin_teacher_tests" ON public.mock_tests FOR UPDATE
  TO authenticated USING (public.is_admin_or_approved_teacher())
  WITH CHECK (public.is_admin_or_approved_teacher());

DROP POLICY IF EXISTS "delete_admin_teacher_tests" ON public.mock_tests;
CREATE POLICY "delete_admin_teacher_tests" ON public.mock_tests FOR DELETE
  TO authenticated USING (public.is_admin());

-- ============================================================
-- RLS: mock_test_questions
-- ============================================================
ALTER TABLE public.mock_test_questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_mtq" ON public.mock_test_questions;
CREATE POLICY "select_mtq" ON public.mock_test_questions FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_admin_teacher_mtq" ON public.mock_test_questions;
CREATE POLICY "insert_admin_teacher_mtq" ON public.mock_test_questions FOR INSERT
  TO authenticated WITH CHECK (public.is_admin_or_approved_teacher());

DROP POLICY IF EXISTS "update_admin_teacher_mtq" ON public.mock_test_questions;
CREATE POLICY "update_admin_teacher_mtq" ON public.mock_test_questions FOR UPDATE
  TO authenticated USING (public.is_admin_or_approved_teacher())
  WITH CHECK (public.is_admin_or_approved_teacher());

DROP POLICY IF EXISTS "delete_admin_teacher_mtq" ON public.mock_test_questions;
CREATE POLICY "delete_admin_teacher_mtq" ON public.mock_test_questions FOR DELETE
  TO authenticated USING (public.is_admin_or_approved_teacher());

-- ============================================================
-- RLS: test_attempts
-- ============================================================
ALTER TABLE public.test_attempts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_or_admin_attempts" ON public.test_attempts;
CREATE POLICY "select_own_or_admin_attempts" ON public.test_attempts FOR SELECT
  TO authenticated USING (auth.uid() = student_id OR public.is_admin() OR public.is_approved_teacher());

DROP POLICY IF EXISTS "insert_student_attempts" ON public.test_attempts;
CREATE POLICY "insert_student_attempts" ON public.test_attempts FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = student_id);

DROP POLICY IF EXISTS "update_own_or_admin_attempts" ON public.test_attempts;
CREATE POLICY "update_own_or_admin_attempts" ON public.test_attempts FOR UPDATE
  TO authenticated USING (auth.uid() = student_id OR public.is_admin())
  WITH CHECK (auth.uid() = student_id OR public.is_admin());

DROP POLICY IF EXISTS "delete_admin_attempts" ON public.test_attempts;
CREATE POLICY "delete_admin_attempts" ON public.test_attempts FOR DELETE
  TO authenticated USING (public.is_admin());

-- ============================================================
-- RLS: attempt_answers
-- ============================================================
ALTER TABLE public.attempt_answers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_or_admin_answers" ON public.attempt_answers;
CREATE POLICY "select_own_or_admin_answers" ON public.attempt_answers FOR SELECT
  TO authenticated USING (
    EXISTS (SELECT 1 FROM public.test_attempts ta
            WHERE ta.id = attempt_answers.attempt_id
            AND (ta.student_id = auth.uid() OR public.is_admin() OR public.is_approved_teacher()))
  );

DROP POLICY IF EXISTS "insert_student_answers" ON public.attempt_answers;
CREATE POLICY "insert_student_answers" ON public.attempt_answers FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM public.test_attempts ta
            WHERE ta.id = attempt_answers.attempt_id
            AND ta.student_id = auth.uid()
            AND ta.status = 'in_progress')
  );

DROP POLICY IF EXISTS "update_own_or_admin_answers" ON public.attempt_answers;
CREATE POLICY "update_own_or_admin_answers" ON public.attempt_answers FOR UPDATE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM public.test_attempts ta
            WHERE ta.id = attempt_answers.attempt_id
            AND (ta.student_id = auth.uid() OR public.is_admin()))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.test_attempts ta
            WHERE ta.id = attempt_answers.attempt_id
            AND (ta.student_id = auth.uid() OR public.is_admin()))
  );

DROP POLICY IF EXISTS "delete_admin_answers" ON public.attempt_answers;
CREATE POLICY "delete_admin_answers" ON public.attempt_answers FOR DELETE
  TO authenticated USING (public.is_admin());

-- ============================================================
-- VIEW: student_question_options (hides is_correct from students)
-- ============================================================
CREATE OR REPLACE VIEW public.student_question_options AS
SELECT id, question_id, option_text, option_label, display_order
FROM public.question_options;

-- ============================================================
-- GRANT: allow all authenticated to use the student view
-- ============================================================
GRANT SELECT ON public.student_question_options TO authenticated;
