import { useSyncExternalStore } from "react";

export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", cb);
      return () => mql.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false
  );
}

/** Desktop split layout kicks in at Tailwind's `lg` breakpoint (1024px). */
export const useIsDesktop = () => useMediaQuery("(min-width: 1024px)");
