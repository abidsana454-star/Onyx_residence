"use client";

import type { ReactNode } from "react";
import { Header } from "@/components/header/Header";
import { MenuDrawer } from "@/components/header/MenuDrawer";

/** Shell for the Projects pages: same header, but no unit list — the page uses the full width. */
export function ProjectsShell({ children }: { children: ReactNode }) {
  return (
    <div className="h-app flex flex-col overflow-hidden bg-canvas">
      <Header />
      <main className="scrollbar-thin min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {children}
      </main>
      <MenuDrawer />
    </div>
  );
}
