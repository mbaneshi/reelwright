import { NextResponse, type NextRequest } from "next/server";
import { supabaseAuthForProxy } from "@/lib/auth/supabase";

// Session refresh + an optimistic gate (P1.4, #347). Next's own guidance: Proxy is not an authorization
// layer — every page, server action and route handler still resolves its ExecutionContext itself
// (src/lib/auth/context.ts). This keeps tokens fresh, sends signed-out page requests to /sign-in, and
// is the only gate on the /eve/v1 rewrite (a passthrough to eve with no handler of its own; eve's
// session ACL is P2.4).
export async function proxy(request: NextRequest) {
  const { client, response } = supabaseAuthForProxy(request, () => NextResponse.next({ request }));
  const { data } = await client.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub) && !(data?.claims as { app_metadata?: { service_principal?: boolean } })?.app_metadata?.service_principal;
  const path = request.nextUrl.pathname;

  if (path === "/sign-in") return response();
  if (!signedIn) {
    if (path.startsWith("/api/") || path.startsWith("/eve/")) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    return NextResponse.redirect(new URL("/sign-in", request.url));
  }
  return response();
}

export const config = {
  // Everything except Next's static assets and the favicon.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
