import { onRequest } from "firebase-functions/v2/https";
import { getDatabase } from "firebase-admin/database";
import { readLikeBatchTimingAt416 } from "./exploreLikeBatchSettings416";
import { STAGE416_ENVIRONMENTS } from "./exploreLikeEnvironment416";

// SORIDRAW_COMMON_PUBLIC_LIKE_WINDOW_448_20261015
// One tiny public configuration read per NEW shared window, never per user/page.
// The value is non-sensitive and only controls when public like counts materialize.
const makeCommonPublicLikeConfig448 = () => onRequest(
  { region: "asia-northeast3", timeoutSeconds: 15, minInstances: 0 },
  async (req, res) => {
    if (req.method !== "GET") {
      res.status(405).json({ ok: false });
      return;
    }
    try {
      const timing = await readLikeBatchTimingAt416(
        getDatabase(), STAGE416_ENVIRONMENTS.preview.timingPath);
      // A new shared window must use the latest Master-selected cadence.
      // This endpoint is read once per new window, not per user/page, so stale
      // edge caching saves little while it can keep an old 5-minute value alive.
      res.set("Cache-Control", "no-store");
      res.status(200).json({
        ok: true,
        data: { publicMinutes: timing.publicMinutes, version: timing.version },
      });
    } catch {
      res.status(503).json({
        ok: false,
        error: { code: "448_PUBLIC_CONFIG_UNAVAILABLE" },
      });
    }
  },
);

// Both receivers read the existing single Master authority. Do not move or copy it.
export const publicLikeWindowConfig448Candidate = makeCommonPublicLikeConfig448();
export const publicLikeWindowConfig448Production = makeCommonPublicLikeConfig448();
