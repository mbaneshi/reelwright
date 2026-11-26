import type { en } from "./en";

// The dictionary shape, derived from the English reference (#391). fa.ts is annotated with it, so
// TypeScript rejects a missing or extra key in Persian.
export type Dict = typeof en;
