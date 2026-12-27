/**
 * The 3D model that ships with the app for each project (web/public/models, with its surroundings + camera angles).
 * A model uploaded in Admin → Media always wins over these. Used by the 3D Model tab and every client page.
 */
export const PROJECT_MODELS: Record<string, string> = {
  "aurelia-residences": "/models/aurelia-site-setting.glb", // Onyx Residences demo (the masterplan villa)
  "magnolia-trace": "/models/magnolia-trace-setting.glb",
  "onyx-villa": "/models/onyx-villa-site.glb",
};

/** Client page of a project: its own page when it has one, otherwise the project website /site/<slug>. */
export const CLIENT_PAGES: Record<string, string> = {
  "magnolia-trace": "/magnolia-trace",
  "onyx-villa": "/onyx-villa",
};
export const clientPageFor = (slug: string | null | undefined, own?: string) => own ?? (slug ? CLIENT_PAGES[slug] ?? `/site/${slug}` : null);
