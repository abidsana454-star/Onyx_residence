"use client";

import { useEffect, useState, type ReactNode } from "react";
import { I18nProvider } from "@/i18n/I18nProvider";
import { AppStoreProvider } from "@/store/AppStore";
import { LoadingScreen } from "@/components/states/LoadingScreen";
import { ErrorBoundary } from "@/components/states/ErrorBoundary";
import { ErrorView } from "@/views/ErrorPage";
import { initAnalytics } from "@/lib/analytics";
import { AnalyticsBridge } from "./AnalyticsBridge";
import { CompareTray } from "@/components/units/CompareTray";
import { Wordmark } from "@/components/ui/Logo";

const MIN_SPLASH_MS = 300;

/**
 * Client-only root for the interactive explorer.
 * The explorer keeps favorites / projects / preferences in the browser, so it renders after
 * mount (behind the branded splash) — this avoids server/client mismatches.
 * SEO-relevant content lives on server-rendered pages (/units/[code], landing metadata).
 */
export function ClientRoot({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [phase, setPhase] = useState<"loading" | "leaving" | "done">("loading");

  useEffect(() => {
    setMounted(true);
    initAnalytics();
    let cancelled = false;
    const start = performance.now();
    const tick = setInterval(() => setProgress(Math.min((performance.now() - start) / MIN_SPLASH_MS, 0.95)), 60);
    const fontsReady = document.fonts?.ready ?? Promise.resolve();
    const minDelay = new Promise((r) => setTimeout(r, MIN_SPLASH_MS));
    const failSafe = new Promise((r) => setTimeout(r, 1500));
    Promise.race([Promise.all([fontsReady, minDelay]), failSafe]).then(() => {
      if (cancelled) return;
      clearInterval(tick);
      setProgress(1);
      setTimeout(() => !cancelled && setPhase("leaving"), 50);
      setTimeout(() => !cancelled && setPhase("done"), 450);
    });
    return () => {
      cancelled = true;
      clearInterval(tick);
    };
  }, []);

  if (!mounted) return <SplashOnly />;

  return (
    <I18nProvider>
      <ErrorBoundary fallback={(error, reset) => <ErrorView error={error} onRetry={reset} />}>
        <AppStoreProvider>
          <AnalyticsBridge />
          {children}
          <CompareTray />
          {phase !== "done" && <LoadingScreen progress={progress} leaving={phase === "leaving"} />}
        </AppStoreProvider>
      </ErrorBoundary>
    </I18nProvider>
  );
}

/** Server-rendered placeholder: same look as the splash, no hooks/providers needed. */
function SplashOnly() {
  return (
    <div className="h-app fixed inset-0 z-[100] flex flex-col items-center justify-center bg-stage">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/onyx-mark-256.webp" alt="Onyx Renders" width={256} height={256} className="h-28 w-auto lg:h-32" />
      <Wordmark className="mt-6 scale-[1.6]" />
    </div>
  );
}
