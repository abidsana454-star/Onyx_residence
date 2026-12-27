import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/utils/cn";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "ghost" | "outline" | "solid";
  size?: "sm" | "md";
};

export const IconButton = forwardRef<HTMLButtonElement, Props>(function IconButton(
  { className, variant = "ghost", size = "md", ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type="button"
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-full transition-all duration-200 active:scale-95 disabled:opacity-40",
        size === "md" ? "h-10 w-10" : "h-8 w-8",
        variant === "ghost" && "text-ink-700 hover:bg-ink-50 hover:text-ink-900",
        variant === "outline" && "border border-line bg-surface text-ink-700 hover:border-ink-300 hover:text-ink-900",
        variant === "solid" && "bg-accent-600 text-white hover:bg-accent-700",
        className
      )}
      {...rest}
    />
  );
});
