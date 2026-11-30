/*
# Enhance Question Bank: multilingual, image, hierarchy, audit

## What this does
Adds multilingual question/option/explanation text, image support, and
direct hierarchy columns (board_id, exam_id, class_id) to the existing
questions table. Also adds multilingual columns to question_options.
Adds indexes for filtering and a question_number field.

## Tables modified
1. `questions` — adds columns:
   - question_text_asm (text) — Assamese question text
   - question_text_hin (text) — Hindi question text
   - explanation_asm (text) — Assamese explanation
   - explanation_hin (text) — Hindi explanation
   - board_id (uuid FK boards) — board this question belongs to
   - exam_id (uuid FK exams) — exam this question belongs to
   - class_id (uuid FK classes) — class this question belongs to
   - question_number (int) — optional ordering number
   - image_url (text) — optional image URL for the question

2. `question_options` — adds columns:
   - option_text_asm (text) — Assamese option text
   - option_text_hin (text) — Hindi option text

## Indexes
- questions(board_id), questions(exam_id), questions(class_id),
  questions(subject_id), questions(chapter_id), questions(topic_id),
  questions(difficulty), questions(is_active), questions(question_type)

## Security
- No RLS policy changes — existing policies already enforce admin/teacher
  write access via is_admin() and is_admin_or_approved_teacher().
- Students can SELECT questions but the student_question_options view
  already strips is_correct from options.
*/

-- Add multilingual + hierarchy + image columns to questions
DO $$ BEGIN
  ALTER TABLE public.questions ADD COLUMN IF NOT EXISTS question_text_asm text;
  ALTER TABLE public.questions ADD COLUMN IF NOT EXISTS question_text_hin text;
  ALTER TABLE public.questions ADD COLUMN IF NOT EXISTS explanation_asm text DEFAULT '';
  ALTER TABLE public.questions ADD COLUMN IF NOT EXISTS explanation_hin text DEFAULT '';
  ALTER TABLE public.questions ADD COLUMN IF NOT EXISTS board_id uuid REFERENCES public.boards(id) ON DELETE SET NULL;
  ALTER TABLE public.questions ADD COLUMN IF NOT EXISTS exam_id uuid REFERENCES public.exams(id) ON DELETE SET NULL;
  ALTER TABLE public.questions ADD COLUMN IF NOT EXISTS class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL;
  ALTER TABLE public.questions ADD COLUMN IF NOT EXISTS question_number integer;
  ALTER TABLE public.questions ADD COLUMN IF NOT EXISTS image_url text;
END $$;

-- Add multilingual columns to question_options
DO $$ BEGIN
  ALTER TABLE public.question_options ADD COLUMN IF NOT EXISTS option_text_asm text;
  ALTER TABLE public.question_options ADD COLUMN IF NOT EXISTS option_text_hin text;
END $$;

-- Indexes for filtering
CREATE INDEX IF NOT EXISTS idx_questions_board ON public.questions(board_id);
CREATE INDEX IF NOT EXISTS idx_questions_exam ON public.questions(exam_id);
CREATE INDEX IF NOT EXISTS idx_questions_class ON public.questions(class_id);
CREATE INDEX IF NOT EXISTS idx_questions_subject ON public.questions(subject_id);
CREATE INDEX IF NOT EXISTS idx_questions_chapter ON public.questions(chapter_id);
CREATE INDEX IF NOT EXISTS idx_questions_topic ON public.questions(topic_id);
CREATE INDEX IF NOT EXISTS idx_questions_difficulty ON public.questions(difficulty);
CREATE INDEX IF NOT EXISTS idx_questions_active ON public.questions(is_active);
CREATE INDEX IF NOT EXISTS idx_questions_type ON public.questions(question_type);
