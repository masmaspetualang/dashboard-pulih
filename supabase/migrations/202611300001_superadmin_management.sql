-- Enables one daily dose log per medication/time and guarded Auth user deletion.
-- User-editable Auth metadata must never grant privileged application roles.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  user_full_name TEXT;
BEGIN
  user_full_name := COALESCE(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1));

  INSERT INTO public.profiles (id, role, full_name, email, phone)
  VALUES (
    new.id,
    'patient',
    user_full_name,
    new.email,
    new.raw_user_meta_data->>'phone'
  )
  ON CONFLICT (id) DO UPDATE
  SET full_name = EXCLUDED.full_name,
      email = EXCLUDED.email;

  INSERT INTO public.patient_details (patient_id)
  VALUES (new.id)
  ON CONFLICT (patient_id) DO NOTHING;

  RETURN new;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS medication_logs_daily_schedule_uidx
  ON public.medication_logs (medication_id, scheduled_date, scheduled_time);

CREATE OR REPLACE FUNCTION public.admin_delete_user(target_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.get_my_role() <> 'superadmin' THEN
    RAISE EXCEPTION 'Only a superadmin can delete managed users.' USING ERRCODE = '42501';
  END IF;

  IF target_user_id = auth.uid() THEN
    RAISE EXCEPTION 'A superadmin cannot delete their own account.' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = target_user_id AND role IN ('patient', 'admin')
  ) THEN
    RAISE EXCEPTION 'Only patient and admin accounts can be deleted.' USING ERRCODE = '42501';
  END IF;

  DELETE FROM auth.users WHERE id = target_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_user(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(uuid) TO authenticated;
