"use client";

import { Reveal } from "../Reveal";

type Item = { id: string; label: string };

/** Footer in dark Onyx teal: a big closing line with a button, section links, services, contact and the copyright. */
export function Footer({
  cta,
  tagline,
  nav,
  services,
  email,
  whatsapp,
  address,
}: {
  cta: string[];
  tagline: string;
  nav: Item[];
  services: string[];
  email: string;
  whatsapp: string;
  address: string;
}) {
  const year = new Date().getFullYear();
  return (
    <footer className="relative overflow-hidden bg-[#0e3035] px-5 pb-10 pt-24 text-white sm:px-10 sm:pt-32" data-v6-footer>
      <div className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full bg-[#114046] blur-3xl" />
      <div className="relative mx-auto max-w-[1600px]">
        <div className="flex flex-wrap items-end justify-between gap-10 border-b border-white/10 pb-16">
          <h2 className="text-[clamp(44px,7vw,116px)] font-normal leading-[0.95] tracking-[-0.035em]">
            <span className="block [-webkit-text-stroke:1.4px_#bac3c8] text-transparent">{cta[0]}</span>
            <span className="block font-medium">{cta[1]}</span>
          </h2>
          <Reveal delay={200}>
            <a
              href="#visit"
              className="group inline-flex items-center gap-3 rounded-full bg-white px-8 py-5 text-[15px] font-medium text-[#114046] transition hover:bg-[#bac3c8]"
            >
              Start a project
            </a>
          </Reveal>
        </div>

        <Reveal variant="stagger" className="grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <span className="flex flex-col leading-none">
              <span className="font-display text-[22px] font-semibold tracking-[0.32em]">ONYX</span>
              <span className="mt-1 font-display text-[10px] font-medium tracking-[0.5em] text-[#bac3c8]">RENDERS</span>
            </span>
            <p className="mt-5 max-w-[260px] text-[14px] leading-relaxed text-white/60">{tagline}</p>
          </div>
          <div>
            <p className="text-[15px] text-[#bac3c8]">Explore</p>
            <ul className="mt-4 space-y-2.5">
              {nav.map((n) => (
                <li key={n.id}>
                  <a href={`#${n.id}`} className="text-[14px] text-white/75 transition hover:text-white">
                    {n.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-[15px] text-[#bac3c8]">Services</p>
            <ul className="mt-4 space-y-2.5">
              {services.map((s) => (
                <li key={s}>
                  <a href="#services" className="text-[14px] text-white/75 transition hover:text-white">
                    {s}
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-[15px] text-[#bac3c8]">Contact</p>
            <ul className="mt-4 space-y-2.5 text-[14px] text-white/75">
              <li>{address}</li>
              {email && (
                <li>
                  <a href={`mailto:${email}`} className="hover:text-white">
                    {email}
                  </a>
                </li>
              )}
              {whatsapp && (
                <li>
                  <a href={`https://wa.me/${whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="hover:text-white">
                    WhatsApp {whatsapp}
                  </a>
                </li>
              )}
              <li>
                <a href="/login" className="hover:text-white">
                  Client login
                </a>
              </li>
            </ul>
          </div>
        </Reveal>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-8 text-[12px] text-white/45">
          <span>© {year} Onyx Renders. All pictures are rendered from our 3D models.</span>
          <a href="#home" className="hover:text-white">
            Back to top ↑
          </a>
        </div>
      </div>
    </footer>
  );
}
