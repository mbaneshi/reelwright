import type { NextConfig } from "next";

// The one eve process (#270). `just dev` runs eve from apps/agent on :2000. The browser reaches it
// same-origin through this rewrite, so `useEveAgent()` needs no host, no CORS and no URL env var on
// the client. `withEve()` from `eve/next` isn't used: it would boot a SECOND eve dev server next to
// `next dev`, which would duplicate the agent `just dev` already runs.
const EVE_URL = (process.env.EVE_URL ?? "http://127.0.0.1:2000").replace(/\/+$/, "");

// Loopback only (#291): the `dev`/`start` scripts bind `-H 127.0.0.1`, and there is no
// `allowedDevOrigins` — Next already allows `localhost` and `**.localhost` (the Traefik hosts) by
// default. The tailnet origin is deliberately gone: this control plane is unauthenticated until
// auth lands (P1), so it must not be reachable from the tailnet. Re-add tailnet access only then.
const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: "/eve/v1/:path*", destination: `${EVE_URL}/eve/v1/:path*` }];
  },
};

export default nextConfig;
