"use client";

import type { PostHog } from "posthog-js";

/**
 * Product analytics (roadmap day 89) — PostHog.
 *
 * Set NEXT_PUBLIC_POSTHOG_KEY (Project API key, starts with `phc_`) and optionally NEXT_PUBLIC_POSTHOG_HOST
 * (`https://eu.i.posthog.com` for the EU cloud; default US) in web/.env.local. Without a key nothing is sent.
 *
 * Events (names are snake_case, props never contain names / phones / e-mails):
 *   unit_filter_changed   { filter, value, results, active_filters }      — one per filter, debounced 800 ms
 *   unit_filters_reset    { active_filters }
 *   unit_viewed           { unit_code, building, floor, status, project, page }
 *   unit_located          { unit_code, building, view }                  — 👁 on a card
 *   favorite_added / favorite_removed { unit_code, building, project, favorites }
 *   compare_added { unit_code, compare } · compare_opened { units } (P10)
 *   favorites_page_viewed { favorites }
 *   $pageview             (automatic, on every route change)
 *
 * In development (or with ?analytics_debug=1) every event is also pushed to `window.__onyxEvents` and logged with
 * console.debug, so they can be checked without a PostHog account (tools/e2e/day89-analytics.js).
 */
export type AnalyticsEvent =
  | "unit_filter_changed"
  | "unit_filters_reset"
  | "unit_viewed"
  | "unit_located"
  | "favorite_added"
  | "compare_added"
  | "compare_opened"
  | "favorite_removed"
  | "favorites_page_viewed"
  // P5 week 16 — unit detail page
  | "unit_shared"
  | "unit_plan_zoomed"
  | "unit_plan_fullscreen"
  | "unit_facade_viewed"
  // P5 week 17
  | "lead_form_opened"
  | "unit_pdf_downloaded"
  | "interior_tour_opened"
  | "model_unit_clicked"
  // website v3 (Onyx Renders company site)
  | "filter_used"
  | "item_opened"
  | "cta_clicked"
  | "form_submitted";

type Props = Record<string, string | number | boolean | null | undefined>;
type DebugWindow = Window & { __onyxEvents?: { event: string; props: Props; at: number }[] };

const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY ?? "";
const HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";
let started = false;
// PostHog (~115 KB) is loaded only when a key is set, after the page is ready — keeps pages fast
let ph: PostHog | null = null;
const queue: [string, Props][] = [];

function debugOn() {
  if (typeof window === "undefined") return false;
  return process.env.NODE_ENV !== "production" || new URLSearchParams(window.location.search).has("analytics_debug");
}

/** Called once on the client (ClientRoot). Safe to call again. */
export function initAnalytics() {
  if (started || typeof window === "undefined") return;
  started = true;
  if (!KEY) return;
  const load = () =>
    import("posthog-js").then(({ default: posthog }) => {
      posthog.init(KEY, {
    api_host: HOST,
    person_profiles: "identified_only", // anonymous buyers: no person profiles
    capture_pageview: "history_change", // the app changes routes without reloads
    autocapture: false, // only the events above — keeps the data clean and small
    respect_dnt: true,
    persistence: "localStorage+cookie",
    debug: new URLSearchParams(window.location.search).has("analytics_debug"),
    // dev / debug: expose the client for inspection in the browser console
        loaded: (client) => {
          if (debugOn()) (window as unknown as { posthog: typeof client }).posthog = client;
        },
      });
      ph = posthog;
      for (const [e, p] of queue.splice(0)) posthog.capture(e, p);
    });
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
  if (idle) idle(() => void load(), { timeout: 4000 });
  else setTimeout(() => void load(), 2000);
}

export function track(event: AnalyticsEvent, props: Props = {}) {
  if (typeof window === "undefined") return;
  if (debugOn()) {
    const w = window as DebugWindow;
    (w.__onyxEvents ??= []).push({ event, props, at: Date.now() });
    console.debug("[analytics]", event, props);
  }
  if (!KEY || !started) return;
  if (ph) ph.capture(event, props);
  else if (queue.length < 100) queue.push([event, props]); // sent once PostHog has loaded
}

/** Debounced per key: many quick changes (dragging through dropdown values, typing) → one event. */
const timers = new Map<string, ReturnType<typeof setTimeout>>();
export function trackDebounced(key: string, event: AnalyticsEvent, props: Props, ms = 800) {
  const t = timers.get(key);
  if (t) clearTimeout(t);
  timers.set(
    key,
    setTimeout(() => {
      timers.delete(key);
      track(event, props);
    }, ms)
  );
}
