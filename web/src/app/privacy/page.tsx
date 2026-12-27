import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: { absolute: "Privacy notice — Onyx Render Studio" }, alternates: { canonical: "/privacy" } };

/*
 * P11 privacy notice. Plain words, short on purpose. The client should have it checked by their lawyer before go-live
 * and fill in the owner's contact line; retention follows LEAD_RETENTION_DAYS on the server (see docs/security/privacy.md).
 */
export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-white px-6 py-16 text-[#2e474c]">
      <article className="mx-auto max-w-[68ch] space-y-5 text-[16px] leading-relaxed">
        <p className="text-[13px] font-semibold text-[#1d4951]">Onyx Render Studio · Onyx Renders LLC</p>
        <h1 className="text-[40px] font-light leading-tight text-[#0f2e34]">Privacy notice</h1>
        <p>This notice explains what we do with the details you send us through this website and the property pages we build for developers.</p>
        <h2 className="pt-2 text-[20px] font-medium text-[#0f2e34]">What we collect</h2>
        <p>When you fill in an enquiry form we receive your name, phone number, e-mail address (if you give it), your message and the unit or project you asked about. We also count anonymous page visits to see which pages are used.</p>
        <h2 className="pt-2 text-[20px] font-medium text-[#0f2e34]">Why</h2>
        <p>Only to answer your enquiry: the studio, or the developer whose project you asked about, contacts you by phone, WhatsApp or e-mail. We never sell or share your details with anyone else.</p>
        <h2 className="pt-2 text-[20px] font-medium text-[#0f2e34]">How long we keep it</h2>
        <p>Enquiries are kept while they are useful for the sale and then deleted automatically after a fixed period set by the developer (for example two years).</p>
        <h2 className="pt-2 text-[20px] font-medium text-[#0f2e34]">Your choices</h2>
        <p>You can ask us at any time to see or delete your details. Send a WhatsApp message or e-mail with the phone number you used, and we will delete the enquiry and its notes and confirm when it is done.</p>
        <h2 className="pt-2 text-[20px] font-medium text-[#0f2e34]">Contact</h2>
        <p>Onyx Render Studio, Lahore, Pakistan · WhatsApp <a className="underline" href="https://wa.me/923029855623">+92 302 9855623</a></p>
        <p className="pt-6 text-[13px] text-[#61777b]">Last updated: December 2026. <Link href="/" className="underline">Back to the website</Link></p>
      </article>
    </main>
  );
}
