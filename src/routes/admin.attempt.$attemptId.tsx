import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppShell, RequireAuth } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ArrowLeft, AlertTriangle, Eye, EyeOff, Users, MonitorSmartphone } from "lucide-react";

export const Route = createFileRoute("/admin/attempt/$attemptId")({
  component: () => <RequireAuth requireRole="admin"><AttemptDetail /></RequireAuth>,
});

const EVENT_META: Record<string, { label: string; icon: typeof AlertTriangle; tone: string }> = {
  tab_switch: { label: "Tab switching", icon: MonitorSmartphone, tone: "text-amber-600" },
  no_face: { label: "No face detected", icon: EyeOff, tone: "text-amber-600" },
  multiple_faces: { label: "Multiple faces", icon: Users, tone: "text-destructive" },
  camera_blocked: { label: "Camera blocked", icon: EyeOff, tone: "text-destructive" },
};

function AttemptDetail() {
  const { attemptId } = Route.useParams();

  const { data: attempt } = useQuery({
    queryKey: ["attempt", attemptId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_attempts")
        .select("*,exams(title),profiles:student_id(full_name)")
        .eq("id", attemptId)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const { data: events, isLoading } = useQuery({
    queryKey: ["proctoring", attemptId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("proctoring_events")
        .select("*")
        .eq("attempt_id", attemptId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const counts = (events ?? []).reduce<Record<string, number>>((acc, e) => {
    acc[e.event_type] = (acc[e.event_type] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <AppShell>
      <Link to="/admin-results" className="mb-4 inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="mr-1 h-4 w-4" /> Back to results
      </Link>

      {attempt && (
        <Card className="p-6">
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-xl font-semibold">{(attempt as any).exams?.title}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Student: {(attempt as any).profiles?.full_name || attempt.student_id.slice(0, 8)}
              </p>
              <p className="text-xs text-muted-foreground">Status: <span className="capitalize">{attempt.status.replace("_", " ")}</span></p>
            </div>
            <div className="text-right">
              <div className="text-3xl font-bold">{attempt.score}/{attempt.total_marks}</div>
              <p className="text-xs text-muted-foreground">
                {attempt.total_marks > 0 ? Math.round((attempt.score / attempt.total_marks) * 100) : 0}%
              </p>
            </div>
          </div>
        </Card>
      )}

      <h2 className="mt-8 text-lg font-semibold">Proctoring summary</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-4">
        {Object.entries(EVENT_META).map(([key, m]) => {
          const Icon = m.icon;
          return (
            <Card key={key} className="p-4">
              <div className="flex items-center gap-2">
                <Icon className={`h-4 w-4 ${m.tone}`} />
                <span className="text-xs text-muted-foreground">{m.label}</span>
              </div>
              <div className="mt-2 text-2xl font-bold">{counts[key] ?? 0}</div>
            </Card>
          );
        })}
      </div>

      <h2 className="mt-8 text-lg font-semibold">Event log</h2>
      <Card className="mt-3 overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground">Loading…</TableCell></TableRow>}
            {!isLoading && (events?.length ?? 0) === 0 && (
              <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground">No suspicious activity recorded.</TableCell></TableRow>
            )}
            {events?.map((e) => {
              const meta = EVENT_META[e.event_type];
              const Icon = meta?.icon ?? Eye;
              return (
                <TableRow key={e.id}>
                  <TableCell className="text-xs text-muted-foreground">{new Date(e.created_at).toLocaleString()}</TableCell>
                  <TableCell>
                    <span className={`inline-flex items-center gap-1 ${meta?.tone ?? ""}`}>
                      <Icon className="h-3 w-3" /> {meta?.label ?? e.event_type}
                    </span>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{e.details ?? "—"}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>
    </AppShell>
  );
}
