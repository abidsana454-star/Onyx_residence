/**
 * P11 monitoring — error reports to Sentry. Only active when SENTRY_DSN is set (Render dashboard → Environment);
 * without it nothing is loaded and nothing leaves the server. Personal data (names, phones in request bodies) is not sent.
 */
type SentryLike = { captureException: (e: unknown) => void; flush: (ms: number) => Promise<boolean> };
let sentry: SentryLike | null = null;

export async function initMonitoring(env: NodeJS.ProcessEnv = process.env) {
  if (!env.SENTRY_DSN) return false;
  const S = await import("@sentry/node");
  S.init({
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENVIRONMENT ?? env.NODE_ENV ?? "development",
    tracesSampleRate: Number(env.SENTRY_TRACES_SAMPLE_RATE ?? 0),
    sendDefaultPii: false,
    beforeSend(event) {
      if (event.request) delete event.request.data; // lead forms carry names and phone numbers
      return event;
    },
  });
  sentry = S;
  return true;
}

export function reportError(err: unknown) {
  sentry?.captureException(err);
}
