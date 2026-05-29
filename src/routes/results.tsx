import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppShell, RequireAuth } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";

export const Route = createFileRoute("/results")({
  component: () => <RequireAuth requireRole="student"><MyResults /></RequireAuth>,
});

function MyResults() {
  const { data, isLoading } = useQuery({
    queryKey: ["my-results"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return [];
      const { data, error } = await supabase
        .from("exam_attempts")
        .select("id,score,total_marks,status,submitted_at,started_at,exams(title)")
        .eq("student_id", user.id)
        .order("started_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  return (
    <AppShell>
      <h1 className="text-2xl font-bold">My results</h1>
      <div className="mt-6 space-y-3">
        {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {!isLoading && (data?.length ?? 0) === 0 && (
          <p className="text-sm text-muted-foreground">No attempts yet.</p>
        )}
        {data?.map((r) => {
          const pct = r.total_marks > 0 ? Math.round((r.score / r.total_marks) * 100) : 0;
          return (
            <Card key={r.id} className="flex items-center justify-between p-5">
              <div>
                <h3 className="font-semibold">{(r as any).exams?.title ?? "Exam"}</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  {r.status === "submitted" && r.submitted_at
                    ? new Date(r.submitted_at).toLocaleString()
                    : `In progress · started ${new Date(r.started_at).toLocaleString()}`}
                </p>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold">{r.score}/{r.total_marks}</div>
                <div className="text-xs text-muted-foreground">{pct}%</div>
              </div>
            </Card>
          );
        })}
      </div>
    </AppShell>
  );
}
