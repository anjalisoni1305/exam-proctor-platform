import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppShell, RequireAuth } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/admin-results")({
  component: () => <RequireAuth requireRole="admin"><AllResults /></RequireAuth>,
});

function AllResults() {
  const { data, isLoading } = useQuery({
    queryKey: ["all-results"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_attempts")
        .select("id,score,total_marks,status,submitted_at,started_at,student_id,exams(title),profiles:student_id(full_name)")
        .order("started_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  return (
    <AppShell>
      <h1 className="text-2xl font-bold">All student attempts</h1>
      <Card className="mt-6 overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Student</TableHead>
              <TableHead>Exam</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Score</TableHead>
              <TableHead>When</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">Loading…</TableCell></TableRow>}
            {!isLoading && (data?.length ?? 0) === 0 && (
              <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">No attempts yet.</TableCell></TableRow>
            )}
            {data?.map((r) => (
              <TableRow key={r.id}>
                <TableCell>{(r as any).profiles?.full_name || r.student_id.slice(0, 8)}</TableCell>
                <TableCell>{(r as any).exams?.title}</TableCell>
                <TableCell className="capitalize">{r.status.replace("_", " ")}</TableCell>
                <TableCell>{r.score}/{r.total_marks}</TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {r.submitted_at ? new Date(r.submitted_at).toLocaleString() : new Date(r.started_at).toLocaleString()}
                </TableCell>
                <TableCell>
                  <Link to="/admin/attempt/$attemptId" params={{ attemptId: r.id }} className="text-sm text-primary hover:underline">
                    View
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </AppShell>
  );
}
