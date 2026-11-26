"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DocView } from "./doc-view";
import { fmt, gateLabel, stageLabel, statusLabel } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/client";
import { approveStage, kickAdvance, pickCandidate, regenerateStage, saveEdit } from "./preproduction-actions";

type StageRow = {
  key: string; docKind: string; gate: string; settled: boolean; fanout: boolean;
  doc?: { version: number; doc: unknown; selected: number | null; approved: boolean; stale: boolean; flags: string[]; producedBy: { runner: string; backend?: string; prompt?: string } };
};

export function RunView({ run, stages }: { run: { id: string; title: string; stage: string; status: string; error: string | null }; stages: StageRow[] }) {
  const { t } = useI18n();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <div className="space-y-4">
      <Link href="/content/runs" className="text-sm text-muted-foreground hover:underline">{t.common.backArrow} {t.runs.title}</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 flex-1 text-4xl font-medium" dir="auto">{run.title}</h1>
        <Badge>{statusLabel(t, run.status)}</Badge>
        {(run.status === "failed" || run.status === "pending") && <Button size="sm" disabled={pending} onClick={() => { setError(undefined); start(async () => { const r = await kickAdvance(run.id); if (r.error) setError(r.error); }); }}>{run.status === "pending" ? t.run.advance : t.run.retry}</Button>}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {run.error && <pre dir="ltr" className="overflow-x-auto whitespace-pre-wrap rounded-md border border-destructive p-3 text-sm">{run.error}</pre>}
      <ol className="space-y-3">
        {stages.map((s) => <StageCard key={s.key} runId={run.id} s={s} current={run.stage === s.key} />)}
      </ol>
    </div>
  );
}

function StageCard({ runId, s, current }: { runId: string; s: StageRow; current: boolean }) {
  const { t } = useI18n();
  const [pending, start] = useTransition();
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string>();
  const d = s.doc;
  const waiting = current && d && !d.stale && !s.settled;

  // pick/approve return { error } instead of throwing (e.g. "run is busy"); show it in the card.
  const act = (fn: () => Promise<{ error?: string }>) => {
    setError(undefined);
    start(async () => {
      const r = await fn();
      if (r.error) setError(r.error);
    });
  };

  return (
    <li className={`rounded-md border p-3 ${current ? "border-primary" : ""}`}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="font-medium" title={s.key}>{stageLabel(t, s.key)}</span>
        <Badge variant="outline">{gateLabel(t, s.gate)}</Badge>
        {/* version · runner/backend · prompt: identifiers, so they stay LTR inside an RTL line. */}
        {d && <bdi dir="ltr" className="text-xs text-muted-foreground">v{d.version} · {d.producedBy.runner}{d.producedBy.backend ? `/${d.producedBy.backend}` : ""}{d.producedBy.prompt ? ` · ${d.producedBy.prompt}` : ""}</bdi>}
        {d?.stale && <Badge variant="destructive">{t.run.stale}</Badge>}
        {d?.flags.map((f) => <Badge key={f} variant="secondary"><bdi>{f}</bdi></Badge>)}
        {s.settled && <span className="text-sm text-muted-foreground" title={t.run.settled} aria-label={t.run.settled}>✓</span>}
      </div>

      {!d && <p className="text-sm text-muted-foreground">{t.run.notProduced}</p>}
      {d?.doc === null && <p className="text-sm">{t.run.waitingForYou}</p>}

      {d && d.doc !== null && s.fanout && (
        <div className="grid gap-3 md:grid-cols-2">
          {(d.doc as unknown[]).map((c, i) => (
            <div key={i} className={`min-w-0 overflow-x-auto rounded-md border p-3 text-sm ${d.selected === i ? "border-primary" : ""}`}>
              <DocView value={c} />
              {waiting && d.selected === null && (
                <Button size="sm" className="mt-2" disabled={pending} onClick={() => act(() => pickCandidate(runId, s.key, i))}>{t.run.pick}</Button>
              )}
              {d.selected === i && <p className="mt-2 text-xs text-muted-foreground">{t.run.picked}</p>}
            </div>
          ))}
        </div>
      )}
      {d && d.doc !== null && !s.fanout && <div className="min-w-0 overflow-x-auto text-sm"><DocView value={d.doc} /></div>}

      {d && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {waiting && !s.fanout && d.doc !== null && (
            <Button size="sm" disabled={pending} onClick={() => act(() => approveStage(runId, s.key))}>{t.run.approve}</Button>
          )}
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t.run.notePlaceholder} dir="auto"
            className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1 text-sm" aria-label={fmt(t.run.noteAria, { stage: stageLabel(t, s.key) })} />
          <Button size="sm" variant="outline" disabled={pending} onClick={() => act(() => regenerateStage(runId, s.key, note))}>{t.run.regenerate}</Button>
          <Button size="sm" variant="outline" onClick={() => {
            const v = s.fanout && d.doc ? (d.doc as unknown[])[d.selected ?? 0] : d.doc;
            setDraft(JSON.stringify(v ?? {}, null, 2)); setEditing(!editing); setError(undefined);
          }}>{t.run.edit}</Button>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
      {editing && (
        <div className="mt-2 space-y-2">
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={14} dir="ltr"
            className="w-full rounded-md border bg-background p-2 font-mono text-xs" aria-label={fmt(t.run.editAria, { stage: stageLabel(t, s.key) })} />
          <Button size="sm" disabled={pending} onClick={() => start(async () => {
            setError(undefined);
            const r = await saveEdit(runId, s.key, draft);
            if (r.error) setError(r.error); else setEditing(false);
          })}>{t.run.save}</Button>
        </div>
      )}
    </li>
  );
}
