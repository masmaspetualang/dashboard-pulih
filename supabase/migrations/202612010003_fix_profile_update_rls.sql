-- Avoid re-reading profiles from its own RLS policy, which can trigger
-- recursive policy evaluation when a patient saves their own profile.
DROP POLICY IF EXISTS "Pengguna dapat memperbarui data profil dasar sendiri"
  ON public.profiles;

CREATE POLICY "Pengguna dapat memperbarui data profil dasar sendiri"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    (auth.uid() = id AND role = public.get_my_role())
    OR public.get_my_role() = 'superadmin'
  );
