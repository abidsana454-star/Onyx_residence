import type { ReactNode } from "react";

/** Project pages are light (the platform's own pages are dark): white page behind the content, light form controls. */
export default function LightLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <style>{"html,body{background:#fff;color:#10181a;color-scheme:light}"}</style>
      {children}
    </>
  );
}
