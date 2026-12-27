import type { ReactNode } from "react";
import { ProjectsShell } from "@/components/layout/ProjectsShell";
import { RequireAuth } from "@/components/auth/RequireAuth";

export const metadata = { title: "Projects", robots: { index: false } };

export default function ProjectsLayout({ children }: { children: ReactNode }) {
  // the projects editor is an admin tool → sign-in required
  return (
    <ProjectsShell>
      <RequireAuth>{children}</RequireAuth>
    </ProjectsShell>
  );
}
