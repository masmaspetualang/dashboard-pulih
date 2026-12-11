-- Patient reported effects belong to the patient's own medication record.
ALTER TABLE public.medications
  ADD COLUMN IF NOT EXISTS patient_effect TEXT;

COMMENT ON COLUMN public.medications.patient_effect IS
  'Effect or symptom reported by the patient after using this medication.';

DROP POLICY IF EXISTS "Patients can update their own medication effect"
  ON public.medications;
CREATE POLICY "Patients can update their own medication effect"
  ON public.medications FOR UPDATE
  USING (patient_id = auth.uid())
  WITH CHECK (patient_id = auth.uid());

-- Grant only column-level updates to patient sessions. The trigger below also
-- rejects attempts to change any other medication field from a patient client.
GRANT UPDATE (patient_effect) ON public.medications TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_patient_medication_effect_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.get_my_role() = 'patient'
     AND (to_jsonb(NEW) - 'patient_effect' - 'updated_at')
         IS DISTINCT FROM (to_jsonb(OLD) - 'patient_effect' - 'updated_at') THEN
    RAISE EXCEPTION 'Patients can only update the medication effect field.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_patient_medication_effect_update
  ON public.medications;
CREATE TRIGGER guard_patient_medication_effect_update
  BEFORE UPDATE ON public.medications
  FOR EACH ROW EXECUTE FUNCTION public.guard_patient_medication_effect_update();
