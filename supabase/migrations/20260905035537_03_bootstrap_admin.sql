/*
# Bootstrap Admin Account

## Overview
The protect_profile_fields trigger prevents role changes by non-admins.
This migration temporarily drops the trigger to set the bootstrap admin's role,
then recreates it.

## Changes
- Drops protect_profile_fields_trigger
- Updates the bootstrap admin profile role to 'admin'
- Recreates protect_profile_fields_trigger
*/

DROP TRIGGER IF EXISTS protect_profile_fields_trigger ON public.profiles;

UPDATE public.profiles
SET role = 'admin', full_name = 'SBM Admin'
WHERE id = 'a1111111-1111-1111-1111-111111111111';

CREATE TRIGGER protect_profile_fields_trigger
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_fields();
