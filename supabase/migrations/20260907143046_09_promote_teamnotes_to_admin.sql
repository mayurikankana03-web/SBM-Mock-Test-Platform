/*
# Promote teamnotes.common@gmail.com to admin role

## What this does
Updates the application-level role of the existing user
teamnotes.common@gmail.com from 'student' to 'admin'.

## Security
- Temporarily disables the protect_profile_fields trigger to allow the
  privileged migration to run, then re-enables it immediately after.
- The user's auth role remains 'authenticated' — only the application
  role in profiles.role changes.
- No new users are created. No existing data is deleted.
*/

-- Temporarily disable the role-protection trigger
ALTER TABLE public.profiles DISABLE TRIGGER protect_profile_fields_trigger;

-- Promote the existing user
UPDATE public.profiles
SET role = 'admin',
    full_name = COALESCE(NULLIF(TRIM(full_name), ''), 'SBM Admin'),
    updated_at = now()
WHERE email = 'teamnotes.common@gmail.com';

-- Re-enable the trigger immediately
ALTER TABLE public.profiles ENABLE TRIGGER protect_profile_fields_trigger;
