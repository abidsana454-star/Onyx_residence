"use client";

import { useEffect, useRef } from "react";
import "./home.css";

/** Behaviour lives in a plain browser module (public/v7/home.js) so the 3D model can be imported lazily from /v7. */
const HOME_SCRIPT = "/v7/home.js";
type HomeModule = { init: (root: HTMLElement) => () => void };

/**
 * Onyx Render Studio home page (v17): intro tower, drawing-to-render hero, live 3D model, Project Tommy,
 * tilted work cards, walkthrough, pricing and WhatsApp enquiry. The markup is rendered on the server (good for SEO);
 * the script adds the motion after hydration and removes every listener again when the page is left.
 */
export function HomeV7({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    let cleanup: (() => void) | null = null;
    let cancelled = false;
    import(/* webpackIgnore: true */ HOME_SCRIPT)
      .then((m: HomeModule) => {
        if (!cancelled) cleanup = m.init(root);
      })
      .catch(() => root.classList.add("no-js"));
    return () => {
      cancelled = true;
      cleanup?.();
      // put the server markup back so a remount (React strict mode, back/forward) starts from a clean page
      root.classList.remove("js");
      root.innerHTML = html;
    };
  }, [html]);

  return <div ref={ref} className="v7-root" dangerouslySetInnerHTML={{ __html: html }} suppressHydrationWarning />;
}
