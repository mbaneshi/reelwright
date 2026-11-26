import type { Runner } from "../types";

/** A stage a person writes or picks in the dashboard: produce a placeholder and wait. */
export const humanRunner: Runner = {
  async produce() {
    return { raw: null, producedBy: { runner: "human" } };
  },
};
