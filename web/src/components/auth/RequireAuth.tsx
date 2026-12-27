"use client";

import { useEffect, type ReactNode } from "react";
import { Loader } from "lucide-react";
import { useLocation, useNavigate } from "@/lib/router";
import { useSession } from "@/lib/auth";

/** Admin-only area: sends logged-out visitors to /login and back here after signing in. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (user === null) navigate(`/login?next=${encodeURIComponent(pathname)}`, { replace: true });
  }, [user, pathname, navigate]);
  if (!user)
    return (
      <div className="flex h-full min-h-[50vh] items-center justify-center gap-2 text-[13px] text-ink-500">
        <Loader className="h-4 w-4 animate-spin" /> Checking access…
      </div>
    );
  return <>{children}</>;
}
