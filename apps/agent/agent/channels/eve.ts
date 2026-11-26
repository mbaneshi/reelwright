import { eveChannel } from "eve/channels/eve";
import { localDev, none, placeholderAuth, vercelOidc } from "eve/channels/auth";

// #296: under `eve start` (the launchd service), localDev() authenticates nothing, so the
// dashboard's same-origin /eve/v1 rewrite and the eve tools would all get 401. The service
// wrapper (infra/launchd/eve-service.sh) binds eve to 127.0.0.1 only and sets
// MYTODO_EVE_LOCAL_TRUST=1. That keeps today's exposure: under `eve dev`, localDev() already
// admits every caller that can reach 127.0.0.1:2000 (the web app and Traefik, which is itself
// bound to 127.0.0.1). Never set this on a host that listens beyond loopback; a public deploy
// needs a real AuthFn instead.
const localServiceTrust = process.env.MYTODO_EVE_LOCAL_TRUST === "1" ? [none<Request>()] : [];

export default eveChannel({
  auth: [
    // Lets the eve TUI and your Vercel deployments reach the deployed agent.
    vercelOidc(),
    // Open on localhost for `eve dev` and the REPL; ignored in production.
    localDev(),
    // The loopback-only launchd service (see above).
    ...localServiceTrust,
    // This placeholder will not allow browser requests in production.
    // Replace it with your app's auth provider, like Auth.js or Clerk,
    // or use none() for a public demo.
    placeholderAuth(),
  ],
});
