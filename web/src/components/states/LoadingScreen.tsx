import { useI18n } from "@/i18n/I18nProvider";
import { cn } from "@/utils/cn";
import { Wordmark } from "@/components/ui/Logo";

/** Branded full-screen loading state. */
export function LoadingScreen({ leaving, progress }: { leaving?: boolean; progress?: number }) {
  const { t } = useI18n();
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "h-app fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-stage text-white transition-opacity duration-500",
        leaving ? "pointer-events-none opacity-0" : "opacity-100"
      )}
    >
      {/* ambient glow */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[60vmin] w-[60vmin] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent-500/10 blur-3xl" />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />

      <div className="relative flex flex-col items-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/onyx-mark-256.webp" alt="Onyx Renders" width={256} height={256} className="h-28 w-auto animate-rise lg:h-32" />
        <div className="mt-6 animate-rise [animation-delay:200ms]">
          <Wordmark className="scale-[1.6]" />
        </div>

        <div className="mt-10 h-[3px] w-48 overflow-hidden rounded-full bg-white/10">
          {progress === undefined ? (
            <div className="h-full w-2/5 animate-loader-bar rounded-full bg-accent-500" />
          ) : (
            <div className="h-full rounded-full bg-accent-500 transition-[width] duration-300" style={{ width: `${Math.round(progress * 100)}%` }} />
          )}
        </div>
        <p className="mt-4 animate-fade-in text-[13px] text-ink-300 [animation-delay:500ms]">{t("loading.message")}</p>
      </div>
    </div>
  );
}
