import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AppShell, RequireAuth } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { toast } from "sonner";
import { ArrowLeft, Trash2 } from "lucide-react";

export const Route = createFileRoute("/admin/$examId")({
  component: () => <RequireAuth requireRole="admin"><ManageQuestions /></RequireAuth>,
});

function ManageQuestions() {
  const { examId } = Route.useParams();
  const qc = useQueryClient();

  const { data: exam } = useQuery({
    queryKey: ["exam", examId],
    queryFn: async () => {
      const { data, error } = await supabase.from("exams").select("title").eq("id", examId).single();
      if (error) throw error;
      return data;
    },
  });

  const { data: questions, isLoading } = useQuery({
    queryKey: ["questions", examId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("questions")
        .select("*, question_answers(correct_option)")
        .eq("exam_id", examId)
        .order("created_at");
      if (error) throw error;
      return (data ?? []).map((q: any) => ({
        ...q,
        correct_option: q.question_answers?.[0]?.correct_option ?? q.question_answers?.correct_option ?? null,
      }));
    },
  });

  const [qText, setQText] = useState("");
  const [opts, setOpts] = useState(["", "", "", ""]);
  const [correct, setCorrect] = useState(0);
  const [marks, setMarks] = useState(1);

  const addQuestion = async () => {
    if (!qText || opts.some((o) => !o)) return toast.error("Fill question + all 4 options");
    const { data: inserted, error } = await supabase.from("questions").insert({
      exam_id: examId,
      question_text: qText,
      option_a: opts[0], option_b: opts[1], option_c: opts[2], option_d: opts[3],
      marks,
    }).select("id").single();
    if (error || !inserted) return toast.error(error?.message ?? "Failed");
    const { error: ansErr } = await supabase.from("question_answers").insert({
      question_id: inserted.id,
      correct_option: correct,
    });
    if (ansErr) return toast.error(ansErr.message);
    const newTotal = (questions ?? []).reduce((s: number, q: any) => s + q.marks, 0) + marks;
    await supabase.from("exams").update({ total_marks: newTotal }).eq("id", examId);
    toast.success("Question added");
    setQText(""); setOpts(["", "", "", ""]); setCorrect(0); setMarks(1);
    qc.invalidateQueries({ queryKey: ["questions", examId] });
    qc.invalidateQueries({ queryKey: ["admin-exams"] });
  };

  const removeQ = async (id: string, m: number) => {
    const { error } = await supabase.from("questions").delete().eq("id", id);
    if (error) return toast.error(error.message);
    const newTotal = (questions ?? []).reduce((s, q) => s + q.marks, 0) - m;
    await supabase.from("exams").update({ total_marks: Math.max(0, newTotal) }).eq("id", examId);
    qc.invalidateQueries({ queryKey: ["questions", examId] });
    qc.invalidateQueries({ queryKey: ["admin-exams"] });
  };

  return (
    <AppShell>
      <Link to="/admin" className="mb-4 inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="mr-1 h-4 w-4" /> Back
      </Link>
      <h1 className="text-2xl font-bold">{exam?.title} — questions</h1>

      <Card className="mt-6 p-5">
        <h2 className="font-semibold">Add question</h2>
        <div className="mt-4 space-y-3">
          <div className="space-y-1.5"><Label>Question</Label><Textarea value={qText} onChange={(e) => setQText(e.target.value)} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            {opts.map((o, i) => (
              <div key={i} className="space-y-1.5">
                <Label>Option {String.fromCharCode(65 + i)}</Label>
                <Input value={o} onChange={(e) => setOpts((arr) => arr.map((x, j) => j === i ? e.target.value : x))} />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-6">
            <div className="space-y-1.5">
              <Label>Correct answer</Label>
              <RadioGroup className="flex gap-3" value={correct.toString()} onValueChange={(v) => setCorrect(parseInt(v, 10))}>
                {["A","B","C","D"].map((l, i) => (
                  <div key={l} className="flex items-center gap-1.5">
                    <RadioGroupItem value={i.toString()} id={`c-${i}`} />
                    <Label htmlFor={`c-${i}`} className="font-normal">{l}</Label>
                  </div>
                ))}
              </RadioGroup>
            </div>
            <div className="space-y-1.5">
              <Label>Marks</Label>
              <Input type="number" min={1} className="w-24" value={marks} onChange={(e) => setMarks(parseInt(e.target.value || "1", 10))} />
            </div>
            <Button onClick={addQuestion}>Add</Button>
          </div>
        </div>
      </Card>

      <div className="mt-6 space-y-3">
        {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {questions?.map((q, i) => (
          <Card key={q.id} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1">
                <p className="font-medium">Q{i + 1}. {q.question_text}</p>
                <ul className="mt-2 space-y-1 text-sm">
                  {[q.option_a, q.option_b, q.option_c, q.option_d].map((o, idx) => (
                    <li key={idx} className={idx === q.correct_option ? "font-medium text-primary" : "text-muted-foreground"}>
                      {String.fromCharCode(65 + idx)}. {o} {idx === q.correct_option && "✓"}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-muted-foreground">{q.marks} mark{q.marks > 1 ? "s" : ""}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => removeQ(q.id, q.marks)}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
