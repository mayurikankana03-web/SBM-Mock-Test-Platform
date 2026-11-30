/*
  # Migration 13 — storage bucket for question and option images

  The app uploads to a bucket named "question-images", but no earlier migration created it,
  so image upload fails on a fresh Supabase project.

  - Public read (images are shown to students inside tests)
  - Only admins and approved teachers can upload
  - Only admins can replace or delete
  - 5 MB limit, images only
*/

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('question-images', 'question-images', true, 5242880,
        ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "question_images_public_read" ON storage.objects;
CREATE POLICY "question_images_public_read" ON storage.objects FOR SELECT
  TO anon, authenticated USING (bucket_id = 'question-images');

DROP POLICY IF EXISTS "question_images_staff_insert" ON storage.objects;
CREATE POLICY "question_images_staff_insert" ON storage.objects FOR INSERT
  TO authenticated WITH CHECK (bucket_id = 'question-images' AND public.is_admin_or_approved_teacher());

DROP POLICY IF EXISTS "question_images_admin_update" ON storage.objects;
CREATE POLICY "question_images_admin_update" ON storage.objects FOR UPDATE
  TO authenticated USING (bucket_id = 'question-images' AND public.is_admin())
  WITH CHECK (bucket_id = 'question-images' AND public.is_admin());

DROP POLICY IF EXISTS "question_images_admin_delete" ON storage.objects;
CREATE POLICY "question_images_admin_delete" ON storage.objects FOR DELETE
  TO authenticated USING (bucket_id = 'question-images' AND public.is_admin());
