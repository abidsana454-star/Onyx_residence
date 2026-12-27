"use client";

import type { ReactNode } from "react";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { Header } from "@/components/header/Header";
import { MenuDrawer } from "@/components/header/MenuDrawer";
import { DesktopSplitLayout } from "./DesktopSplitLayout";
import { MobileSheetLayout } from "./MobileSheetLayout";

export function AppShell({ children }: { children: ReactNode }) {
  const isDesktop = useIsDesktop();
  const Layout = isDesktop ? DesktopSplitLayout : MobileSheetLayout;

  return (
    <div className="h-app flex flex-col overflow-hidden bg-canvas">
      <Header />
      <Layout>
        {children}
      </Layout>
      <MenuDrawer />
    </div>
  );
}
