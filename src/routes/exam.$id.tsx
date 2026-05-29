import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppShell, RequireAuth } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Timer } from "lucide-react";
import { ProctorMonitor } from "@/components/ProctorMonitor";

export const Route = createFileRoute("/exam/$id")({
  component: () => <RequireAuth requireRole="student"><TakeExam /></RequireAuth>,
});

interface Question {
  id: string;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  marks: number;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function TakeExam() {
  const { id } = Route.useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [exam, setExam] = useState<{ title: string; duration_minutes: number; randomize: boolean } | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [timeLeft, setTimeLeft] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const submittedRef = useRef(false);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: examData, error: examErr } = await supabase
        .from("exams").select("title,duration_minutes,randomize,published").eq("id", id).single();
      if (examErr || !examData?.published) {
        toast.error("Exam not available");
        navigate({ to: "/exams" });
        return;
      }

      const { data: qData, error: qErr } = await supabase
        .from("questions")
        .select("id,question_text,option_a,option_b,option_c,option_d,marks")
        .eq("exam_id", id);
      if (qErr) { toast.error(qErr.message); return; }

      let qs = (qData ?? []) as Question[];
      if (examData.randomize) qs = shuffle(qs);

      const { data: attempt, error: aErr } = await supabase
        .from("exam_attempts")
        .insert({
          exam_id: id,
          student_id: user.id,
          total_marks: qs.reduce((s, q) => s + q.marks, 0),
        })
        .select("id,started_at")
        .single();
      if (aErr || !attempt) { toast.error(aErr?.message ?? "Could not start exam"); return; }

      setExam(examData);
      setQuestions(qs);
      setAttemptId(attempt.id);
      setTimeLeft(examData.duration_minutes * 60);
      setLoading(false);
    })();
  }, [id, navigate]);

  // Timer
  useEffect(() => {
    if (loading) return;
    const t = setInterval(() => setTimeLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [loading]);

  // Tab-switch + face detection handled by <ProctorMonitor />

  // Auto-submit
  useEffect(() => {
    if (!loading && timeLeft === 0 && !submittedRef.current) {
      handleSubmit(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, loading]);

  const mm = String(Math.floor(timeLeft / 60)).padStart(2, "0");
  const ss = String(timeLeft % 60).padStart(2, "0");

  const totalMarks = useMemo(() => questions.reduce((s, q) => s + q.marks, 0), [questions]);

  const handleSubmit = async (auto = false) => {
    if (!attemptId || submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);

    // Build answers map { [question_id]: selected_option } and let the server grade it
    const answersMap: Record<string, number> = {};
    for (const q of questions) {
      if (answers[q.id] !== undefined) answersMap[q.id] = answers[q.id];
    }

    const { data, error } = await supabase.rpc("submit_attempt", {
      _attempt_id: attemptId,
      _answers: answersMap,
    });
    if (error) {
      toast.error(error.message);
      setSubmitting(false);
      submittedRef.current = false;
      return;
    }

    const row = Array.isArray(data) ? data[0] : data;
    const score = row?.score ?? 0;
    const total = row?.total_marks ?? totalMarks;

    toast.success(auto ? `Time up! Auto-submitted. Score: ${score}/${total}` : `Submitted. Score: ${score}/${total}`);
    navigate({ to: "/results" });
  };

  if (loading) {
    return <AppShell><p className="text-muted-foreground">Preparing your exam…</p></AppShell>;
  }

  return (
    <AppShell>
      <div className="sticky top-0 z-10 -mx-6 mb-6 flex items-center justify-between border-b bg-background/95 px-6 py-3 backdrop-blur">
        <h1 className="text-lg font-semibold">{exam?.title}</h1>
        <div className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 font-mono text-sm ${timeLeft < 60 ? "bg-destructive text-destructive-foreground" : "bg-secondary"}`}>
          <Timer className="h-4 w-4" /> {mm}:{ss}
        </div>
      </div>

      <div className="space-y-4">
        {questions.map((q, i) => (
          <Card key={q.id} className="p-5">
            <div className="flex items-start justify-between gap-4">
              <h3 className="font-medium">Q{i + 1}. {q.question_text}</h3>
              <span className="shrink-0 text-xs text-muted-foreground">{q.marks} mark{q.marks > 1 ? "s" : ""}</span>
            </div>
            <RadioGroup
              className="mt-4 space-y-2"
              value={answers[q.id]?.toString() ?? ""}
              onValueChange={(v) => setAnswers((a) => ({ ...a, [q.id]: parseInt(v, 10) }))}
            >
              {[q.option_a, q.option_b, q.option_c, q.option_d].map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2 rounded-md border p-2.5 hover:bg-accent">
                  <RadioGroupItem value={idx.toString()} id={`${q.id}-${idx}`} />
                  <Label htmlFor={`${q.id}-${idx}`} className="flex-1 cursor-pointer font-normal">{opt}</Label>
                </div>
              ))}
            </RadioGroup>
          </Card>
        ))}
      </div>

      <div className="mt-8 flex justify-end">
        <Button size="lg" onClick={() => handleSubmit(false)} disabled={submitting}>
          {submitting ? "Submitting…" : "Submit exam"}
        </Button>
      </div>

      {attemptId && <ProctorMonitor attemptId={attemptId} />}
    </AppShell>
  );
}
