/*
# Academic Structure Enhancement: Multilingual + Display Order + Teacher Assignments

## Overview
Enhances the existing academic hierarchy tables with multilingual name/description
columns (Assamese + Hindi with English fallback), display_order for custom sorting,
and a flexible teacher_assignments table that supports assignment at any hierarchy level.

## Changes to existing tables (ALTER — additive only, no data loss)
### education_categories, boards, exams, classes, subjects, chapters, topics
- `name_asm` text — Assamese name (nullable, English fallback)
- `name_hin` text — Hindi name (nullable, English fallback)
- `description_asm` text — Assamese description
- `description_hin` text — Hindi description
- `display_order` integer — sort position (default 0)

## New Tables
### teacher_assignments
Flexible teacher-to-hierarchy-level assignments at any level.
- board_id, exam_id, class_id, subject_id, chapter_id, topic_id (all nullable)
- teacher_id, assigned_by, is_active, created_at
- CHECK constraint: at least one target must be non-null

## New Functions
### get_teacher_assigned_subjects
SECURITY DEFINER — returns subject IDs a teacher is assigned to. Admins get all.
### can_teacher_access_subject
Returns true if admin OR approved teacher with access to the subject.

## Security
- teacher_assignments: RLS enabled, admin full CRUD, teachers read own only
*/

-- ============================================================
-- Add multilingual + display_order columns to all hierarchy tables
-- ============================================================
DO $$
DECLARE
  tbl text;
  col_exists boolean;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'education_categories','boards','exams','classes','subjects','chapters','topics'
  ]
  LOOP
    EXECUTE format('SELECT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=''public'' AND table_name=%L AND column_name=''name_asm'')', tbl) INTO col_exists;
    IF NOT col_exists THEN EXECUTE format('ALTER TABLE public.%I ADD COLUMN name_asm text', tbl); END IF;

    EXECUTE format('SELECT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=''public'' AND table_name=%L AND column_name=''name_hin'')', tbl) INTO col_exists;
    IF NOT col_exists THEN EXECUTE format('ALTER TABLE public.%I ADD COLUMN name_hin text', tbl); END IF;

    EXECUTE format('SELECT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=''public'' AND table_name=%L AND column_name=''description_asm'')', tbl) INTO col_exists;
    IF NOT col_exists THEN EXECUTE format('ALTER TABLE public.%I ADD COLUMN description_asm text', tbl); END IF;

    EXECUTE format('SELECT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=''public'' AND table_name=%L AND column_name=''description_hin'')', tbl) INTO col_exists;
    IF NOT col_exists THEN EXECUTE format('ALTER TABLE public.%I ADD COLUMN description_hin text', tbl); END IF;

    EXECUTE format('SELECT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=''public'' AND table_name=%L AND column_name=''display_order'')', tbl) INTO col_exists;
    IF NOT col_exists THEN EXECUTE format('ALTER TABLE public.%I ADD COLUMN display_order integer NOT NULL DEFAULT 0', tbl); END IF;
  END LOOP;
END $$;

CREATE INDEX IF NOT EXISTS education_categories_display_order_idx ON public.education_categories(display_order);
CREATE INDEX IF NOT EXISTS boards_display_order_idx ON public.boards(display_order);
CREATE INDEX IF NOT EXISTS exams_display_order_idx ON public.exams(display_order);
CREATE INDEX IF NOT EXISTS classes_display_order_idx ON public.classes(display_order);
CREATE INDEX IF NOT EXISTS subjects_display_order_idx ON public.subjects(display_order);
CREATE INDEX IF NOT EXISTS chapters_display_order_idx ON public.chapters(display_order);
CREATE INDEX IF NOT EXISTS topics_display_order_idx ON public.topics(display_order);

-- ============================================================
-- TABLE: teacher_assignments
-- ============================================================
CREATE TABLE IF NOT EXISTS public.teacher_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  board_id uuid REFERENCES public.boards(id) ON DELETE CASCADE,
  exam_id uuid REFERENCES public.exams(id) ON DELETE CASCADE,
  class_id uuid REFERENCES public.classes(id) ON DELETE CASCADE,
  subject_id uuid REFERENCES public.subjects(id) ON DELETE CASCADE,
  chapter_id uuid REFERENCES public.chapters(id) ON DELETE CASCADE,
  topic_id uuid REFERENCES public.topics(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT teacher_assignment_has_target CHECK (
    board_id IS NOT NULL OR exam_id IS NOT NULL OR class_id IS NOT NULL
    OR subject_id IS NOT NULL OR chapter_id IS NOT NULL OR topic_id IS NOT NULL
  )
);

CREATE INDEX IF NOT EXISTS teacher_assignments_teacher_id_idx ON public.teacher_assignments(teacher_id);
CREATE INDEX IF NOT EXISTS teacher_assignments_subject_id_idx ON public.teacher_assignments(subject_id);
CREATE INDEX IF NOT EXISTS teacher_assignments_board_id_idx ON public.teacher_assignments(board_id);
CREATE INDEX IF NOT EXISTS teacher_assignments_class_id_idx ON public.teacher_assignments(class_id);
CREATE INDEX IF NOT EXISTS teacher_assignments_is_active_idx ON public.teacher_assignments(is_active);

-- ============================================================
-- RLS: teacher_assignments
-- ============================================================
ALTER TABLE public.teacher_assignments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_teacher_assignments" ON public.teacher_assignments;
CREATE POLICY "select_teacher_assignments" ON public.teacher_assignments FOR SELECT
  TO authenticated USING (auth.uid() = teacher_id OR public.is_admin());

DROP POLICY IF EXISTS "insert_admin_teacher_assignments" ON public.teacher_assignments;
CREATE POLICY "insert_admin_teacher_assignments" ON public.teacher_assignments FOR INSERT
  TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "update_admin_teacher_assignments" ON public.teacher_assignments;
CREATE POLICY "update_admin_teacher_assignments" ON public.teacher_assignments FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "delete_admin_teacher_assignments" ON public.teacher_assignments;
CREATE POLICY "delete_admin_teacher_assignments" ON public.teacher_assignments FOR DELETE
  TO authenticated USING (public.is_admin());

-- ============================================================
-- FUNCTION: get_teacher_assigned_subjects
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_teacher_assigned_subjects()
RETURNS TABLE(subject_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
  v_is_approved boolean;
  v_teacher_id uuid := auth.uid();
BEGIN
  v_is_admin := public.is_admin();
  v_is_approved := public.is_approved_teacher();

  IF v_is_admin THEN
    RETURN QUERY SELECT id FROM public.subjects;
    RETURN;
  END IF;

  IF NOT v_is_approved THEN
    RETURN;
  END IF;

  -- Direct subject assignments
  RETURN QUERY
    SELECT DISTINCT ta.subject_id
    FROM public.teacher_assignments ta
    WHERE ta.teacher_id = v_teacher_id
      AND ta.is_active = true
      AND ta.subject_id IS NOT NULL;

  -- Class-level assignments → all subjects in that class
  RETURN QUERY
    SELECT DISTINCT s.id
    FROM public.subjects s
    INNER JOIN public.teacher_assignments ta ON ta.class_id = s.class_id
    WHERE ta.teacher_id = v_teacher_id
      AND ta.is_active = true
      AND ta.subject_id IS NULL;

  -- Board-level assignments
  RETURN QUERY
    SELECT DISTINCT s.id
    FROM public.subjects s
    INNER JOIN public.classes c ON c.id = s.class_id
    INNER JOIN public.exams e ON e.id = c.exam_id
    INNER JOIN public.boards b ON b.id = e.board_id
    INNER JOIN public.teacher_assignments ta ON ta.board_id = b.id
    WHERE ta.teacher_id = v_teacher_id
      AND ta.is_active = true
      AND ta.board_id IS NOT NULL
      AND ta.subject_id IS NULL
      AND ta.class_id IS NULL;

  -- Exam-level assignments
  RETURN QUERY
    SELECT DISTINCT s.id
    FROM public.subjects s
    INNER JOIN public.classes c ON c.id = s.class_id
    INNER JOIN public.teacher_assignments ta ON ta.exam_id = c.exam_id
    WHERE ta.teacher_id = v_teacher_id
      AND ta.is_active = true
      AND ta.exam_id IS NOT NULL
      AND ta.subject_id IS NULL
      AND ta.class_id IS NULL;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_teacher_assigned_subjects() TO authenticated, anon;

-- ============================================================
-- FUNCTION: can_teacher_access_subject
-- ============================================================
CREATE OR REPLACE FUNCTION public.can_teacher_access_subject(p_subject_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  IF public.is_admin() THEN
    RETURN true;
  END IF;

  IF NOT public.is_approved_teacher() THEN
    RETURN false;
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM public.get_teacher_assigned_subjects()
  WHERE subject_id = p_subject_id;

  RETURN v_count > 0;
END;
$$;

GRANT EXECUTE ON FUNCTION public.can_teacher_access_subject(uuid) TO authenticated, anon;
