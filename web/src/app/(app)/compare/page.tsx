import { Suspense } from "react";
import ComparePage from "@/views/ComparePage";

export const metadata = { title: "Compare units" };

export default function Page() {
  return (
    <Suspense>
      <ComparePage />
    </Suspense>
  );
}
