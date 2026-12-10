/* Netlify Function behind every /api/* address (admin dashboard + live
   content). The logic lives in netlify/lib/core.mjs. */
import { getStore } from "@netlify/blobs";
import { purgeCache } from "@netlify/functions";
import { handle } from "../lib/core.mjs";

export default async (req, context) => {
  /* Site-wide stores: shared by every deploy, so photos and text survive
     redeploys. Strong consistency: a save shows up on the next page load. */
  const opts = (name) => ({ name, consistency: "strong" });
  return handle(req, {
    content: getStore(opts("ss-content")),
    media: getStore(opts("ss-media")),
    auth: getStore(opts("ss-auth")),
    env: {
      ADMIN_USERNAME: Netlify.env.get("ADMIN_USERNAME"),
      ADMIN_PASSWORD: Netlify.env.get("ADMIN_PASSWORD"),
      ADMIN_SESSION_SECRET: Netlify.env.get("ADMIN_SESSION_SECRET"),
    },
    ip: context.ip,
    purge: async (tags) => {
      try {
        await purgeCache({ tags });
      } catch (err) {
        console.warn("Cache purge failed:", err && err.message);
      }
    },
  });
};

export const config = { path: "/api/*" };
