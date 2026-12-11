-- Keep an archive of the fields removed from the patient education article.
-- This makes the cleanup reversible while the Expo project is reviewed.
CREATE TABLE IF NOT EXISTS public.education_article_legacy_archive (
  article_id UUID PRIMARY KEY,
  legacy_fields JSONB NOT NULL,
  archived_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.education_article_legacy_archive (article_id, legacy_fields)
SELECT
  id,
  jsonb_build_object(
    'reviewed_by', reviewed_by,
    'video_thumbnail_url', video_thumbnail_url,
    'video_duration_seconds', video_duration_seconds,
    'section_classification', section_classification,
    'section_pharmacotherapy', section_pharmacotherapy
  )
FROM public.education_articles
ON CONFLICT (article_id) DO NOTHING;

ALTER TABLE public.education_article_legacy_archive ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.education_article_legacy_archive FROM anon, authenticated;

ALTER TABLE public.education_articles
  DROP COLUMN IF EXISTS reviewed_by,
  DROP COLUMN IF EXISTS video_thumbnail_url,
  DROP COLUMN IF EXISTS video_duration_seconds,
  DROP COLUMN IF EXISTS section_classification,
  DROP COLUMN IF EXISTS section_pharmacotherapy;
