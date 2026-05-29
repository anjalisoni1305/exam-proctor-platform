-- 1) Hide correct answers from students
CREATE TABLE public.question_answers (
  question_id uuid PRIMARY KEY REFERENCES public.questions(id) ON DELETE CASCADE,
  correct_option smallint NOT NULL
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.question_answers TO authenticated;
GRANT ALL ON public.question_answers TO service_role;
ALTER TABLE public.question_answers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage question answers"
  ON public.question_answers FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

INSERT INTO public.question_answers (question_id, correct_option)
  SELECT id, correct_option FROM public.questions
  ON CONFLICT (question_id) DO NOTHING;

ALTER TABLE public.questions DROP COLUMN correct_option;

-- 2) Server-side scoring RPC
CREATE OR REPLACE FUNCTION public.submit_attempt(_attempt_id uuid, _answers jsonb)
RETURNS TABLE(score int, total_marks int)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _student uuid;
  _exam uuid;
  _status text;
  _score int := 0;
  _total int := 0;
BEGIN
  SELECT student_id, exam_id, status INTO _student, _exam, _status
  FROM public.exam_attempts WHERE id = _attempt_id;
  IF _student IS NULL THEN RAISE EXCEPTION 'Attempt not found'; END IF;
  IF _student <> auth.uid() THEN RAISE EXCEPTION 'Not your attempt'; END IF;
  IF _status <> 'in_progress' THEN RAISE EXCEPTION 'Already submitted'; END IF;

  INSERT INTO public.attempt_answers (attempt_id, question_id, selected_option, is_correct)
  SELECT _attempt_id,
         q.id,
         NULLIF((_answers ->> q.id::text), '')::smallint,
         COALESCE(NULLIF((_answers ->> q.id::text), '')::smallint = qa.correct_option, false)
  FROM public.questions q
  LEFT JOIN public.question_answers qa ON qa.question_id = q.id
  WHERE q.exam_id = _exam;

  SELECT COALESCE(SUM(CASE WHEN aa.is_correct THEN q.marks ELSE 0 END), 0),
         COALESCE(SUM(q.marks), 0)
  INTO _score, _total
  FROM public.attempt_answers aa
  JOIN public.questions q ON q.id = aa.question_id
  WHERE aa.attempt_id = _attempt_id;

  UPDATE public.exam_attempts
  SET submitted_at = now(), status = 'submitted', score = _score, total_marks = _total
  WHERE id = _attempt_id;

  RETURN QUERY SELECT _score, _total;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.submit_attempt(uuid, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_attempt(uuid, jsonb) TO authenticated;

-- 3) Privatize proctor-snapshots
UPDATE storage.buckets SET public = false WHERE id = 'proctor-snapshots';

DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT policyname FROM pg_policies
    WHERE schemaname='storage' AND tablename='objects'
      AND (COALESCE(qual,'') LIKE '%proctor-snapshots%'
        OR COALESCE(with_check,'') LIKE '%proctor-snapshots%')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', p.policyname);
  END LOOP;
END$$;

CREATE POLICY "Students upload own proctor snapshots"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'proctor-snapshots'
  AND EXISTS (
    SELECT 1 FROM public.exam_attempts a
    WHERE a.id::text = (storage.foldername(name))[1]
      AND a.student_id = auth.uid()
  )
);

CREATE POLICY "Admins read proctor snapshots"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'proctor-snapshots' AND has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins delete proctor snapshots"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'proctor-snapshots' AND has_role(auth.uid(), 'admin'::app_role));

-- 4) Remove tables from realtime publication so subscribers cannot tap into other students' data
ALTER PUBLICATION supabase_realtime DROP TABLE public.proctoring_events;
ALTER PUBLICATION supabase_realtime DROP TABLE public.exam_attempts;
