import { afterAll } from "bun:test";
import { initFixtures, teardownFixtures } from "./fixtures";

// Preloaded via bunfig.toml. Bun runs every test file in one process with a shared module cache, so
// pools are shared too: a file that ends one in its own afterAll breaks every file after it (#183).
// A top-level afterAll in a preload runs once, after all files — the only safe place to end them.
// The DB fixtures (fixtures.ts) are set up once here, before any file runs (P1.6, #366).
await initFixtures();

afterAll(async () => {
  await teardownFixtures();
  await (await import("@reelwright/db")).endWithDb(); // the app_rls pool used by withDb
});
