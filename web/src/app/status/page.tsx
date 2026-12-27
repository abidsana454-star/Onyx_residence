import type { Metadata } from "next";
import { StatusBoard } from "./StatusBoard";

export const metadata: Metadata = { title: { absolute: "Status — Onyx Render Studio" }, robots: { index: false } };

/** P11 (day 8): public status page — is the website up, is the API up, how fast does it answer. */
export default function StatusPage() {
  return (
    <main className="min-h-screen bg-white px-6 py-16 text-[#2e474c]">
      <div className="mx-auto max-w-[640px]">
        <p className="text-[13px] font-semibold text-[#1d4951]">Onyx Render Studio</p>
        <h1 className="mt-2 text-[36px] font-light text-[#0f2e34]">System status</h1>
        <StatusBoard />
      </div>
    </main>
  );
}
