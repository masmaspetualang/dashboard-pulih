-- Liquid stock is measured in millilitres; solid medication stock remains in units.
ALTER TABLE public.medications
  ALTER COLUMN current_stock TYPE NUMERIC(10, 2) USING current_stock::NUMERIC(10, 2),
  ALTER COLUMN total_stock TYPE NUMERIC(10, 2) USING total_stock::NUMERIC(10, 2);

-- Ensure patients have the table privileges required by the profile editor's
-- profile and patient_details upserts, while RLS still limits rows to their own.
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.patient_details TO authenticated;

DROP POLICY IF EXISTS "Pengguna dapat memperbarui data profil dasar sendiri"
  ON public.profiles;
CREATE POLICY "Pengguna dapat memperbarui data profil dasar sendiri"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    (auth.uid() = id AND role = public.get_my_role())
    OR public.get_my_role() = 'superadmin'
  );

DROP POLICY IF EXISTS "Pasien atau Admin dapat memperbarui detail medis"
  ON public.patient_details;
CREATE POLICY "Pasien atau Admin dapat memperbarui detail medis"
  ON public.patient_details FOR UPDATE
  USING (patient_id = auth.uid() OR public.get_my_role() IN ('admin', 'superadmin'))
  WITH CHECK (patient_id = auth.uid() OR public.get_my_role() IN ('admin', 'superadmin'));

CREATE OR REPLACE FUNCTION public.confirm_medication_dose(p_log_id UUID)
RETURNS TABLE (taken_at TIMESTAMPTZ, current_stock NUMERIC)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_log public.medication_logs%ROWTYPE;
  v_med public.medications%ROWTYPE;
  v_amount NUMERIC;
  v_taken_at TIMESTAMPTZ := clock_timestamp();
BEGIN
  SELECT * INTO v_log
  FROM public.medication_logs
  WHERE id = p_log_id AND patient_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Jadwal obat tidak ditemukan.';
  END IF;
  IF v_log.status = 'taken' THEN
    SELECT m.current_stock INTO current_stock
    FROM public.medications AS m WHERE m.id = v_log.medication_id;
    taken_at := v_log.taken_at;
    RETURN NEXT;
    RETURN;
  END IF;

  SELECT * INTO v_med FROM public.medications
  WHERE id = v_log.medication_id AND patient_id = auth.uid()
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Obat tidak ditemukan.';
  END IF;

  IF lower(v_med.form) IN ('liquid', 'cairan') THEN
    v_amount := regexp_replace(v_med.dosage, '^\s*([0-9]+([.,][0-9]+)?).*$', '\1');
    v_amount := replace(v_amount::TEXT, ',', '.')::NUMERIC;
    IF v_med.dosage !~* '^\s*[0-9]+([.,][0-9]+)?\s*ml\b' THEN
      RAISE EXCEPTION 'Dosis obat cair harus diisi dalam ml (contoh: 5 ml).';
    END IF;
  ELSE
    v_amount := 1;
  END IF;

  UPDATE public.medications AS m
  SET current_stock = GREATEST(0, m.current_stock - v_amount), updated_at = v_taken_at
  WHERE m.id = v_med.id
  RETURNING m.current_stock INTO current_stock;

  UPDATE public.medication_logs AS l
  SET status = 'taken', taken_at = v_taken_at, snoozed_until = NULL
  WHERE l.id = v_log.id;

  taken_at := v_taken_at;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_medication_dose(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.confirm_medication_dose(UUID) TO authenticated;
