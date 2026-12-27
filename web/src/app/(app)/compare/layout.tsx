import type { ReactNode } from "react";
import { ProjectsShell } from "@/components/layout/ProjectsShell";
import { RequireAuth } from "@/components/auth/RequireAuth";

export const metadata = { title: "Compare units", robots: { index: false } };

/** Compare units (P10) — sign-in required like the rest of the app. */
export default function CompareLayout({ children }: { children: ReactNode }) {
  return (
    <ProjectsShell>
      <RequireAuth>{children}</RequireAuth>
    </ProjectsShell>
  );
}
