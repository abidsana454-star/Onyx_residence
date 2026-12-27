import InvitePage from "@/views/InvitePage";

export const metadata = { title: "Accept invitation", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <InvitePage token={token} />;
}
