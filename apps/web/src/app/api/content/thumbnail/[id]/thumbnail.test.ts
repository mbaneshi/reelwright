import { expect, test } from "bun:test";
import { thumbnailResponse } from "./thumbnail";

test("ids that aren't asset UUIDs are refused before touching the filesystem", async () => {
  for (const id of ["../../.ssh/id_rsa", "..%2F..%2Fetc%2Fpasswd", "", "abc", "0403436b-a1b6-4799-95e3-97da62bd8f64/../x"]) {
    expect((await thumbnailResponse(id)).status).toBe(404);
  }
});

test("a well-formed id with no thumbnail is a 404, not an error", async () => {
  expect((await thumbnailResponse("00000000-0000-4000-8000-000000000000")).status).toBe(404);
});
