import type { ReactNode } from "react";
import { RequireAuth } from "@/components/auth/RequireAuth";

export const metadata = { robots: { index: false } };

/** Apartment list + unit pages: sign-in required (visitors see only the website at "/"). */
export default function UnitsLayout({ children }: { children: ReactNode }) {
  return <RequireAuth>{children}</RequireAuth>;
}
