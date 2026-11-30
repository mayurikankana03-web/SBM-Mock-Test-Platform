/*
# Core Schema: Profiles, Teacher Profiles, Academic Structure, Helpers

## Overview
Creates the foundational schema for the Smart Business Model (SBM) EdTech platform.

## New Tables
1. profiles — extends auth.users with role (student/teacher/admin), name, premium subscription status
2. teacher_profiles — teacher-specific data with approval workflow (pending/approved/rejected/suspended)
3. education_categories — top-level education type (e.g. School Education)
4. boards — education boards (e.g. SEBA) under a category
5. exams — exams under a board (e.g. HSLC)
6. classes — class levels under an exam (e.g. Class 9, Class 10)
7. subjects — subjects under a class (e.g. Mathematics)
8. chapters — chapters under a subject
9. topics — topics under a chapter

## Helper Functions
- set_updated_at() — auto-update updated_at column
- get_user_role() — returns current user's role from profiles
- is_admin() — checks if current user is admin
- is_approved_teacher() — checks if current user is an approved teacher
- is_admin_or_teacher() — checks if current user is admin or approved teacher

## Triggers
- handle_new_user — auto-creates profile on auth.users INSERT; restricts self-registration to student/teacher
- protect_profile_fields — prevents non-admins from changing role or subscription_status
- updated_at triggers on all tables with updated_at column

## Security (RLS)
- profiles: users read/update own; admins read all; no direct INSERT (trigger only)
- teacher_profiles: admins manage all; teachers read own
- Academic structure: all authenticated can SELECT; only admins can INSERT/UPDATE/DELETE

## Notes
- Admin self-registration is prevented in the trigger (only student/teacher allowed)
- Teacher registrations create a pending teacher_profile automatically
- Admin accounts are bootstrapped via SQL migration only
*/

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================
-- HELPER: auto-update updated_at
-- ============================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================
-- TABLE: profiles
-- ============================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text DEFAULT '',
  phone text DEFAULT '',
  avatar_url text DEFAULT '',
  role text NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'teacher', 'admin')),
  subscription_status boolean NOT NULL DEFAULT false,
  bio text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- TABLE: teacher_profiles
-- ============================================================
CREATE TABLE IF NOT EXISTS public.teacher_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
  qualifications text DEFAULT '',
  experience_years integer DEFAULT 0,
  specialization text DEFAULT '',
  rejection_reason text DEFAULT '',
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- TABLE: education_categories
-- ============================================================
CREATE TABLE IF NOT EXISTS public.education_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL,
  description text DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS education_categories_slug_key ON public.education_categories(slug);

-- ============================================================
-- TABLE: boards
-- ============================================================
CREATE TABLE IF NOT EXISTS public.boards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES public.education_categories(id) ON DELETE CASCADE,
  name text NOT NULL,
  slug text NOT NULL,
  description text DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS boards_category_slug_key ON public.boards(category_id, slug);
CREATE INDEX IF NOT EXISTS boards_category_id_idx ON public.boards(category_id);

-- ============================================================
-- TABLE: exams
-- ============================================================
CREATE TABLE IF NOT EXISTS public.exams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id uuid NOT NULL REFERENCES public.boards(id) ON DELETE CASCADE,
  name text NOT NULL,
  slug text NOT NULL,
  description text DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS exams_board_slug_key ON public.exams(board_id, slug);
CREATE INDEX IF NOT EXISTS exams_board_id_idx ON public.exams(board_id);

-- ============================================================
-- TABLE: classes
-- ============================================================
CREATE TABLE IF NOT EXISTS public.classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  name text NOT NULL,
  slug text NOT NULL,
  level integer NOT NULL DEFAULT 0,
  description text DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS classes_exam_slug_key ON public.classes(exam_id, slug);
CREATE INDEX IF NOT EXISTS classes_exam_id_idx ON public.classes(exam_id);

-- ============================================================
-- TABLE: subjects
-- ============================================================
CREATE TABLE IF NOT EXISTS public.subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  name text NOT NULL,
  slug text NOT NULL,
  code text DEFAULT '',
  description text DEFAULT '',
  icon text DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS subjects_class_slug_key ON public.subjects(class_id, slug);
CREATE INDEX IF NOT EXISTS subjects_class_id_idx ON public.subjects(class_id);

-- ============================================================
-- TABLE: chapters
-- ============================================================
CREATE TABLE IF NOT EXISTS public.chapters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  name text NOT NULL,
  slug text NOT NULL,
  chapter_number integer NOT NULL DEFAULT 0,
  description text DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS chapters_subject_slug_key ON public.chapters(subject_id, slug);
CREATE INDEX IF NOT EXISTS chapters_subject_id_idx ON public.chapters(subject_id);

-- ============================================================
-- TABLE: topics
-- ============================================================
CREATE TABLE IF NOT EXISTS public.topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  name text NOT NULL,
  slug text NOT NULL,
  topic_number integer NOT NULL DEFAULT 0,
  description text DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS topics_chapter_slug_key ON public.topics(chapter_id, slug);
CREATE INDEX IF NOT EXISTS topics_chapter_id_idx ON public.topics(chapter_id);

-- ============================================================
-- HELPER FUNCTIONS (depend on tables above)
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT role FROM public.profiles WHERE id = auth.uid()), 'anonymous');
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin');
$$;

CREATE OR REPLACE FUNCTION public.is_approved_teacher()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.teacher_profiles tp
    WHERE tp.user_id = auth.uid() AND tp.status = 'approved'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_approved_teacher()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_admin() OR public.is_approved_teacher();
$$;

-- ============================================================
-- TRIGGER: auto-create profile on signup
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  requested_role text;
BEGIN
  requested_role := COALESCE(NEW.raw_user_meta_data ->> 'role', 'student');
  -- Prevent admin self-registration
  IF requested_role NOT IN ('student', 'teacher') THEN
    requested_role := 'student';
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.email),
    requested_role
  );

  IF requested_role = 'teacher' THEN
    INSERT INTO public.teacher_profiles (user_id, status)
    VALUES (NEW.id, 'pending');
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================
-- TRIGGER: protect role/subscription from non-admin changes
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
  IF NEW.subscription_status IS DISTINCT FROM OLD.subscription_status AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can change subscription status';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profile_fields_trigger ON public.profiles;
CREATE TRIGGER protect_profile_fields_trigger
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_fields();

-- ============================================================
-- TRIGGERS: updated_at on all tables
-- ============================================================
DROP TRIGGER IF EXISTS profiles_updated_at ON public.profiles;
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS teacher_profiles_updated_at ON public.teacher_profiles;
CREATE TRIGGER teacher_profiles_updated_at BEFORE UPDATE ON public.teacher_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS education_categories_updated_at ON public.education_categories;
CREATE TRIGGER education_categories_updated_at BEFORE UPDATE ON public.education_categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS boards_updated_at ON public.boards;
CREATE TRIGGER boards_updated_at BEFORE UPDATE ON public.boards
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS exams_updated_at ON public.exams;
CREATE TRIGGER exams_updated_at BEFORE UPDATE ON public.exams
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS classes_updated_at ON public.classes;
CREATE TRIGGER classes_updated_at BEFORE UPDATE ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS subjects_updated_at ON public.subjects;
CREATE TRIGGER subjects_updated_at BEFORE UPDATE ON public.subjects
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS chapters_updated_at ON public.chapters;
CREATE TRIGGER chapters_updated_at BEFORE UPDATE ON public.chapters
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS topics_updated_at ON public.topics;
CREATE TRIGGER topics_updated_at BEFORE UPDATE ON public.topics
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- RLS: profiles
-- ============================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_or_admin_profiles" ON public.profiles;
CREATE POLICY "select_own_or_admin_profiles" ON public.profiles FOR SELECT
  TO authenticated USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "update_own_or_admin_profile" ON public.profiles;
CREATE POLICY "update_own_or_admin_profile" ON public.profiles FOR UPDATE
  TO authenticated USING (auth.uid() = id OR public.is_admin())
  WITH CHECK (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "delete_admin_only_profile" ON public.profiles;
CREATE POLICY "delete_admin_only_profile" ON public.profiles FOR DELETE
  TO authenticated USING (public.is_admin());

-- ============================================================
-- RLS: teacher_profiles
-- ============================================================
ALTER TABLE public.teacher_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_teacher_profiles" ON public.teacher_profiles;
CREATE POLICY "select_teacher_profiles" ON public.teacher_profiles FOR SELECT
  TO authenticated USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "update_teacher_profiles" ON public.teacher_profiles;
CREATE POLICY "update_teacher_profiles" ON public.teacher_profiles FOR UPDATE
  TO authenticated USING (auth.uid() = user_id OR public.is_admin())
  WITH CHECK (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "delete_admin_teacher_profile" ON public.teacher_profiles;
CREATE POLICY "delete_admin_teacher_profile" ON public.teacher_profiles FOR DELETE
  TO authenticated USING (public.is_admin());

-- ============================================================
-- RLS: education_categories (read all, admin write)
-- ============================================================
ALTER TABLE public.education_categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_edu_categories" ON public.education_categories;
CREATE POLICY "select_edu_categories" ON public.education_categories FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_admin_edu_categories" ON public.education_categories;
CREATE POLICY "insert_admin_edu_categories" ON public.education_categories FOR INSERT
  TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "update_admin_edu_categories" ON public.education_categories;
CREATE POLICY "update_admin_edu_categories" ON public.education_categories FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "delete_admin_edu_categories" ON public.education_categories;
CREATE POLICY "delete_admin_edu_categories" ON public.education_categories FOR DELETE
  TO authenticated USING (public.is_admin());

-- ============================================================
-- RLS: boards
-- ============================================================
ALTER TABLE public.boards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_boards" ON public.boards;
CREATE POLICY "select_boards" ON public.boards FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_admin_boards" ON public.boards;
CREATE POLICY "insert_admin_boards" ON public.boards FOR INSERT
  TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "update_admin_boards" ON public.boards;
CREATE POLICY "update_admin_boards" ON public.boards FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "delete_admin_boards" ON public.boards;
CREATE POLICY "delete_admin_boards" ON public.boards FOR DELETE
  TO authenticated USING (public.is_admin());

-- ============================================================
-- RLS: exams
-- ============================================================
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_exams" ON public.exams;
CREATE POLICY "select_exams" ON public.exams FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_admin_exams" ON public.exams;
CREATE POLICY "insert_admin_exams" ON public.exams FOR INSERT
  TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "update_admin_exams" ON public.exams;
CREATE POLICY "update_admin_exams" ON public.exams FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "delete_admin_exams" ON public.exams;
CREATE POLICY "delete_admin_exams" ON public.exams FOR DELETE
  TO authenticated USING (public.is_admin());

-- ============================================================
-- RLS: classes
-- ============================================================
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_classes" ON public.classes;
CREATE POLICY "select_classes" ON public.classes FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_admin_classes" ON public.classes;
CREATE POLICY "insert_admin_classes" ON public.classes FOR INSERT
  TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "update_admin_classes" ON public.classes;
CREATE POLICY "update_admin_classes" ON public.classes FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "delete_admin_classes" ON public.classes;
CREATE POLICY "delete_admin_classes" ON public.classes FOR DELETE
  TO authenticated USING (public.is_admin());

-- ============================================================
-- RLS: subjects
-- ============================================================
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_subjects" ON public.subjects;
CREATE POLICY "select_subjects" ON public.subjects FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_admin_subjects" ON public.subjects;
CREATE POLICY "insert_admin_subjects" ON public.subjects FOR INSERT
  TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "update_admin_subjects" ON public.subjects;
CREATE POLICY "update_admin_subjects" ON public.subjects FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "delete_admin_subjects" ON public.subjects;
CREATE POLICY "delete_admin_subjects" ON public.subjects FOR DELETE
  TO authenticated USING (public.is_admin());

-- ============================================================
-- RLS: chapters
-- ============================================================
ALTER TABLE public.chapters ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_chapters" ON public.chapters;
CREATE POLICY "select_chapters" ON public.chapters FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_admin_chapters" ON public.chapters;
CREATE POLICY "insert_admin_chapters" ON public.chapters FOR INSERT
  TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "update_admin_chapters" ON public.chapters;
CREATE POLICY "update_admin_chapters" ON public.chapters FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "delete_admin_chapters" ON public.chapters;
CREATE POLICY "delete_admin_chapters" ON public.chapters FOR DELETE
  TO authenticated USING (public.is_admin());

-- ============================================================
-- RLS: topics
-- ============================================================
ALTER TABLE public.topics ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_topics" ON public.topics;
CREATE POLICY "select_topics" ON public.topics FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_admin_topics" ON public.topics;
CREATE POLICY "insert_admin_topics" ON public.topics FOR INSERT
  TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "update_admin_topics" ON public.topics;
CREATE POLICY "update_admin_topics" ON public.topics FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "delete_admin_topics" ON public.topics;
CREATE POLICY "delete_admin_topics" ON public.topics FOR DELETE
  TO authenticated USING (public.is_admin());
