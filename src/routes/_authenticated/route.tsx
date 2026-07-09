import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useSession } from "@/lib/auth-hook";
import { Loader2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  component: Guard,
});

function Guard() {
  const { loading } = useSession();

  if (loading) {
    return (
      <div className="min-h-screen grid place-items-center">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }
  return <Outlet />;
}
