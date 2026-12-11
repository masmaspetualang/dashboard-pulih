-- Repair quiz submission validation on databases that already ran 202612040005.
CREATE OR REPLACE FUNCTION public.submit_quiz_attempt(
  p_quiz_id UUID,
  p_answers JSONB
)
RETURNS TABLE (
  attempt_id UUID,
  score_percent NUMERIC,
  score_category TEXT,
  correct_answers INTEGER,
  total_questions INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_patient_id UUID := auth.uid();
  v_total INTEGER;
  v_submitted_count INTEGER;
  v_answer_key_count INTEGER;
  v_correct INTEGER;
  v_score NUMERIC(5, 2);
  v_category TEXT;
  v_attempt_id UUID;
BEGIN
  IF v_patient_id IS NULL OR public.get_my_role() IS DISTINCT FROM 'patient' THEN
    RAISE EXCEPTION 'Only an authenticated patient can submit a quiz.' USING ERRCODE = '42501';
  END IF;
  IF p_answers IS NULL OR jsonb_typeof(p_answers) <> 'object' THEN
    RAISE EXCEPTION 'Answers must be a JSON object keyed by question ID.' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.quizzes q WHERE q.id = p_quiz_id AND q.is_published = true) THEN
    RAISE EXCEPTION 'Published quiz was not found.' USING ERRCODE = '22023';
  END IF;

  SELECT count(*)::INTEGER INTO v_total FROM public.quiz_questions q WHERE q.quiz_id = p_quiz_id;
  IF v_total = 0 THEN
    RAISE EXCEPTION 'This quiz has no questions.' USING ERRCODE = '22023';
  END IF;
  SELECT count(*)::INTEGER INTO v_submitted_count FROM jsonb_object_keys(p_answers);
  IF v_submitted_count <> v_total THEN
    RAISE EXCEPTION 'Submit one answer for every question.' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_each_text(p_answers) AS submitted(question_id, answer)
    WHERE submitted.answer NOT IN ('A', 'B', 'C', 'D')
       OR NOT EXISTS (
         SELECT 1 FROM public.quiz_questions q
         WHERE q.id::TEXT = submitted.question_id AND q.quiz_id = p_quiz_id
       )
  ) THEN
    RAISE EXCEPTION 'Answers contain an invalid question or option.' USING ERRCODE = '22023';
  END IF;

  SELECT count(*)::INTEGER INTO v_answer_key_count
  FROM public.quiz_questions q JOIN public.quiz_answer_keys k ON k.question_id = q.id
  WHERE q.quiz_id = p_quiz_id;
  IF v_answer_key_count <> v_total THEN
    RAISE EXCEPTION 'The quiz is missing one or more answer keys.' USING ERRCODE = '22023';
  END IF;

  SELECT count(*) FILTER (WHERE k.answer_key = p_answers ->> q.id::TEXT)::INTEGER INTO v_correct
  FROM public.quiz_questions q JOIN public.quiz_answer_keys k ON k.question_id = q.id
  WHERE q.quiz_id = p_quiz_id;

  v_score := round((v_correct::NUMERIC * 100) / v_total, 2);
  v_category := CASE
    WHEN v_score < 40 THEN 'Kurang baik'
    WHEN v_score > 70 AND v_score < 80 THEN 'Baik'
    WHEN v_score >= 80 THEN 'Sangat baik'
    ELSE 'Belum dikategorikan'
  END;

  INSERT INTO public.quiz_attempts (
    quiz_id, patient_id, answers, correct_answers, total_questions, score_percent, score_category
  ) VALUES (
    p_quiz_id, v_patient_id, p_answers, v_correct, v_total, v_score, v_category
  ) RETURNING id INTO v_attempt_id;

  RETURN QUERY SELECT v_attempt_id, v_score, v_category, v_correct, v_total;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_quiz_attempt(UUID, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_quiz_attempt(UUID, JSONB) TO authenticated;

NOTIFY pgrst, 'reload schema';
