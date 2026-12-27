"use client";

import type { ReactNode } from "react";
import { useInView } from "@/lib/useInView";
import { cn } from "@/utils/cn";

/**
 * Scroll-in animation wrapper for website sections. variant "up" = fade + rise, "stagger" = children rise one after
 * another, "mask" = picture uncovers from the bottom. CSS in index.css (.reveal*), off under reduced motion.
 */
export function Reveal({ children, variant = "up", className, as: Tag = "div", delay = 0 }: { children: ReactNode; variant?: "up" | "stagger" | "mask"; className?: string; as?: "div" | "section" | "li"; delay?: number }) {
  const [ref, inView] = useInView<HTMLDivElement>();
  if (variant === "mask")
    // the observed box must not carry the clip-path itself (Chrome then reports it as not visible)
    return (
      <Tag ref={ref as never} className={cn("reveal-maskwrap", inView && "is-in", className)} style={delay ? ({ "--rd": `${delay}ms` } as React.CSSProperties) : undefined} data-reveal={inView ? "in" : "out"}>
        <div className="reveal-mask absolute inset-0">{children}</div>
      </Tag>
    );
  return (
    <Tag ref={ref as never} className={cn(`reveal-${variant}`, inView && "is-in", className)} style={delay ? ({ "--rd": `${delay}ms` } as React.CSSProperties) : undefined} data-reveal={inView ? "in" : "out"}>
      {children}
    </Tag>
  );
}

/** Headline whose lines slide up from behind a mask, one by one. */
export function RevealTitle({ lines, className }: { lines: string[]; className?: string }) {
  const [ref, inView] = useInView<HTMLHeadingElement>(0.4);
  return (
    <h2 ref={ref} className={cn("reveal-title", inView && "is-in", className)}>
      {lines.map((l, k) => (
        <span key={l} className="block overflow-hidden pb-[0.08em]">
          <span className="block" style={{ transitionDelay: `${k * 110}ms` }}>
            {l}
          </span>
        </span>
      ))}
    </h2>
  );
}
