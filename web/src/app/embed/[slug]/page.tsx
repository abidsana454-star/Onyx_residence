import EmbedPage from "@/views/EmbedPage";
import type { EmbedMode } from "@/lib/site";

export const metadata = { title: "Widget", robots: { index: false, follow: false } };
const MODES: EmbedMode[] = ["full", "masterplan", "finder"];

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ mode?: string }> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const mode = MODES.includes(sp.mode as EmbedMode) ? (sp.mode as EmbedMode) : "full";
  return <EmbedPage slug={slug} mode={mode} />;
}
