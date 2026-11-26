import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { Run } from "@reelwright/preproduction";
import { formatDate, stageLabel, statusLabel, type Dict, type Locale } from "@/lib/i18n";

const tone: Record<Run["status"], "default" | "secondary" | "destructive" | "outline"> = {
  pending: "outline", running: "secondary", awaiting_approval: "default", failed: "destructive", done: "outline",
};

export function RunsView({ runs, locale, t }: { runs: Run[]; locale: Locale; t: Dict }) {
  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-4xl font-medium">{t.runs.title}</h1>
        <Link href="/content/runs/new"><Button size="sm">{t.runs.newRun}</Button></Link>
      </div>
      {runs.length === 0 ? (
        <p className="text-muted-foreground">{t.runs.empty}</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {runs.map((r) => (
            <li key={r.id}>
              <Link href={`/content/runs/${r.id}`} className="flex items-center gap-3 px-3 py-2 hover:bg-muted">
                <span className="min-w-0 flex-1 truncate" dir="auto">{r.title}</span>
                <span className="text-sm text-muted-foreground">{stageLabel(t, r.stage)}</span>
                <Badge variant={tone[r.status]}>{statusLabel(t, r.status)}</Badge>
                <span className="text-xs text-muted-foreground tabular-nums">{formatDate(locale, r.updatedAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
