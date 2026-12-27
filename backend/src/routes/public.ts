import { Router, type Request, type Response, type NextFunction } from "express";
import type { PublicApi } from "../api/publicApi.js";
import { sendResult } from "../api/http.js";
import type { HandlerResult } from "../api/types.js";

/** Public, read-only API for the unit explorer. No auth. */
export function publicRouter(api: PublicApi) {
  const router = Router();
  const wrap = (fn: (req: Request) => Promise<HandlerResult>) => async (req: Request, res: Response, next: NextFunction) => {
    try {
      const t0 = process.hrtime.bigint();
      sendResult(req, res, await fn(req), t0);
    } catch (e) {
      next(e);
    }
  };

  router.get("/projects/:slug", wrap((req) => api.getProject(req.params.slug)));
  router.get("/projects/:slug/units", wrap((req) => api.listUnits(req.params.slug, req.query)));
  router.get("/projects/:slug/units/:id", wrap((req) => api.getUnit(req.params.slug, req.params.id)));
  return router;
}
