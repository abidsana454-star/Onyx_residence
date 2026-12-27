"use client";

import { useState } from "react";
import { ChevronDown, RotateCcw, Map, TriangleAlert } from "lucide-react";
import { useI18n } from "@/i18n/I18nProvider";
import { StatePage, primaryBtn, secondaryBtn } from "@/components/states/StatePage";
import { cn } from "@/utils/cn";

/** Presentational error page — usable inside or outside the router. */
export function ErrorView({ error, onRetry }: { error?: unknown; onRetry?: () => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const message = error instanceof Error ? `${error.name}: ${error.message}` : error ? String(error) : "ERR_PREVIEW — This is a preview of the error state.";

  return (
    <StatePage
      code={
        <span className="flex h-[1em] items-center justify-center">
          <span className="flex h-24 w-24 items-center justify-center rounded-3xl bg-sold-soft text-sold sm:h-28 sm:w-28">
            <TriangleAlert className="h-12 w-12" strokeWidth={1.5} />
          </span>
        </span>
      }
      title={t("error.title")}
      body={t("error.body")}
      actions={
        <>
          <button onClick={onRetry ?? (() => window.location.reload())} className={primaryBtn}>
            <RotateCcw className="h-4 w-4" />
            {t("error.retry")}
          </button>
          <a href="/masterplan" onClick={() => onRetry && setTimeout(onRetry, 0)} className={secondaryBtn}>
            <Map className="h-4 w-4" />
            {t("error.home")}
          </a>
        </>
      }
      extra={
        <div className="mt-8 w-full max-w-md text-left">
          <button
            onClick={() => setOpen((o) => !o)}
            className="mx-auto flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.16em] text-ink-400 hover:text-ink-700"
          >
            {t("error.details")}
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
          </button>
          {open && (
            <pre className="mt-3 max-h-40 animate-rise overflow-auto whitespace-pre-wrap break-words rounded-xl border border-line bg-surface p-4 font-mono text-[12px] text-ink-600">
              {message}
            </pre>
          )}
        </div>
      }
    />
  );
}

/** Preview route for the error state. */
export default function ErrorPreviewPage() {
  return <ErrorView />;
}
