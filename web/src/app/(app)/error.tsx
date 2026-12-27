"use client";

import { useEffect } from "react";
import { ErrorView } from "@/views/ErrorPage";

/** Route-level error boundary (Next.js). Shows the branded error page with Retry. */
export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[Onyx Renders] Route error:", error);
  }, [error]);
  return <ErrorView error={error} onRetry={reset} />;
}
