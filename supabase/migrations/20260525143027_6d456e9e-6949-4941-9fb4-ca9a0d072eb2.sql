
CREATE TABLE public.proctoring_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES public.exam_attempts(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.proctoring_events ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_proctoring_events_attempt ON public.proctoring_events(attempt_id);

CREATE POLICY "Insert events for own attempts" ON public.proctoring_events FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.exam_attempts a WHERE a.id = attempt_id AND a.student_id = auth.uid()));

CREATE POLICY "View events for own attempts or admin" ON public.proctoring_events FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.exam_attempts a WHERE a.id = attempt_id AND (a.student_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))));
