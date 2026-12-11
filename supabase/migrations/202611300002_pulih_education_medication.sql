-- Pulih: education provenance, measured medication strength, and private editor uploads.
ALTER TABLE public.education_articles
  ADD COLUMN IF NOT EXISTS source_name TEXT,
  ADD COLUMN IF NOT EXISTS source_url TEXT,
  ADD COLUMN IF NOT EXISTS reviewed_by TEXT;

ALTER TABLE public.medications
  ADD COLUMN IF NOT EXISTS concentration TEXT;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'pulih-education',
  'pulih-education',
  true,
  52428800,
  ARRAY['video/mp4', 'video/quicktime', 'video/x-m4v', 'video/webm']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Education videos are readable by everyone" ON storage.objects;
CREATE POLICY "Education videos are readable by everyone"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'pulih-education');

DROP POLICY IF EXISTS "Medical staff can upload education videos" ON storage.objects;
CREATE POLICY "Medical staff can upload education videos"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'pulih-education'
    AND public.get_my_role() IN ('admin', 'superadmin')
  );

DROP POLICY IF EXISTS "Medical staff can update education videos" ON storage.objects;
CREATE POLICY "Medical staff can update education videos"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'pulih-education'
    AND public.get_my_role() IN ('admin', 'superadmin')
  )
  WITH CHECK (
    bucket_id = 'pulih-education'
    AND public.get_my_role() IN ('admin', 'superadmin')
  );

DROP POLICY IF EXISTS "Medical staff can delete education videos" ON storage.objects;
CREATE POLICY "Medical staff can delete education videos"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'pulih-education'
    AND public.get_my_role() IN ('admin', 'superadmin')
  );
