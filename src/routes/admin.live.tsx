import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell, RequireAuth } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, Eye, Activity } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/live")({
  component: () => <RequireAuth requireRole="admin"><LiveMonitor /></RequireAuth>,
});

type AttemptRow = {
  id: string;
  student_id: string;
  exam_id: string;
  started_at: string;
  status: string;
  exams: { title: string } | null;
  profiles: { full_name: string | null } | null;
};

type EventRow = {
  id: string;
  attempt_id: string;
  event_type: string;
  details: string | null;
  created_at: string;
};

const ALERT_TYPES = new Set(["tab_switch", "no_face", "multiple_faces", "camera_blocked"]);

function LiveMonitor() {
  const qc = useQueryClient();

  const { data: attempts = [], isLoading } = useQuery({
    queryKey: ["live-attempts"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_attempts")
        .select("id, student_id, exam_id, started_at, status, exams(title), profiles:student_id(full_name)")
        .eq("status", "in_progress")
        .order("started_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as AttemptRow[];
    },
    refetchInterval: 10000,
  });

  const [snapshots, setSnapshots] = useState<Record<string, string>>({});
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [alerts, setAlerts] = useState<EventRow[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [seenEventIds] = useState<Set<string>>(() => new Set());
  const [lastSince, setLastSince] = useState<string>(() => new Date(Date.now() - 60_000).toISOString());

  // Poll proctoring events for active attempts (realtime is disabled for privacy)
  useEffect(() => {
    if (!attempts.length) return;
    const ids = attempts.map((a) => a.id);
    let cancelled = false;

    const poll = async () => {
      const { data } = await supabase
        .from("proctoring_events")
        .select("id, attempt_id, event_type, details, created_at")
        .in("attempt_id", ids)
        .gt("created_at", lastSince)
        .order("created_at", { ascending: false })
        .limit(200);
      if (cancelled || !data) return;

      const newAlerts: EventRow[] = [];
      const snapUpdates: Record<string, string> = {};
      const countUpdates: Record<string, number> = {};
      let maxTs = lastSince;

      for (const ev of data as EventRow[]) {
        if (ev.created_at > maxTs) maxTs = ev.created_at;
        if (seenEventIds.has(ev.id)) continue;
        seenEventIds.add(ev.id);

        if (ev.event_type === "snapshot" && ev.details) {
          if (!snapUpdates[ev.attempt_id]) snapUpdates[ev.attempt_id] = ev.details;
        } else if (ALERT_TYPES.has(ev.event_type)) {
          newAlerts.push(ev);
          countUpdates[ev.attempt_id] = (countUpdates[ev.attempt_id] ?? 0) + 1;
          toast.warning(`${ev.event_type.replace("_", " ")} — attempt ${ev.attempt_id.slice(0, 8)}`);
        }
      }
      if (Object.keys(snapUpdates).length) setSnapshots((s) => ({ ...s, ...snapUpdates }));
      if (newAlerts.length) setAlerts((a) => [...newAlerts, ...a].slice(0, 50));
      if (Object.keys(countUpdates).length) {
        setCounts((c) => {
          const next = { ...c };
          for (const k of Object.keys(countUpdates)) next[k] = (next[k] ?? 0) + countUpdates[k];
          return next;
        });
      }
      if (maxTs !== lastSince) setLastSince(maxTs);
      qc.invalidateQueries({ queryKey: ["live-attempts"] });
    };

    // Initial: hydrate latest snapshot per attempt
    (async () => {
      const { data } = await supabase
        .from("proctoring_events")
        .select("attempt_id, details, created_at, event_type")
        .in("attempt_id", ids)
        .eq("event_type", "snapshot")
        .order("created_at", { ascending: false });
      if (cancelled || !data) return;
      const latest: Record<string, string> = {};
      data.forEach((e: any) => {
        if (!latest[e.attempt_id] && e.details) latest[e.attempt_id] = e.details;
      });
      setSnapshots((s) => ({ ...latest, ...s }));
    })();

    poll();
    const t = setInterval(poll, 5000);
    return () => { cancelled = true; clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempts]);

  // Generate signed URLs for snapshot paths (bucket is private)
  useEffect(() => {
    const paths = Object.values(snapshots).filter((p) => !signedUrls[p]);
    if (!paths.length) return;
    (async () => {
      const { data } = await supabase.storage
        .from("proctor-snapshots")
        .createSignedUrls(paths, 60 * 10); // 10 minutes
      if (!data) return;
      setSignedUrls((u) => {
        const next = { ...u };
        for (const item of data) {
          if (item.path && item.signedUrl) next[item.path] = item.signedUrl;
        }
        return next;
      });
    })();
  }, [snapshots, signedUrls]);

  const sortedAttempts = useMemo(
    () => [...attempts].sort((a, b) => (counts[b.id] ?? 0) - (counts[a.id] ?? 0)),
    [attempts, counts],
  );

  return (
    <AppShell>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Activity className="h-6 w-6 text-primary" /> Live Monitor
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Webcam snapshots and proctoring alerts for in-progress exams.
          </p>
        </div>
        <Badge variant="outline" className="gap-1"><span className="h-2 w-2 animate-pulse rounded-full bg-green-500" /> Live</Badge>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div>
          <h2 className="mb-3 text-sm font-semibold text-muted-foreground">Active attempts ({attempts.length})</h2>
          {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {!isLoading && !attempts.length && (
            <Card className="p-8 text-center text-sm text-muted-foreground">No active attempts right now.</Card>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            {sortedAttempts.map((a) => {
              const snap = snapshots[a.id];
              const url = snap ? signedUrls[snap] : null;
              const flagged = counts[a.id] ?? 0;
              return (
                <Card key={a.id} className="overflow-hidden">
                  <div className="relative aspect-[4/3] bg-black">
                    {url ? (
                      <img src={url} alt="snapshot" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-white/60">Waiting for snapshot…</div>
                    )}
                    {flagged > 0 && (
                      <Badge variant="destructive" className="absolute right-2 top-2 gap-1">
                        <AlertTriangle className="h-3 w-3" /> {flagged}
                      </Badge>
                    )}
                  </div>
                  <div className="space-y-1 p-3">
                    <div className="flex items-center justify-between">
                      <p className="truncate text-sm font-semibold">{a.profiles?.full_name || a.student_id.slice(0, 8)}</p>
                      <Link to="/admin/attempt/$attemptId" params={{ attemptId: a.id }}>
                        <button className="text-xs text-primary hover:underline"><Eye className="inline h-3 w-3" /> Details</button>
                      </Link>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">{a.exams?.title}</p>
                    <p className="text-xs text-muted-foreground">Started {new Date(a.started_at).toLocaleTimeString()}</p>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>

        <div>
          <h2 className="mb-3 text-sm font-semibold text-muted-foreground">Recent alerts</h2>
          <Card className="max-h-[70vh] divide-y overflow-y-auto">
            {alerts.length === 0 && (
              <div className="p-4 text-xs text-muted-foreground">No alerts yet — they will appear here as events come in.</div>
            )}
            {alerts.map((e) => (
              <div key={e.id} className="flex items-start gap-2 p-3 text-xs">
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-destructive" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium capitalize">{e.event_type.replace("_", " ")}</p>
                  {e.details && <p className="truncate text-muted-foreground">{e.details}</p>}
                  <p className="text-muted-foreground">
                    {new Date(e.created_at).toLocaleTimeString()} · attempt {e.attempt_id.slice(0, 8)}
                  </p>
                </div>
              </div>
            ))}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
