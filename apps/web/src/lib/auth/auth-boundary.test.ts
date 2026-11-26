import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

// P1.4 (#347) static guards over apps/web: every entry point resolves its own verified context, the
// identity code reads no request input, and the auth client is never a data client.
const web = join(import.meta.dir, "../../..");
const src = join(web, "src");
const walk = (d: string, out: string[] = []): string[] => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p, out); else if (/\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n)) out.push(p);
  }
  return out;
};
const files = walk(src);
const rel = (p: string) => relative(web, p);
const read = (p: string) => readFileSync(p, "utf8");

// The body of every `export async function name(...) {` — from its opening brace to the first statement.
function exportedFunctionsFirstStatement(s: string): { name: string; first: string }[] {
  const out: { name: string; first: string }[] = [];
  for (const m of s.matchAll(/export (?:default )?async function (\w*)\s*\(/g)) {
    let i = s.indexOf("(", m.index!), depth = 0;
    for (; i < s.length; i++) { if (s[i] === "(") depth++; else if (s[i] === ")" && --depth === 0) break; }
    // first "{" at type-depth 0 after the params opens the body (return types may contain { … } inside <>)
    let angle = 0, j = i + 1;
    for (; j < s.length; j++) { const c = s[j]; if (c === "<") angle++; else if (c === ">") angle--; else if (c === "{" && angle === 0) break; }
    const body = s.slice(j + 1).replace(/^\s*(\/\/[^\n]*\n\s*)*/, "");
    out.push({ name: m[1] || "default", first: body.split("\n")[0]!.trim() });
  }
  return out;
}

const SESSIONLESS_ACTIONS = ["src/app/sign-in/actions.ts"]; // signIn / signOut run before a session exists

describe("every web entry point verifies the session itself", () => {
  test("every server action starts with requireExecutionContext()", () => {
    const actionFiles = files.filter((f) => /^\s*["']use server["']/m.test(read(f)) && !SESSIONLESS_ACTIONS.includes(rel(f)));
    expect(actionFiles.length).toBeGreaterThan(0);
    const bad = actionFiles.flatMap((f) => exportedFunctionsFirstStatement(read(f))
      .filter((x) => !/^(const ctx = )?await requireExecutionContext\(\);$/.test(x.first)).map((x) => `${rel(f)}#${x.name}: ${x.first}`));
    expect(bad).toEqual([]);
  });

  test("every route handler starts with routeContext()", () => {
    const routes = files.filter((f) => /\/route\.ts$/.test(f));
    expect(routes.length).toBeGreaterThan(0);
    const bad = routes.flatMap((f) => exportedFunctionsFirstStatement(read(f))
      .filter((x) => x.first !== "const auth = await routeContext();" && x.first !== "const r = await routeContext();")
      .map((x) => `${rel(f)}#${x.name}: ${x.first}`));
    expect(bad).toEqual([]);
  });

  test("every page except /sign-in starts with requirePageContext()", () => {
    const pages = files.filter((f) => /\/page\.tsx$/.test(f) && !rel(f).startsWith("src/app/sign-in/"));
    const bad = pages.flatMap((f) => exportedFunctionsFirstStatement(read(f))
      .filter((x) => !/^(const ctx = )?await requirePageContext\(\);$/.test(x.first)).map((x) => `${rel(f)}: ${x.first}`));
    expect(pages.length).toBeGreaterThan(0);
    expect(bad).toEqual([]);
  });

  test("proxy.ts gates /api and /eve when signed out", () => {
    const proxy = read(join(src, "proxy.ts"));
    expect(proxy).toMatch(/path\.startsWith\("\/api\/"\) \|\| path\.startsWith\("\/eve\/"\)/);
    expect(proxy).toMatch(/status: 401/);
  });
});

describe("identity comes only from the verified session", () => {
  test("the context resolver reads no request input", () => {
    const ctx = read(join(src, "lib/auth/context.ts")).replace(/\/\/[^\n]*/g, "");
    for (const banned of [/\bheaders\(/, /searchParams/, /\brequest\b/, /formData/, /\bparams\b/, /getSession\(/, /\bbody\b/]) {
      expect(`${banned}: ${banned.test(ctx)}`).toBe(`${banned}: false`);
    }
    expect(ctx).toMatch(/auth\.getClaims\(\)/);
  });

  test("the Supabase client in apps/web is auth-only — never a data client", () => {
    const supa = files.filter((f) => /@supabase\/(ssr|supabase-js)/.test(read(f))).map(rel).sort();
    expect(supa).toEqual(["src/lib/auth/supabase.ts"]); // the dead anon client went in P1.5 (#357)
    const auth = read(join(src, "lib/auth/supabase.ts")).replace(/\/\/[^\n]*/g, "");
    expect(auth).not.toMatch(/\.(from|rpc|schema)\(/);
  });

  test("the session cookie is httpOnly on every client the app creates", () => {
    const auth = read(join(src, "lib/auth/supabase.ts"));
    expect(auth).toMatch(/cookieOptions = \{ httpOnly: true/);
    expect((auth.match(/createServerClient\(/g) ?? []).length).toBe((auth.match(/^\s*cookieOptions,$/gm) ?? []).length);
  });

  test("nothing in apps/web can see the admin credential or the admin client", () => {
    const bad = files.filter((f) => /ADMIN_DATABASE_URL|@reelwright\/db\/admin|service_role|SERVICE_ROLE_KEY/.test(read(f))).map(rel);
    expect(bad).toEqual([]);
  });

  // P1.6 (#366): service principals (eve, worker, watcher) are agent/worker identities. A web request
  // acts only as the signed-in human — it must never pick up a service identity from configuration.
  test("nothing in apps/web acts as a service principal", () => {
    const bad = files.filter((f) => /MYTODO_\w*PRINCIPAL_ID|MYTODO_ORG_ID|eveContext|watcherContext|workerContext/.test(read(f))).map(rel);
    expect(bad).toEqual([]);
  });
});
