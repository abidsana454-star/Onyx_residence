import type { ReactNode } from "react";
import { ClientRoot } from "@/components/app/ClientRoot";

/** Interactive explorer + admin pages share one client-side store. */
export default function AppGroupLayout({ children }: { children: ReactNode }) {
  return <ClientRoot>{children}</ClientRoot>;
}
