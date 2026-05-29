import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell, RequireAuth } from "@/components/AppShell";
import { useAuth } from "@/lib/auth";
import { Card } from "@/components/ui/card";
import { BookOpen, BarChart3, FileText, Users } from "lucide-react";

export const Route = createFileRoute("/dashboard")({
  component: () => <RequireAuth><Dashboard /></RequireAuth>,
});

function Dashboard() {
  const { role, user } = useAuth();
  const isAdmin = role === "admin";
  return (
    <AppShell>
      <h1 className="text-2xl font-bold">Welcome{user?.email ? `, ${user.email}` : ""}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {isAdmin ? "Manage exams, questions, and view all student results." : "Take available exams and review your past results."}
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {isAdmin ? (
          <>
            <DashCard to="/admin" icon={FileText} title="Manage exams" text="Create, edit, publish exams and question banks." />
            <DashCard to="/admin-results" icon={Users} title="Student results" text="View every attempt across all students." />
          </>
        ) : (
          <>
            <DashCard to="/exams" icon={BookOpen} title="Available exams" text="Browse and start published exams." />
            <DashCard to="/results" icon={BarChart3} title="My results" text="See your past exam scores." />
          </>
        )}
      </div>
    </AppShell>
  );
}

function DashCard({ to, icon: Icon, title, text }: { to: string; icon: typeof BookOpen; title: string; text: string }) {
  return (
    <Link to={to}>
      <Card className="p-6 transition hover:border-primary">
        <Icon className="h-6 w-6 text-primary" />
        <h3 className="mt-3 font-semibold">{title}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{text}</p>
      </Card>
    </Link>
  );
}
