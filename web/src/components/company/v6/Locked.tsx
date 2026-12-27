"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import { RevealTitle } from "../Reveal";
import { Dim } from "./Dim";
import { LockedArt } from "./LockedArt";
import { track } from "@/lib/analytics";

type Tile = { title: string; text: string; art: string };

/**
 * Behind the login: the platform is not shown on the public page — only frosted, locked panes with a hint of what is
 * inside, so a client wants to open them. Hover sends a light across the glass and the lock gives a small shake.
 */
export function Locked({
  kicker,
  title,
  text,
  tiles,
  login,
  demo,
}: {
  kicker: string;
  title: string[];
  text: string;
  tiles: Tile[];
  login: string;
  demo: string;
}) {
  return (
    <section
      id="inside"
      className="relative scroll-mt-20 overflow-hidden bg-[#0e3035] px-5 py-24 text-white sm:px-10 sm:py-32"
      data-nav-light
      data-v6-locked
    >
      <div className="pointer-events-none absolute -left-40 top-20 h-[520px] w-[520px] rounded-full bg-[#114046] blur-3xl" aria-hidden />
      <div className="relative mx-auto max-w-[1600px]">
        <Dim label={kicker} tone="light" />
        <div className="mt-10 grid gap-8 lg:grid-cols-12">
          <RevealTitle
            lines={title}
            className="text-[clamp(38px,4.6vw,76px)] font-normal leading-[1.02] tracking-[-0.03em] lg:col-span-7"
          />
          <div className="self-end lg:col-span-5">
            <p className="max-w-[34em] text-[17px] leading-[1.6] text-white/70">{text}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                prefetch={false}
                href="/login"
                onClick={() => track("cta_clicked", { cta: "locked_login", label: login })}
                className="rounded-full bg-white px-7 py-4 text-[14px] font-medium text-[#0e3035] transition hover:bg-[#bac3c8]"
                data-locked-login
              >
                {login}
              </Link>
              <a
                href="#visit"
                className="rounded-full border border-white/35 px-7 py-4 text-[14px] font-medium text-white transition hover:bg-white/10"
              >
                {demo}
              </a>
            </div>
          </div>
        </div>

        <ul className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
          {tiles.map((t) => (
            <li key={t.title}>
              <Link
                prefetch={false}
                href="/login"
                className="v6-locked group relative block aspect-[16/11] overflow-hidden rounded-[22px] ring-1 ring-white/12"
                data-locked-tile
              >
                <span className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_20%,#1b5a61,transparent_60%),linear-gradient(160deg,#123a40,#0b2a2e)]" />
                <span className="absolute inset-0 scale-105 blur-[5px] transition duration-700 group-hover:blur-[2.5px]">
                  <LockedArt kind={t.art} />
                </span>
                <span className="absolute inset-0 bg-[linear-gradient(180deg,rgba(14,48,53,0.1),rgba(14,48,53,0.75))] backdrop-blur-[1px]" />
                <span className="v6-shine pointer-events-none absolute inset-0" aria-hidden />
                <span className="absolute left-6 top-6 grid h-11 w-11 place-items-center rounded-full bg-white/12 ring-1 ring-white/25 backdrop-blur">
                  <Lock className="v6-lock h-4 w-4" strokeWidth={1.8} />
                </span>
                <span className="absolute inset-x-6 bottom-6">
                  <span className="block text-[24px] font-normal tracking-[-0.01em]">{t.title}</span>
                  <span className="mt-1.5 block max-w-[30em] text-[15px] leading-[1.5] text-white/70">{t.text}</span>
                  <span className="mt-4 inline-block text-[13px] text-[#bac3c8] transition group-hover:text-white">Opens after login</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
