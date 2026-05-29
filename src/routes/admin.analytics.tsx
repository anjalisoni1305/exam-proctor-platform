import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppShell, RequireAuth } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, LineChart, Line, CartesianGrid,
} from "recharts";

export const Route = createFileRoute("/admin/analytics")({
  component: () => <RequireAuth requireRole="admin"><Analytics /></RequireAuth>,
});

const COLORS = ["hsl(var(--primary))", "hsl(var(--destructive))", "#f59e0b", "#10b981", "#6366f1"];

function Analytics() {
  const { data: attempts } = useQuery({
    queryKey: ["analytics-attempts"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_attempts")
        .select("id, score, total_marks, status, submitted_at, started_at, exam_id, exams(title)")
        .order("started_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: events } = useQuery({
    queryKey: ["analytics-events"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("proctoring_events")
        .select("event_type, created_at");
      if (error) throw error;
      return data ?? [];
    },
  });

  const submitted = (attempts ?? []).filter((a) => a.status === "submitted");
  const totalAttempts = attempts?.length ?? 0;
  const avgScorePct = submitted.length
    ? Math.round(
        (submitted.reduce((s, a) => s + (a.total_marks ? a.score / a.total_marks : 0), 0) /
          submitted.length) * 100
      )
    : 0;
  const passRate = submitted.length
    ? Math.round((submitted.filter((a) => a.total_marks && a.score / a.total_marks >= 0.5).length / submitted.length) * 100)
    : 0;
  const totalFlags = events?.length ?? 0;

  // Per-exam average score
  const perExam: Record<string, { title: string; total: number; count: number }> = {};
  submitted.forEach((a) => {
    const title = (a.exams as { title: string } | null)?.title ?? "Untitled";
    const pct = a.total_marks ? (a.score / a.total_marks) * 100 : 0;
    if (!perExam[a.exam_id]) perExam[a.exam_id] = { title, total: 0, count: 0 };
    perExam[a.exam_id].total += pct;
    perExam[a.exam_id].count += 1;
  });
  const examChart = Object.values(perExam).map((e) => ({
    name: e.title.length > 20 ? e.title.slice(0, 20) + "…" : e.title,
    avg: Math.round(e.total / e.count),
  }));

  // Score distribution
  const buckets = [
    { name: "0-20%", v: 0 }, { name: "20-40%", v: 0 }, { name: "40-60%", v: 0 },
    { name: "60-80%", v: 0 }, { name: "80-100%", v: 0 },
  ];
  submitted.forEach((a) => {
    const pct = a.total_marks ? (a.score / a.total_marks) * 100 : 0;
    const idx = Math.min(4, Math.floor(pct / 20));
    buckets[idx].v += 1;
  });

  // Event type breakdown
  const eventCounts: Record<string, number> = {};
  (events ?? []).forEach((e) => {
    eventCounts[e.event_type] = (eventCounts[e.event_type] ?? 0) + 1;
  });
  const eventPie = Object.entries(eventCounts).map(([name, value]) => ({ name, value }));

  // Attempts over time (last 14 days)
  const days: Record<string, number> = {};
  for (let i = 13; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    days[d.toISOString().slice(0, 10)] = 0;
  }
  (attempts ?? []).forEach((a) => {
    const k = a.started_at?.slice(0, 10);
    if (k && k in days) days[k] += 1;
  });
  const timeline = Object.entries(days).map(([date, count]) => ({
    date: date.slice(5),
    count,
  }));

  return (
    <AppShell>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Analytics</h1>
        <div className="flex gap-2">
          <Link to="/admin"><Button variant="outline" size="sm">Exams</Button></Link>
          <Link to="/admin-results"><Button variant="outline" size="sm">Results</Button></Link>
          <Link to="/admin/live"><Button variant="outline" size="sm">Live Monitor</Button></Link>
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total attempts" value={totalAttempts} />
        <Stat label="Submitted" value={submitted.length} />
        <Stat label="Avg score" value={`${avgScorePct}%`} />
        <Stat label="Pass rate (≥50%)" value={`${passRate}%`} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="mb-3 font-semibold">Average score per exam</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={examChart}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                <XAxis dataKey="name" fontSize={11} />
                <YAxis domain={[0, 100]} fontSize={11} />
                <Tooltip />
                <Bar dataKey="avg" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="mb-3 font-semibold">Score distribution</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={buckets}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                <XAxis dataKey="name" fontSize={11} />
                <YAxis fontSize={11} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="v" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="mb-3 font-semibold">Proctoring events ({totalFlags})</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={eventPie} dataKey="value" nameKey="name" outerRadius={80} label>
                  {eventPie.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="mb-3 font-semibold">Attempts (last 14 days)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={timeline}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                <XAxis dataKey="date" fontSize={11} />
                <YAxis fontSize={11} allowDecimals={false} />
                <Tooltip />
                <Line type="monotone" dataKey="count" stroke="hsl(var(--primary))" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <Card className="p-5">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-2 text-3xl font-bold">{value}</p>
    </Card>
  );
}
