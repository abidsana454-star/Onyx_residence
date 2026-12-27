import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { RequireAuth } from "@/components/auth/RequireAuth";

/**
 * Header + unit list + viewer. Persists while switching Masterplan / Dashboard / Floor plans.
 * Sign-in required (Dec 2026): visitors see only the website at "/"; the 3D model, units, projects and dashboard
 * open after logging in.
 */
export default function ExplorerLayout({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <AppShell>{children}</AppShell>
    </RequireAuth>
  );
}
