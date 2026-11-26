// The sidebar's two groups, Vercel-style: departments (Workspace) and tools (Platform).
export type RegistryEntry = { domainKey: string; label: string; kind: string; embedUrl: string | null };

export function splitRegistry<T extends RegistryEntry>(rows: T[]): { workspace: T[]; platform: T[] } {
  return {
    workspace: rows.filter((r) => r.kind === "domain"),
    platform: rows.filter((r) => r.kind === "page" || r.kind === "embed"),
  };
}
