/*
  # Migration 14 — duplicate question check

  The existing "duplicate_question" function deliberately clones questions, so a hard uniqueness
  rule would break it. Instead the question forms call find_duplicate_question() before saving and
  ask the author to confirm. Compared ignoring case and extra spaces, inside the same subject.

  Runs with the caller's rights, so students (who cannot read questions) always get nothing.
*/

CREATE INDEX IF NOT EXISTS questions_subject_normtext_idx
  ON public.questions (subject_id, md5(lower(regexp_replace(btrim(question_text), '\s+', ' ', 'g'))));

CREATE OR REPLACE FUNCTION public.find_duplicate_question(
  p_subject_id uuid,
  p_text text,
  p_exclude_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT q.id
    FROM public.questions q
   WHERE p_subject_id IS NOT NULL
     AND q.subject_id = p_subject_id
     AND (p_exclude_id IS NULL OR q.id <> p_exclude_id)
     AND md5(lower(regexp_replace(btrim(q.question_text), '\s+', ' ', 'g')))
         = md5(lower(regexp_replace(btrim(p_text), '\s+', ' ', 'g')))
   LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.find_duplicate_question(uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.find_duplicate_question(uuid, text, uuid) TO authenticated;
