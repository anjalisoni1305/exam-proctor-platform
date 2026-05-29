import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppShell, RequireAuth } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Timer } from "lucide-react";

export const Route = createFileRoute("/exams")({
  component: () => <RequireAuth requireRole="student"><ExamsList /></RequireAuth>,
});

function ExamsList() {
  const { data, isLoading } = useQuery({
    queryKey: ["published-exams"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exams")
        .select("id,title,description,duration_minutes,total_marks")
        .eq("published", true)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  return (
    <AppShell>
      <h1 className="text-2xl font-bold">Available exams</h1>
      <div className="mt-6 grid gap-4">
        {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {!isLoading && (data?.length ?? 0) === 0 && (
          <p className="text-sm text-muted-foreground">No published exams yet. Check back later.</p>
        )}
        {data?.map((e) => (
          <Card key={e.id} className="flex items-center justify-between p-5">
            <div>
              <h3 className="font-semibold">{e.title}</h3>
              {e.description && <p className="mt-1 text-sm text-muted-foreground">{e.description}</p>}
              <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1"><Timer className="h-3 w-3" /> {e.duration_minutes} min</span>
                <span>{e.total_marks} marks</span>
              </div>
            </div>
            <Link to="/exam/$id" params={{ id: e.id }}>
              <Button>Start</Button>
            </Link>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
