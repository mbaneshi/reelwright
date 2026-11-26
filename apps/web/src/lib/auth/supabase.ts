import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { NextRequest, NextResponse } from "next/server";

// The Supabase Auth (GoTrue) client — sessions only (P1.4, #347). This module talks to the auth API on
// the loopback gateway with the public anon key; it must never be used for data access: no .from(),
// .rpc() or .schema() (enforced by src/lib/auth/auth-boundary.test.ts). Application data goes through
// withDb(ctx) as app_rls; identity for that ctx comes from getExecutionContext().

const url = () => {
  const u = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!u) throw new Error("NEXT_PUBLIC_SUPABASE_URL is not set");
  return u;
};
const anonKey = () => {
  const k = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!k) throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY is not set");
  return k;
};

// The session cookie is httpOnly: nothing in the browser reads it — apps/web has no browser-side Supabase
// client — so page script (and any XSS) can't lift the token. @supabase/ssr's default is readable.
const cookieOptions = { httpOnly: true, sameSite: "lax", path: "/" } as const;

/** For server components, server actions and route handlers (cookies via next/headers). */
export async function supabaseAuth() {
  const store = await cookies();
  return createServerClient(url(), anonKey(), {
    cookieOptions,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        // Server components can't set cookies; proxy.ts refreshes them instead. Actions and routes can.
        try { for (const { name, value, options } of list) store.set(name, value, options); } catch {}
      },
    },
  });
}

/** For src/proxy.ts: reads the request's cookies and writes refreshed ones onto the response. */
export function supabaseAuthForProxy(request: NextRequest, response: () => NextResponse) {
  let res = response();
  const client = createServerClient(url(), anonKey(), {
    cookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        res = response();
        for (const { name, value, options } of list) res.cookies.set(name, value, options);
      },
    },
  });
  return { client, response: () => res };
}
