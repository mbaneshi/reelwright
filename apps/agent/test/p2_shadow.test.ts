import { expect, test } from "bun:test";
import { withDb } from "@reelwright/db";
import { shadowStats } from "@reelwright/db/identity";
import { sql } from "drizzle-orm";
import { CALL } from "./fixtures";

// P2 G3 (#369): eve's and the watchers' real context builders carry credentials that the database
// verifies (shadow mode) and that agree with the P1 claims. Exit criterion R1 counts REJECT/MISMATCH.
const hasDb = !!process.env.APP_RLS_DATABASE_URL;

test.skipIf(!hasDb)("eve and the watchers present credentials that verify and match", async () => {
  const { eveContext, watcherContext } = await import("../adapters/context");
  const before = shadowStats();
  const { default: tool } = await import("../agent/tools/write_task");
  await (tool as any).execute({ title: "p2 shadow probe" }, CALL);
  for (const kind of ["dl", "obs"] as const) await withDb(watcherContext(kind), (tx) => tx.execute(sql`select 1`));
  await withDb(eveContext("p2-shadow-test"), (tx) => tx.execute(sql`select 1`));
  const after = shadowStats();
  expect({ ok: after.ok - before.ok, reject: after.reject - before.reject, mismatch: after.mismatch - before.mismatch, noKey: after["no-key"] - before["no-key"] })
    .toEqual({ ok: 4, reject: 0, mismatch: 0, noKey: 0 });
});
