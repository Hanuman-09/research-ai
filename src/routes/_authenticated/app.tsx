import { createFileRoute, Link, Outlet, useNavigate, useLocation } from "@tanstack/react-router";
import { BookOpen, LayoutGrid, MessageSquare, LogOut, AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/auth-hook";

export const Route = createFileRoute("/_authenticated/app")({
  component: AppShell,
});

function AppShell() {
  const navigate = useNavigate();
  const loc = useLocation();
  const qc = useQueryClient();
  const { session } = useSession();

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const nav = [
    { to: "/app", label: "Library", icon: LayoutGrid },
    { to: "/app/chat", label: "Chat", icon: MessageSquare },
  ] as const;

  return (
    <div className="min-h-screen flex">
      <aside className="w-60 shrink-0 border-r border-sidebar-border bg-sidebar text-sidebar-foreground flex flex-col">
        <div className="px-5 py-5 flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <BookOpen className="h-4 w-4" />
          </span>
          <span className="serif text-lg font-semibold">ResearchAI</span>
        </div>
        <nav className="px-3 flex-1 space-y-1">
          {nav.map((n) => {
            const active =
              n.to === "/app" ? loc.pathname === "/app" : loc.pathname.startsWith(n.to);
            return (
              <Link
                key={n.to}
                to={n.to}
                className={
                  "flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors " +
                  (active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                    : "hover:bg-sidebar-accent/60 text-muted-foreground")
                }
              >
                <n.icon className="h-4 w-4" />
                {n.label}
              </Link>
            );
          })}
        </nav>
        {session ? (
          <button
            onClick={signOut}
            className="m-3 inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-sidebar-accent/60"
          >
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        ) : null}
      </aside>
      <main className="flex-1 min-w-0 flex flex-col">
        <div className="flex justify-end px-6 py-3 border-b border-border bg-paper/60">
          {session ? (
            <div className="text-xs text-muted-foreground">
              Signed in as <span className="text-foreground">{session.user.email}</span>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <div className="hidden sm:flex items-center gap-1.5 text-xs text-muted-foreground">
                <AlertTriangle className="h-3.5 w-3.5 text-accent" />
                You're browsing as a guest. Sign in to save your papers and chats.
              </div>
              <Link
                to="/auth"
                className="text-sm rounded-md bg-primary text-primary-foreground px-3 py-1.5 hover:opacity-90"
              >
                Sign in
              </Link>
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
