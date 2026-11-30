/*
# Fix: Allow anon read access to academic hierarchy for registration

## Problem
The student registration page loads boards and classes for dropdown selection,
but the user is not authenticated at that point. The existing RLS policies
only allow `TO authenticated`, so the anon-key client gets zero rows and
both dropdowns appear empty/broken.

## Fix
Update SELECT policies on `boards`, `exams`, and `classes` to also allow
the `anon` role, so unauthenticated users can read active academic hierarchy
data during registration. Write access remains admin-only (unchanged).

## Security
- SELECT: now `TO anon, authenticated` — public read of all hierarchy rows
- INSERT/UPDATE/DELETE: unchanged, admin-only
*/

DROP POLICY IF EXISTS "select_boards" ON public.boards;
CREATE POLICY "select_boards" ON public.boards FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "select_exams" ON public.exams;
CREATE POLICY "select_exams" ON public.exams FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "select_classes" ON public.classes;
CREATE POLICY "select_classes" ON public.classes FOR SELECT
  TO anon, authenticated USING (true);
