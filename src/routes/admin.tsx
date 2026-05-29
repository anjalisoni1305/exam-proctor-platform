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
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Plus, Trash2, Pencil } from "lucide-react";

export const Route = createFileRoute("/admin")({
  component: () => <RequireAuth requireRole="admin"><AdminExams /></RequireAuth>,
});

function AdminExams() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["admin-exams"],
    queryFn: async () => {
      const { data, error } = await supabase.from("exams").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [duration, setDuration] = useState(30);
  const [randomize, setRandomize] = useState(true);

  const handleCreate = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase.from("exams").insert({
      title, description, duration_minutes: duration, randomize, created_by: user.id,
    });
    if (error) return toast.error(error.message);
    toast.success("Exam created");
    setOpen(false); setTitle(""); setDescription(""); setDuration(30); setRandomize(true);
    qc.invalidateQueries({ queryKey: ["admin-exams"] });
  };

  const togglePublish = async (id: string, published: boolean) => {
    const { error } = await supabase.from("exams").update({ published: !published }).eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["admin-exams"] });
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this exam and all questions/attempts?")) return;
    const { error } = await supabase.from("exams").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Deleted");
    qc.invalidateQueries({ queryKey: ["admin-exams"] });
  };

  return (
    <AppShell>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Exams</h1>
        <div className="flex items-center gap-2">
          <Link to="/admin/analytics"><Button variant="outline" size="sm">Analytics</Button></Link>
          <Link to="/admin/live"><Button variant="outline" size="sm">Live Monitor</Button></Link>
          <Link to="/admin-results"><Button variant="outline" size="sm">Results</Button></Link>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button><Plus className="mr-2 h-4 w-4" />New exam</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Create exam</DialogTitle></DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2"><Label>Title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} /></div>
                <div className="space-y-2"><Label>Description</Label><Textarea value={description} onChange={(e) => setDescription(e.target.value)} /></div>
                <div className="space-y-2"><Label>Duration (minutes)</Label><Input type="number" min={1} value={duration} onChange={(e) => setDuration(parseInt(e.target.value || "0", 10))} /></div>
                <div className="flex items-center justify-between"><Label>Randomize questions</Label><Switch checked={randomize} onCheckedChange={setRandomize} /></div>
              </div>
              <DialogFooter><Button onClick={handleCreate} disabled={!title}>Create</Button></DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="mt-6 grid gap-3">
        {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {data?.map((e) => (
          <Card key={e.id} className="flex items-center justify-between p-5">
            <div>
              <h3 className="font-semibold">{e.title}</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {e.duration_minutes} min · {e.total_marks} marks · {e.published ? "Published" : "Draft"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 pr-2 text-xs">
                <span>Published</span>
                <Switch checked={e.published} onCheckedChange={() => togglePublish(e.id, e.published)} />
              </div>
              <Link to="/admin/$examId" params={{ examId: e.id }}>
                <Button variant="outline" size="sm"><Pencil className="mr-1 h-3 w-3" />Questions</Button>
              </Link>
              <Button variant="ghost" size="sm" onClick={() => remove(e.id)}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
