import { Link, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { ShieldCheck, LogOut } from "lucide-react";
import type { ReactNode } from "react";

export function AppShell({ children, nav }: { children: ReactNode; nav?: ReactNode }) {
  const { signOut, user, role } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3">
          <Link to="/" className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <span className="font-semibold">ProctorX</span>
            {role && <span className="ml-2 rounded bg-secondary px-2 py-0.5 text-xs capitalize">{role}</span>}
          </Link>
          <nav className="flex items-center gap-4 text-sm">{nav}</nav>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-muted-foreground sm:inline">{user?.email}</span>
            <Button variant="ghost" size="sm" onClick={async () => { await signOut(); navigate({ to: "/" }); }}>
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}

export function RequireAuth({ children, requireRole }: { children: ReactNode; requireRole?: "admin" | "student" }) {
  const { user, role, loading } = useAuth();
  const navigate = useNavigate();
  if (loading) {
    return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Loading…</div>;
  }
  if (!user) {
    navigate({ to: "/auth" });
    return null;
  }
  if (requireRole && role && role !== requireRole) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center">
        <h2 className="text-xl font-semibold">Access denied</h2>
        <p className="text-sm text-muted-foreground">This page requires the {requireRole} role.</p>
        <Button onClick={() => navigate({ to: "/dashboard" })}>Back to dashboard</Button>
      </div>
    );
  }
  return <>{children}</>;
}
