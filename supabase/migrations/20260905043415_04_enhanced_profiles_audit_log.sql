/*
# Enhanced Profiles and Audit Log

## Overview
This migration adds student-specific profile fields and creates an audit log table 
for tracking teacher status changes. It also adds a server-side function for 
managing teacher status changes with automatic audit logging.

## Changes to existing tables
### profiles (ALTER — additive only, no data loss)
- `board_id` (uuid, nullable) — FK to boards table, stores the student's education board
- `class_id` (uuid, nullable) — FK to classes table, stores the student's class/level
- `district` (text, default '') — student's district
- `school` (text, default '') — student's school name
- `date_of_birth` (date, nullable) — student's date of birth
- `account_status` (text, default 'active') — account status: active, suspended, deactivated

## New Tables
### audit_log
Tracks all admin actions on teacher accounts (approve, reject, suspend, reinstate).
- `id` — uuid primary key
- `actor_id` — uuid FK to profiles, the admin who performed the action
- `target_id` — uuid FK to profiles, the teacher whose status was changed
- `action` — text, the action performed (approve, reject, suspend, reinstate)
- `old_status` — text, previous teacher status
- `new_status` — text, new teacher status
- `reason` — text, optional reason (used for rejections)
- `created_at` — timestamptz

## New Functions
### update_teacher_status
SECURITY DEFINER function that allows admins to change a teacher's status.
- Validates that the caller is an admin (server-side check)
- Updates teacher_profiles row
- Inserts an audit_log entry
- Returns the updated teacher profile
This ensures teacher status changes are always authorized server-side and always logged.

## Security
- audit_log: RLS enabled, admin-only write, admin + self read
- update_teacher_status: SECURITY DEFINER, checks is_admin() internally
- profile new columns: covered by existing profiles RLS policies
*/

-- ============================================================
-- ALTER: profiles — add new columns (additive, no data loss)
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'board_id') THEN
    ALTER TABLE public.profiles ADD COLUMN board_id uuid REFERENCES public.boards(id) ON DELETE SET NULL;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'class_id') THEN
    ALTER TABLE public.profiles ADD COLUMN class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'district') THEN
    ALTER TABLE public.profiles ADD COLUMN district text NOT NULL DEFAULT '';
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'school') THEN
    ALTER TABLE public.profiles ADD COLUMN school text NOT NULL DEFAULT '';
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'date_of_birth') THEN
    ALTER TABLE public.profiles ADD COLUMN date_of_birth date;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'account_status') THEN
    ALTER TABLE public.profiles ADD COLUMN account_status text NOT NULL DEFAULT 'active' 
      CHECK (account_status IN ('active', 'suspended', 'deactivated'));
  END IF;
END $$;

-- ============================================================
-- TABLE: audit_log
-- ============================================================
CREATE TABLE IF NOT EXISTS public.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  target_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  old_status text NOT NULL DEFAULT '',
  new_status text NOT NULL DEFAULT '',
  reason text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_log_actor_id_idx ON public.audit_log(actor_id);
CREATE INDEX IF NOT EXISTS audit_log_target_id_idx ON public.audit_log(target_id);
CREATE INDEX IF NOT EXISTS audit_log_created_at_idx ON public.audit_log(created_at DESC);

-- ============================================================
-- RLS: audit_log
-- ============================================================
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_audit_log" ON public.audit_log;
CREATE POLICY "select_audit_log" ON public.audit_log FOR SELECT
  TO authenticated USING (
    public.is_admin() OR auth.uid() = target_id
  );

DROP POLICY IF EXISTS "insert_admin_audit_log" ON public.audit_log;
CREATE POLICY "insert_admin_audit_log" ON public.audit_log FOR INSERT
  TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "delete_admin_audit_log" ON public.audit_log;
CREATE POLICY "delete_admin_audit_log" ON public.audit_log FOR DELETE
  TO authenticated USING (public.is_admin());

-- ============================================================
-- FUNCTION: update_teacher_status
-- Server-side teacher status management with audit logging
-- ============================================================
CREATE OR REPLACE FUNCTION public.update_teacher_status(
  p_teacher_profile_id uuid,
  p_action text,
  p_reason text DEFAULT ''
)
RETURNS public.teacher_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_teacher record;
  v_old_status text;
  v_new_status text;
  v_updated record;
BEGIN
  -- Server-side authorization: only admins can change teacher status
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can change teacher status';
  END IF;

  -- Fetch the teacher profile
  SELECT * INTO v_teacher FROM public.teacher_profiles WHERE id = p_teacher_profile_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Teacher profile not found';
  END IF;

  v_old_status := v_teacher.status;

  -- Determine new status based on action
  p_action := LOWER(p_action);
  IF p_action = 'approve' THEN
    v_new_status := 'approved';
  ELSIF p_action = 'reject' THEN
    v_new_status := 'rejected';
  ELSIF p_action = 'suspend' THEN
    v_new_status := 'suspended';
  ELSIF p_action = 'reinstate' THEN
    v_new_status := 'approved';
  ELSE
    RAISE EXCEPTION 'Invalid action. Use: approve, reject, suspend, or reinstate';
  END IF;

  -- Don't allow no-op changes
  IF v_old_status = v_new_status THEN
    RAISE EXCEPTION 'Teacher is already %', v_new_status;
  END IF;

  -- Update the teacher profile
  UPDATE public.teacher_profiles
  SET 
    status = v_new_status,
    rejection_reason = CASE WHEN p_action = 'reject' THEN p_reason ELSE '' END,
    approved_by = CASE WHEN p_action IN ('approve', 'reinstate') THEN auth.uid() ELSE approved_by END,
    approved_at = CASE WHEN p_action IN ('approve', 'reinstate') THEN now() ELSE approved_at END
  WHERE id = p_teacher_profile_id
  RETURNING * INTO v_updated;

  -- Insert audit log entry
  INSERT INTO public.audit_log (actor_id, target_id, action, old_status, new_status, reason)
  VALUES (auth.uid(), v_teacher.user_id, p_action, v_old_status, v_new_status, p_reason);

  RETURN v_updated;
END;
$$;
