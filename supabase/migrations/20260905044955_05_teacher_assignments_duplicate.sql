/*
# Teacher Subject Assignments + Question Duplicate Function

## Overview
Adds a teacher_subject_assignments table to restrict which subjects a teacher can manage,
and a duplicate_question SECURITY DEFINER function for cloning questions.

## New Tables
### teacher_subject_assignments
Links approved teachers to specific subjects they are allowed to manage.
- `id` — uuid primary key
- `teacher_id` — uuid FK to profiles, the teacher
- `subject_id` — uuid FK to subjects, the assigned subject
- `assigned_by` — uuid FK to profiles, the admin who assigned
- `is_active` — boolean, whether the assignment is active
- `created_at` — timestamptz

## New Functions
### duplicate_question
SECURITY DEFINER function that clones a question and its options.
- Only admin or approved teachers can duplicate
- Teachers can only duplicate questions in their assigned subjects
- Returns the new question ID

### can_manage_subject
Returns true if the current user is admin OR an approved teacher assigned to the given subject.

## Security
- teacher_subject_assignments: RLS enabled, admin full access, teachers read own assignments
- duplicate_question: SECURITY DEFINER, checks authorization server-side
*/

-- ============================================================
-- TABLE: teacher_subject_assignments
-- ============================================================
CREATE TABLE IF NOT EXISTS public.teacher_subject_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS teacher_subject_assignments_teacher_subject_key
  ON public.teacher_subject_assignments(teacher_id, subject_id);
CREATE INDEX IF NOT EXISTS teacher_subject_assignments_teacher_id_idx ON public.teacher_subject_assignments(teacher_id);
CREATE INDEX IF NOT EXISTS teacher_subject_assignments_subject_id_idx ON public.teacher_subject_assignments(subject_id);

-- ============================================================
-- RLS: teacher_subject_assignments
-- ============================================================
ALTER TABLE public.teacher_subject_assignments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_tsa" ON public.teacher_subject_assignments;
CREATE POLICY "select_tsa" ON public.teacher_subject_assignments FOR SELECT
  TO authenticated USING (auth.uid() = teacher_id OR public.is_admin());

DROP POLICY IF EXISTS "insert_admin_tsa" ON public.teacher_subject_assignments;
CREATE POLICY "insert_admin_tsa" ON public.teacher_subject_assignments FOR INSERT
  TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "update_admin_tsa" ON public.teacher_subject_assignments;
CREATE POLICY "update_admin_tsa" ON public.teacher_subject_assignments FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "delete_admin_tsa" ON public.teacher_subject_assignments;
CREATE POLICY "delete_admin_tsa" ON public.teacher_subject_assignments FOR DELETE
  TO authenticated USING (public.is_admin());

-- ============================================================
-- FUNCTION: duplicate_question
-- Clones a question and its options. Admin can duplicate any;
-- teachers can only duplicate questions in their assigned subjects.
-- ============================================================
CREATE OR REPLACE FUNCTION public.duplicate_question(p_question_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_question record;
  v_new_id uuid;
  v_is_admin boolean;
  v_is_approved boolean;
  v_has_assignment boolean;
BEGIN
  v_is_admin := public.is_admin();
  v_is_approved := public.is_approved_teacher();

  IF NOT v_is_admin AND NOT v_is_approved THEN
    RAISE EXCEPTION 'Only admins or approved teachers can duplicate questions';
  END IF;

  SELECT * INTO v_question FROM public.questions WHERE id = p_question_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Question not found';
  END IF;

  -- Teachers can only duplicate questions in their assigned subjects
  IF NOT v_is_admin THEN
    SELECT EXISTS(
      SELECT 1 FROM public.teacher_subject_assignments
      WHERE teacher_id = auth.uid()
        AND subject_id = v_question.subject_id
        AND is_active = true
    ) INTO v_has_assignment;

    IF NOT v_has_assignment THEN
      RAISE EXCEPTION 'You are not assigned to this subject';
    END IF;
  END IF;

  -- Clone the question
  INSERT INTO public.questions (
    subject_id, chapter_id, topic_id, question_type, question_text,
    explanation, marks, negative_marks, difficulty, is_active, created_by
  )
  VALUES (
    v_question.subject_id, v_question.chapter_id, v_question.topic_id,
    v_question.question_type, v_question.question_text || ' (Copy)',
    v_question.explanation, v_question.marks, v_question.negative_marks,
    v_question.difficulty, false, auth.uid()
  )
  RETURNING id INTO v_new_id;

  -- Clone the options
  INSERT INTO public.question_options (question_id, option_text, option_label, is_correct, display_order)
  SELECT v_new_id, option_text, option_label, is_correct, display_order
  FROM public.question_options
  WHERE question_id = p_question_id
  ORDER BY display_order;

  RETURN v_new_id;
END;
$$;

-- ============================================================
-- HELPER: can_manage_subject
-- Returns true if the current user is admin OR an approved teacher
-- assigned to the given subject.
-- ============================================================
CREATE OR REPLACE FUNCTION public.can_manage_subject(p_subject_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_admin()
    OR (
      public.is_approved_teacher()
      AND EXISTS (
        SELECT 1 FROM public.teacher_subject_assignments
        WHERE teacher_id = auth.uid()
          AND subject_id = p_subject_id
          AND is_active = true
      )
    );
$$;
