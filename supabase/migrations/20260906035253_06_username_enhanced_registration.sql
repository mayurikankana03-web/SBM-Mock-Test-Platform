/*
# Username + Enhanced Registration Data

## Overview
Adds username support and enhances the handle_new_user trigger to capture
phone, board_id, class_id, and username from signup metadata. Also adds
a helper function for username-based login lookup and a unique constraint
on username.

## Changes
### profiles table (ALTER — additive)
- `username` — text, nullable, unique, lowercase stored

### handle_new_user function (replaced)
- Now captures username, phone, board_id, class_id from raw_user_meta_data

### get_email_by_identifier function (new)
- SECURITY DEFINER — given an email or username, returns the auth.users email
- Used by the frontend login to support "email or username" login

### Unique constraint on profiles.username
- Prevents duplicate usernames
*/

-- ============================================================
-- ALTER: profiles — add username column
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'username') THEN
    ALTER TABLE public.profiles ADD COLUMN username text;
  END IF;
END $$;

-- Create unique index on username (partial — only non-null)
CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_key
  ON public.profiles (lower(username))
  WHERE username IS NOT NULL;

-- ============================================================
-- FUNCTION: handle_new_user (replaced)
-- Now captures username, phone, board_id, class_id from metadata
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  requested_role text;
  v_username text;
BEGIN
  requested_role := COALESCE(NEW.raw_user_meta_data ->> 'role', 'student');
  -- Prevent admin self-registration
  IF requested_role NOT IN ('student', 'teacher') THEN
    requested_role := 'student';
  END IF;

  v_username := lower(NEW.raw_user_meta_data ->> 'username');
  -- If no username provided, derive from email
  IF v_username IS NULL OR v_username = '' THEN
    v_username := lower(split_part(NEW.email, '@', 1));
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role, username, phone, board_id, class_id)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.email),
    requested_role,
    v_username,
    COALESCE(NEW.raw_user_meta_data ->> 'phone', ''),
    NULLIF(NEW.raw_user_meta_data ->> 'board_id', '')::uuid,
    NULLIF(NEW.raw_user_meta_data ->> 'class_id', '')::uuid
  );

  IF requested_role = 'teacher' THEN
    INSERT INTO public.teacher_profiles (user_id, status)
    VALUES (NEW.id, 'pending');
  END IF;

  RETURN NEW;
END;
$$;

-- ============================================================
-- FUNCTION: get_email_by_identifier
-- Given an email or username, returns the auth.users email for login
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_email_by_identifier(p_identifier text)
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.email
  FROM auth.users u
  JOIN public.profiles p ON p.id = u.id
  WHERE lower(p.username) = lower(p_identifier)
     OR lower(u.email) = lower(p_identifier)
  LIMIT 1;
$$;

-- Grant execute to anon/authenticated so login flow can use it
GRANT EXECUTE ON FUNCTION public.get_email_by_identifier(text) TO authenticated, anon;
