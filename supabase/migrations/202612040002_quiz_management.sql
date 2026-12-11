-- Multiple choice quiz content shared with the Pulih mobile application.
CREATE TABLE IF NOT EXISTS public.quizzes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  is_published BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.quiz_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id UUID NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  question TEXT NOT NULL,
  options JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT quiz_questions_four_options CHECK (
    jsonb_typeof(options) = 'object'
    AND options ?& ARRAY['A', 'B', 'C', 'D']
    AND jsonb_typeof(options->'A') = 'string'
    AND jsonb_typeof(options->'B') = 'string'
    AND jsonb_typeof(options->'C') = 'string'
    AND jsonb_typeof(options->'D') = 'string'
  )
);

-- Keep answer keys out of the question payload consumed by the mobile app.
CREATE TABLE IF NOT EXISTS public.quiz_answer_keys (
  question_id UUID PRIMARY KEY REFERENCES public.quiz_questions(id) ON DELETE CASCADE,
  answer_key CHAR(1) NOT NULL CHECK (answer_key IN ('A', 'B', 'C', 'D')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS quiz_questions_order_idx
  ON public.quiz_questions (quiz_id, position);

ALTER TABLE public.quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_answer_keys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read published quizzes" ON public.quizzes;
CREATE POLICY "Anyone can read published quizzes"
  ON public.quizzes FOR SELECT
  USING (is_published = true OR public.get_my_role() IN ('admin', 'superadmin'));

DROP POLICY IF EXISTS "Admins manage quizzes" ON public.quizzes;
CREATE POLICY "Admins manage quizzes"
  ON public.quizzes FOR ALL
  USING (public.get_my_role() IN ('admin', 'superadmin'))
  WITH CHECK (public.get_my_role() IN ('admin', 'superadmin'));

DROP POLICY IF EXISTS "Anyone can read published quiz questions" ON public.quiz_questions;
CREATE POLICY "Anyone can read published quiz questions"
  ON public.quiz_questions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.quizzes q
      WHERE q.id = quiz_id AND q.is_published = true
    )
    OR public.get_my_role() IN ('admin', 'superadmin')
  );

DROP POLICY IF EXISTS "Admins manage quiz questions" ON public.quiz_questions;
CREATE POLICY "Admins manage quiz questions"
  ON public.quiz_questions FOR ALL
  USING (public.get_my_role() IN ('admin', 'superadmin'))
  WITH CHECK (public.get_my_role() IN ('admin', 'superadmin'));

DROP POLICY IF EXISTS "Admins manage quiz answer keys" ON public.quiz_answer_keys;
CREATE POLICY "Admins manage quiz answer keys"
  ON public.quiz_answer_keys FOR ALL
  USING (public.get_my_role() IN ('admin', 'superadmin'))
  WITH CHECK (public.get_my_role() IN ('admin', 'superadmin'));

DROP TRIGGER IF EXISTS set_quizzes_updated_at ON public.quizzes;
CREATE TRIGGER set_quizzes_updated_at
  BEFORE UPDATE ON public.quizzes
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS set_quiz_questions_updated_at ON public.quiz_questions;
CREATE TRIGGER set_quiz_questions_updated_at
  BEFORE UPDATE ON public.quiz_questions
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

GRANT SELECT, INSERT, UPDATE, DELETE ON public.quizzes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.quiz_questions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.quiz_answer_keys TO authenticated;
GRANT SELECT ON public.quizzes, public.quiz_questions TO anon;
