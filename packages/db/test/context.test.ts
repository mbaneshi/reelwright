import { expect, test } from "bun:test";
import { ExecutionContext } from "../context";

const base = { userId: "e83ccf02-2dba-4bd4-ace5-aab1b65651e4", actor: "agent:eve", role: "member", source: "eve", requestId: "r" } as const;

test("accepts the seeded personal org id (not an RFC-versioned uuid)", () => {
  // Regression: z.uuid() rejected this id, so the first live write_task failed closed (#341).
  expect(ExecutionContext.parse({ ...base, orgId: "00000000-0000-0000-0000-000000000001" }).orgId)
    .toBe("00000000-0000-0000-0000-000000000001");
});

test("still refuses malformed ids and actors", () => {
  for (const bad of ["not-a-uuid", "00000000-0000-0000-0000-00000000000", "'; drop table x; --"]) {
    expect(() => ExecutionContext.parse({ ...base, orgId: bad })).toThrow();
  }
  expect(() => ExecutionContext.parse({ ...base, orgId: "00000000-0000-0000-0000-000000000001", actor: "x'); --" })).toThrow();
});
