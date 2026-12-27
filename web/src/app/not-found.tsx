import { ClientRoot } from "@/components/app/ClientRoot";
import NotFoundPage from "@/views/NotFoundPage";

export const metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <ClientRoot>
      <NotFoundPage />
    </ClientRoot>
  );
}
