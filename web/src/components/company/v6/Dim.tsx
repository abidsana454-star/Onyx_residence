/**
 * Section marker drawn like a dimension line on an architect's drawing: a short line, the section's name, a long line
 * with an end tick. Replaces the usual all-caps label above each heading.
 */
export function Dim({ label, tone = "dark", className = "" }: { label: string; tone?: "dark" | "light"; className?: string }) {
  return (
    <div className={`v6-dim ${tone === "light" ? "!text-white/60" : ""} ${className}`} aria-hidden>
      <i className="l" />
      <span>{label}</span>
      <i className="r" />
    </div>
  );
}
