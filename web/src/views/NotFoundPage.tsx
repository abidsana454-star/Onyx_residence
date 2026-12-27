"use client";

import { Link, useNavigate } from "@/lib/router";
import { ArrowLeft, Map } from "lucide-react";
import { useI18n } from "@/i18n/I18nProvider";
import { StatePage, primaryBtn, secondaryBtn } from "@/components/states/StatePage";

export default function NotFoundPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  return (
    <StatePage
      code={
        <span className="inline-flex items-center">
          4
          <svg viewBox="0 0 80 100" className="mx-1 h-[0.78em] w-auto" aria-hidden="true">
            <path d="M8 96V44a32 32 0 0 1 64 0v52" fill="none" stroke="var(--color-accent-500)" strokeWidth="9" strokeLinecap="round" />
            <path d="M26 96V52a14 14 0 0 1 28 0v44" fill="none" stroke="var(--color-ink-900)" strokeWidth="9" strokeLinecap="round" />
          </svg>
          4
        </span>
      }
      title={t("notfound.title")}
      body={t("notfound.body")}
      actions={
        <>
          <Link to="/masterplan" className={primaryBtn}>
            <Map className="h-4 w-4" />
            {t("notfound.home")}
          </Link>
          <button onClick={() => navigate(-1)} className={secondaryBtn} aria-label="Back">
            <ArrowLeft className="h-4 w-4" />
          </button>
        </>
      }
    />
  );
}
