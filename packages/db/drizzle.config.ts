import { defineConfig } from "drizzle-kit";

// One schema file per domain, under domains/<name>/schema.ts.
// Adding a new domain later is just: add the folder + schema.ts — this glob
// picks it up with no other config change.
export default defineConfig({
  schema: "./domains/*/schema.ts",
  out: "./migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
});
