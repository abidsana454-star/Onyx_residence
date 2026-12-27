"use client";

import { clientPageFor } from "@/lib/projectModels";
import { project as brandProject } from "@/config/brand";
import { Link, useNavigate } from "@/lib/router";
import { useEffect, useState } from "react";
import { Check, Cloud, Copy, HardDrive, Link2, Loader, Lock, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { getToken } from "@/lib/auth";
import { fetchMyOrg } from "@/lib/publicOrg";
import { useAppStore } from "@/store/AppStore";
import { useI18n } from "@/i18n/I18nProvider";
import { timeAgo } from "@/utils/timeAgo";
import { cn } from "@/utils/cn";

export default function ProjectsPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { projects, activeProject, setActiveProject, deleteProject, unitCount, projectsReady } = useAppStore();
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [myLink, setMyLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Privacy: show the company's own public link (only its PUBLIC projects are listed there)
  useEffect(() => {
    if (!getToken()) return;
    fetchMyOrg().then((org) => org && setMyLink(`${window.location.origin}${org.publicPath}`));
  }, [projectsReady]);
  const copyLink = async () => {
    if (!myLink) return;
    try {
      await navigator.clipboard.writeText(myLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked — the link is visible to copy by hand */
    }
  };

  const remove = async (id: string, name: string) => {
    if (!window.confirm(t("prj.deleteConfirm", { name }))) return;
    setError(null);
    setDeleting(id);
    const res = await deleteProject(id);
    setDeleting(null);
    if (!res.ok) setError(res.error ?? "Could not delete the project.");
  };

  const open = (id: string) => {
    setActiveProject(id);
    navigate("/masterplan");
  };

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-[32px] font-medium leading-tight text-ink-900 lg:text-[38px]">{t("prj.title")}</h1>
          <p className="mt-1 max-w-xl text-[14px] text-ink-500">{t("prj.subtitle")}</p>
        </div>
        <Link
          to="/projects/new"
          className="inline-flex items-center gap-2 rounded-full bg-accent-600 px-5 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-accent-700"
        >
          <Plus className="h-4 w-4" />
          {t("prj.add")}
        </Link>
      </div>

      {myLink && (
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-panel border border-line bg-surface p-4 shadow-soft" data-public-link>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-100 text-accent-700">
            <Link2 className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-400">{t("prj.linkTitle")}</p>
            <p className="truncate text-[14px] font-semibold text-ink-900">{myLink}</p>
            <p className="text-[12px] text-ink-500">{t("prj.linkHint")}</p>
          </div>
          <button onClick={() => void copyLink()} className="inline-flex items-center gap-1.5 rounded-full border border-line px-4 py-2 text-[13px] font-semibold text-ink-700 hover:border-ink-300">
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? t("prj.copied") : t("prj.copy")}
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="mb-5 rounded-xl border border-sold/30 bg-sold-soft px-3.5 py-2.5 text-[13px] font-medium text-sold">
          {error}
        </p>
      )}
      {!projectsReady && (
        <p className="mb-5 flex items-center gap-2 text-[13px] text-ink-500">
          <Loader className="h-4 w-4 animate-spin" /> Loading projects from the server…
        </p>
      )}

      <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {projects.map((p) => {
          const active = p.id === activeProject.id;
          return (
            <li key={p.id} className={cn("overflow-hidden rounded-panel border bg-surface shadow-soft transition-shadow hover:shadow-lift", active ? "border-accent-500 ring-1 ring-accent-500" : "border-line")}>
              <button onClick={() => open(p.id)} className="bg-blueprint relative block aspect-[16/9] w-full overflow-hidden text-left" aria-label={`${t("prj.open")} ${p.name}`}>
                <img src={p.image} alt="" className="h-full w-full object-cover" draggable={false} />
                {p.visibility === "PRIVATE" && (
                  <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-ink-900/80 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white" data-private-badge>
                    <Lock className="h-3 w-3" /> {t("prj.privateBadge")}
                  </span>
                )}
                {active && (
                  <span className="absolute left-3 top-3 rounded-full bg-available px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">{t("prj.active")}</span>
                )}
              </button>

              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate font-serif text-[24px] font-medium leading-tight text-ink-900">{p.name}</h2>
                    {p.city && (
                      <p className="mt-0.5 flex items-center gap-1 text-[12px] text-ink-600">
                        <MapPin className="h-3 w-3" /> {p.city}
                      </p>
                    )}
                    {p.tagline && <p className="mt-1 line-clamp-2 text-[12px] text-ink-500">{p.tagline}</p>}
                    <p className="mt-0.5 text-[12px] text-ink-500">
                      {t("prj.units", { n: unitCount(p.id) })} · {t("prj.pins", { n: p.hotspots.length })}
                    </p>
                    <p className="text-[11px] text-ink-400">{t("prj.updated", { when: timeAgo(p.updatedAt, t) })}</p>
                  </div>
                  {p.bundled ? (
                    <span className="shrink-0 rounded-full bg-accent-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent-300">Onyx Renders</span>
                  ) : p.builtin ? (
                    <span className="shrink-0 rounded-full bg-accent-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent-300">{t("prj.builtin")}</span>
                  ) : p.remote ? (
                    <span title={t("prj.cloud")} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-available-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-available">
                      <Cloud className="h-3 w-3" /> {t("prj.cloud")}
                    </span>
                  ) : (
                    <span title={t("prj.localOnly")} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-reserved-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-reserved">
                      <HardDrive className="h-3 w-3" /> {t("prj.localOnly")}
                    </span>
                  )}
                </div>

                <div className="mt-4 flex gap-2">
                  <button onClick={() => open(p.id)} className="flex-1 rounded-full bg-accent-600 px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-accent-700">
                    {t("prj.open")}
                  </button>
                  {clientPageFor(p.builtin ? brandProject.slug : p.slug, p.clientPage) && (
                    <a href={clientPageFor(p.builtin ? brandProject.slug : p.slug, p.clientPage)!} target="_blank" rel="noreferrer" aria-label="Client page" title="Client page — with the project's 3D model" className="flex h-9 items-center justify-center rounded-full border border-line px-3 text-[12px] font-semibold text-ink-600 hover:border-ink-300 hover:text-ink-900" data-client-page={p.slug ?? p.id}>
                      Client page
                    </a>
                  )}
                  {p.bundled ? null : (
                  <Link to={`/projects/${p.id}`} aria-label={t("prj.edit")} title={t("prj.edit")} className="flex h-9 w-9 items-center justify-center rounded-full border border-line text-ink-600 hover:border-ink-300 hover:text-ink-900">
                    <Pencil className="h-4 w-4" />
                  </Link>
                  )}
                  {!p.builtin && !p.bundled && (
                    <button
                      onClick={() => void remove(p.id, p.name)}
                      disabled={deleting === p.id}
                      aria-label={t("prj.delete")}
                      title={t("prj.delete")}
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-line text-sold hover:border-sold hover:bg-sold-soft"
                    >
                      {deleting === p.id ? <Loader className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}

        <li>
          <Link
            to="/projects/new"
            className="flex h-full min-h-[240px] flex-col items-center justify-center gap-3 rounded-panel border border-dashed border-ink-200 bg-surface/60 p-6 text-center text-ink-600 transition-colors hover:border-accent-500 hover:bg-accent-50 hover:text-ink-900"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-100 text-accent-700">
              <Plus className="h-6 w-6" strokeWidth={1.6} />
            </span>
            <span className="text-[15px] font-semibold">{t("prj.add")}</span>
          </Link>
        </li>
      </ul>
    </div>
  );
}
