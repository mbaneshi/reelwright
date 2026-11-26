import { rwEnv } from "@reelwright/media";
import { ExecutionContext } from "@reelwright/db";
import { asService, servicePrincipalId } from "@reelwright/db/identity";

// The ExecutionContext for work eve's tools do (P1.3 #341; target architecture §A.6). The org and the
// acting principal come from this process's configuration — never from the message, a tool argument
// or a model-visible field. Until P2 brings the signed Next→eve grant, eve acts as its own service
// principal (eve@system), so rows it writes are attributed to eve rather than to the human who asked —
// human provenance for eve-started work is intentionally incomplete until then.
//
// Config (~/.secrets, sourced by the launchd services and the just recipes; ids, not credentials;
// created by `just auth-user service <name> --org …`):
//   MYTODO_ORG_ID                 the org eve and the watchers work in
//   MYTODO_EVE_PRINCIPAL_ID       eve@system's auth.users id
//   MYTODO_WATCHER_PRINCIPAL_ID   watcher@system's auth.users id
// P2 (#369): each context also carries a credential signed with that service's own key (`just keys`);
// withDb presents it. If the id variable is unset, the key file supplies it.
export function eveContext(requestId: string): ExecutionContext {
  const orgId = rwEnv("ORG_ID");
  const userId = servicePrincipalId("agent:eve", process.env.MYTODO_EVE_PRINCIPAL_ID);
  if (!orgId || !userId) {
    throw new Error("eve has no identity: set MYTODO_ORG_ID and MYTODO_EVE_PRINCIPAL_ID (see `just auth-user`)");
  }
  return asService(ExecutionContext.parse({ orgId, userId, actor: "agent:eve", role: "member", source: "eve", requestId }), "agent:eve");
}

/**
 * The ExecutionContext for a watcher process (P1.6, #366): watcher@system in the configured org.
 * Resolved once at startup, so a misconfigured watcher fails before it records anything.
 */
export function watcherContext(kind: "dl" | "obs"): ExecutionContext {
  const orgId = rwEnv("ORG_ID");
  const userId = servicePrincipalId(`watcher:${kind}`, process.env.MYTODO_WATCHER_PRINCIPAL_ID);
  if (!orgId || !userId) {
    throw new Error(`the ${kind} watcher has no identity: set MYTODO_ORG_ID and MYTODO_WATCHER_PRINCIPAL_ID (see \`just auth-user\`)`);
  }
  return asService(ExecutionContext.parse({ orgId, userId, actor: `watcher:${kind}`, role: "member", source: "watcher", requestId: `watcher:${kind}` }), `watcher:${kind}`);
}
