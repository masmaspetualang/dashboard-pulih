-- Allow medical staff to edit profile details while keeping role escalation
-- restricted to superadmins. The application uses the public anon client only.
CREATE OR REPLACE FUNCTION public.prevent_non_superadmin_role_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.role IS DISTINCT FROM NEW.role
     AND public.get_my_role() IS DISTINCT FROM 'superadmin' THEN
    RAISE EXCEPTION 'Only a superadmin can change a user role.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profile_role_changes ON public.profiles;
CREATE TRIGGER protect_profile_role_changes
  BEFORE UPDATE OF role ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_non_superadmin_role_change();

DROP POLICY IF EXISTS "Admin dapat memperbarui profil pengguna" ON public.profiles;
CREATE POLICY "Admin dapat memperbarui profil pengguna"
  ON public.profiles FOR UPDATE
  USING (public.get_my_role() IN ('admin', 'superadmin'))
  WITH CHECK (public.get_my_role() IN ('admin', 'superadmin'));

GRANT SELECT, UPDATE ON public.profiles TO authenticated;
