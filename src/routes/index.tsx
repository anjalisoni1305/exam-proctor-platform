import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { ShieldCheck, Camera, Timer, BarChart3 } from "lucide-react";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/")({
  component: Landing,
});

function Landing() {
  const { user, role } = useAuth();
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-primary" />
            <span className="text-lg font-semibold">ProctorX</span>
          </div>
          <div className="flex gap-2">
            {user ? (
              <Link to="/dashboard"><Button>Go to dashboard</Button></Link>
            ) : (
              <>
                <Link to="/auth"><Button variant="ghost">Sign in</Button></Link>
                <Link to="/auth"><Button>Get started</Button></Link>
              </>
            )}
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-6 py-20 text-center">
        <h1 className="text-5xl font-bold tracking-tight">AI-powered online proctored exams</h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
          A clean, secure platform to create MCQ exams, run them with timers, and auto-evaluate results — all in one place.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link to={user ? "/dashboard" : "/auth"}>
            <Button size="lg">{user ? (role === "admin" ? "Admin dashboard" : "Take an exam") : "Get started"}</Button>
          </Link>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-6 px-6 pb-20 md:grid-cols-3">
        {[
          { icon: Timer, title: "Timer + auto-submit", text: "Exams auto-submit when the timer ends — no chance of overrun." },
          { icon: Camera, title: "Proctoring ready", text: "Foundations in place to add webcam monitoring and activity logs." },
          { icon: BarChart3, title: "Instant results", text: "MCQs are auto-graded the moment students submit." },
        ].map(({ icon: Icon, title, text }) => (
          <div key={title} className="rounded-xl border bg-card p-6">
            <Icon className="h-6 w-6 text-primary" />
            <h3 className="mt-4 font-semibold">{title}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{text}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
