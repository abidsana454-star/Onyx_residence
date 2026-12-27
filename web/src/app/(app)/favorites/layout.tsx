import type { ReactNode } from "react";
import { ProjectsShell } from "@/components/layout/ProjectsShell";
import { RequireAuth } from "@/components/auth/RequireAuth";

export const metadata = { title: "Favourites", robots: { index: false } };

/** Saved units (kept in this browser) — sign-in required like the rest of the app. */
export default function FavoritesLayout({ children }: { children: ReactNode }) {
  return (
    <ProjectsShell>
      <RequireAuth>{children}</RequireAuth>
    </ProjectsShell>
  );
}
