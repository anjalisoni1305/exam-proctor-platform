
-- Storage bucket for snapshots
INSERT INTO storage.buckets (id, name, public) VALUES ('proctor-snapshots', 'proctor-snapshots', true)
ON CONFLICT (id) DO NOTHING;

-- Students can upload snapshots into a folder named after their attempt_id (only if it's their attempt)
CREATE POLICY "Students upload own attempt snapshots"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'proctor-snapshots'
  AND EXISTS (
    SELECT 1 FROM public.exam_attempts a
    WHERE a.id::text = (storage.foldername(name))[1]
      AND a.student_id = auth.uid()
  )
);

CREATE POLICY "Public read proctor snapshots"
ON storage.objects FOR SELECT
USING (bucket_id = 'proctor-snapshots');

-- Realtime
ALTER TABLE public.proctoring_events REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.proctoring_events;
ALTER TABLE public.exam_attempts REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.exam_attempts;
