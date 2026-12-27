"use client";

import { useEffect, useState } from "react";

/** Numbers count up when a dashboard appears ("673", "56%", "PKR 5.6 Lakh" …) — text without a number stays as is. */
export function useCountUp(value: string, ms = 1100) {
  const m = value.match(/^(\D*?)(\d[\d,]*\.?\d*)(.*)$/);
  const target = m ? Number(m[2].replace(/,/g, "")) : NaN;
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!Number.isFinite(target) || (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) return setV(target);
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setV(target * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  if (!m || !Number.isFinite(target)) return value;
  const dec = (m[2].split(".")[1] ?? "").length;
  const num = v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: m[2].includes(",") });
  return `${m[1]}${num}${m[3]}`;
}

