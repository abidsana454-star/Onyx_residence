import { cn } from "@/utils/cn";
import { brand, project } from "@/config/brand";

type LogoProps = {
  /** Optional client logo image — replaces the Onyx Renders logo (white-label slot). */
  src?: string;
  alt?: string;
  /** "light" = white wordmark for dark backgrounds (default), "dark" = teal wordmark for light backgrounds. */
  variant?: "dark" | "light";
  /** Mark only (no wordmark). */
  compact?: boolean;
  className?: string;
  textClassName?: string;
};

/** The Onyx Renders round badge (teal logo on a white disc — reads on any background). */
export function LogoMark({ className }: { className?: string; light?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/brand/onyx-mark-128.webp" srcSet="/brand/onyx-mark-128.webp 1x, /brand/onyx-mark-256.webp 2x" alt="" aria-hidden="true" width={128} height={128} className={cn("h-9 w-auto select-none", className)} draggable={false} />;
}

/** "ONYX RENDERS" set in the display font — the text half of the logo. */
export function Wordmark({ variant = "light", className }: { variant?: "dark" | "light"; className?: string }) {
  return (
    <span className={cn("flex flex-col leading-none", className)}>
      <span className={cn("font-display text-[19px] font-semibold tracking-[0.32em]", variant === "light" ? "text-white" : "text-[#223f45]")}>ONYX</span>
      <span className={cn("mt-[3px] font-display text-[9.5px] font-medium tracking-[0.5em]", variant === "light" ? "text-accent-300" : "text-[#223f45]/75")}>RENDERS</span>
    </span>
  );
}

export function Logo({ src = project.clientLogo || undefined, alt = project.clientName || brand.name, variant = "light", compact, className, textClassName }: LogoProps) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} className={cn("h-8 w-auto object-contain", className)} />;
  }
  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)} aria-label={alt} role="img">
      <LogoMark className="h-9 lg:h-10" />
      {/* Wordmark hidden where space is tight */}
      <Wordmark variant={variant} className={cn(compact && "hidden", textClassName)} />
    </span>
  );
}
