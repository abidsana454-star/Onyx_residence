import PreviewPage from "@/views/PreviewPage";

export const metadata = { title: "Preview", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <PreviewPage token={token} />;
}
