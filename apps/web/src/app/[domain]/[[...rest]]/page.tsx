import { notFound } from "next/navigation";
import Link from "next/link";
import { getDomainEntry } from "@/lib/data/registry";
import { listOpenTasks } from "@/lib/data/tasks";
import { conversationMessages, getConversation, recentConversations } from "@/lib/data/chat";
import { listRecordings, loadArtifact } from "@/lib/data/content";
import { getTemplate, listTemplates } from "@/lib/data/templates";
import { NewTaskForm } from "./new-task-form";
import { TaskRow } from "./task-row";
import { ChatView } from "./chat-view";
import { isConversationId, toMsg } from "./chat-state";
import { RunObsButton } from "./run-obs-button";
import { TemplatesView } from "./templates-view";
import { TemplateForm } from "./template-form";
import { RlsStore, listRecipes, stageView } from "@reelwright/preproduction";
import { RunsView } from "./runs-view";
import { NewRunForm } from "./new-run-form";
import { RunView } from "./run-view";
import { AutoRefresh } from "./auto-refresh";
import { DatabaseView } from "./database-view";
import { SpendView } from "./spend-view";
import { EmbedView } from "./embed-view";
import { requirePageContext } from "@/lib/auth/context";
import { domainLabel, fmt, formatDate, formatNumber, type Dict, type Locale } from "@/lib/i18n";
import { getI18n } from "@/lib/i18n/server";

// Every read below goes through the data layer (src/lib/data) with this request's verified context:
// withDb as app_rls, under RLS (P1.5, #357). No org constant, no org filter — what another org owns
// simply isn't there, so it 404s exactly like something that doesn't exist.
//
// One dynamic route for every domain (RFC #12) — not a folder per domain.
// The registry says what exists; only "tasks" has a real renderer today.
// Everything else in domain_registry is visible in the sidebar but not yet
// wired to content, which is an honest state, not a bug. "rest" is the
// catch-all after the domain segment — content/<id> uses it for detail
// views; other domains ignore it for now.
export default async function DomainPage({
  params,
  searchParams,
}: {
  params: Promise<{ domain: string; rest?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requirePageContext();
  const { domain, rest } = await params;
  const { locale, t } = await getI18n();

  // The read-only data browser (#247, spec §6). A platform page with no schema of its own: it's
  // routed before the registry lookup so it works whether or not the `database` registry row
  // (seeded by PR B, #246) exists yet.
  if (domain === "database") {
    return <DatabaseView ctx={ctx} rest={rest ?? []} searchParams={await searchParams} />;
  }

  // The Spend section (#266): like /database, routed before the registry lookup so it works before
  // its `spend` registry row (migration 0013) is applied.
  if (domain === "spend") {
    return <SpendView locale={locale} t={t} />;
  }

  const entry = await getDomainEntry(ctx, domain);

  if (!entry) notFound();
  const label = domainLabel(locale, t, entry.domainKey, entry.label);

  if (entry.kind === "embed") {
    if (!entry.embedUrl) notFound();
    return <EmbedView label={label} url={entry.embedUrl} />;
  }

  if (domain === "tasks") {
    const rows = await listOpenTasks(ctx);

    return (
      <div>
        <h1 className="mb-4 text-4xl font-medium">{label}</h1>
        <NewTaskForm />
        {rows.length === 0 ? (
          <p className="text-muted-foreground">{t.tasks.empty}</p>
        ) : (
          <div className="space-y-2">
            {rows.map((t) => (
              <TaskRow key={t.id} id={t.id} title={t.title} notes={t.notes} status={t.status} />
            ))}
          </div>
        )}
      </div>
    );
  }

  if (domain === "chat") {
    // /chat → the latest conversation (any backend); /chat/<id> → that one; /chat/new[?mode=eve] →
    // a fresh chat (#265). The history list is the 60 most recent, filtered per backend client-side.
    const seg = rest?.[0];
    if ((rest?.length ?? 0) > 1 || (seg && seg !== "new" && !isConversationId(seg))) notFound();
    const sp = await searchParams;
    const newMode = sp.mode === "eve" ? "eve" : "direct";

    const recent = await recentConversations(ctx, 60);

    let convo: Awaited<ReturnType<typeof getConversation>> | undefined;
    if (seg && seg !== "new") {
      convo = await getConversation(ctx, seg);
      if (!convo) notFound();
    } else if (!seg && recent[0]) {
      convo = await getConversation(ctx, recent[0].id);
    }

    const rows = convo ? await conversationMessages(ctx, convo.id) : [];

    const when = { format: (d: Date) => formatDate(locale, d, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) };
    return (
      <ChatView
        conversations={recent.map((c) => ({
          id: c.id,
          mode: c.mode,
          title: c.title?.trim() || t.common.untitled,
          when: when.format(c.updatedAt),
        }))}
        open={
          convo
            ? {
                mode: convo.mode,
                conversationId: convo.id,
                // eve's durable session (Backend B); the claude CLI's resume id stays server-side.
                sessionId: convo.mode === "eve" ? convo.agentSessionId ?? undefined : undefined,
                history: rows.flatMap((m) => toMsg(m.role, m.content) ?? []),
              }
            : null
        }
        openKey={convo?.id ?? `new:${newMode}`}
        newMode={newMode}
      />
    );
  }

  if (domain === "content") {
    if (rest?.[0] === "runs") {
      const store = new RlsStore(ctx);
      if (rest[1] === "new") {
        // /content/runs/new[/<recipe>]: pick the recipe by path; an unknown key is a 404.
        const recipes = listRecipes();
        const recipe = recipes.find((r) => r.key === (rest[2] ?? "instagram_set"));
        if (!recipe) notFound();
        return <NewRunForm recipe={recipe} recipes={recipes} t={t} />;
      }
      if (rest[1]) {
        const v = await stageView(rest[1], { store }).catch(() => undefined);
        if (!v) notFound();
        return (
          <>
            <AutoRefresh active={v.run.status === "running" || v.run.status === "pending"} />
            <RunView
              run={{ id: v.run.id, title: v.run.title, stage: v.run.stage, status: v.run.status, error: v.run.error }}
              stages={v.stages.map((s) => ({
                key: s.stage.key, docKind: s.stage.docKind, gate: s.gate, settled: s.settled, fanout: Boolean(s.stage.fanout),
                doc: s.doc && { version: s.doc.version, doc: s.doc.doc, selected: s.doc.selected, approved: s.doc.approved, stale: s.doc.stale, flags: s.doc.flags, producedBy: s.doc.producedBy },
              }))}
            />
          </>
        );
      }
      return <RunsView runs={await store.listRuns()} locale={locale} t={t} />;
    }

    if (rest?.[0] === "templates") {
      if (rest[1] === "new") {
        return <TemplateForm mode="create" />;
      }
      if (rest[1]) {
        const template = await getTemplate(ctx, rest[1]);
        if (!template) notFound();
        // The form works in TemplateInput terms, where a missing description is undefined, not null.
        return <TemplateForm mode="edit" template={{ ...template, description: template.description ?? undefined }} />;
      }
      return <TemplatesView templates={await listTemplates(ctx)} />;
    }

    const detailId = rest?.[0];

    if (detailId) {
      const row = await loadArtifact(ctx, detailId);
      if (!row) notFound();

      const p = describeRecording(row.payload, locale, t);
      return (
        <div>
          <Link href="/content" className="text-sm text-muted-foreground hover:underline">
            {t.common.backArrow} {t.content.back}
          </Link>
          <h1 className="mb-4 mt-2 text-4xl font-medium" dir="auto">{p.filename}</h1>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/api/content/thumbnail/${row.id}`}
            alt=""
            className="mb-4 w-full max-w-xl rounded-md border"
          />
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted-foreground">{t.content.duration}</dt>
            <dd>{p.duration}</dd>
            <dt className="text-muted-foreground">{t.content.resolution}</dt>
            <dd><bdi>{p.resolution}</bdi></dd>
            <dt className="text-muted-foreground">{t.content.scene}</dt>
            <dd dir="auto">{p.sceneName}</dd>
            <dt className="text-muted-foreground">{t.content.sceneCollection}</dt>
            <dd dir="auto">{p.sceneCollection}</dd>
            <dt className="text-muted-foreground">{t.content.recorded}</dt>
            <dd>{formatDate(locale, row.createdAt)}</dd>
            <dt className="text-muted-foreground">{t.content.status}</dt>
            <dd><bdi>{(row.payload as { status?: string } | null)?.status ?? "ok"}</bdi></dd>
            <dt className="text-muted-foreground">{t.content.path}</dt>
            <dd className="break-all" dir="ltr">{p.path}</dd>
          </dl>
          <details className="mt-4">
            <summary className="cursor-pointer text-sm text-muted-foreground">{t.content.rawPayload}</summary>
            <pre dir="ltr" className="mt-2 overflow-x-auto rounded-md border bg-muted p-3 text-xs">
              {JSON.stringify(row.payload, null, 2)}
            </pre>
          </details>
        </div>
      );
    }

    const rows = await listRecordings(ctx);

    return (
      <div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-4xl font-medium">{label}</h1>
          <div className="flex items-center gap-3">
            <Link href="/content/runs" className="text-sm hover:underline">{t.content.runs}</Link>
            <RunObsButton />
          </div>
        </div>
        {rows.length === 0 ? (
          <p className="text-muted-foreground">{t.content.empty}</p>
        ) : (
          <div className="space-y-2">
            {rows.map((r) => {
              const p = describeRecording(r.payload, locale, t);
              return (
                <Link
                  key={r.id}
                  href={`/content/${r.id}`}
                  className="flex items-center gap-3 rounded-md border p-3 hover:bg-muted"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/content/thumbnail/${r.id}`}
                    alt=""
                    className="h-14 w-24 shrink-0 rounded bg-muted object-cover"
                  />
                  <div className="min-w-0">
                    <div className="truncate font-medium"><bdi>{p.filename}</bdi></div>
                    <div className="text-sm text-muted-foreground">
                      {p.duration} · <bdi>{p.resolution}</bdi> · {fmt(t.content.sceneInline, { name: p.sceneName })} ·{" "}
                      {fmt(t.content.collectionInline, { name: p.sceneCollection })} · {formatDate(locale, r.createdAt)}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-4xl font-medium">{label}</h1>
      <p className="text-muted-foreground">{t.domain.notBuilt}</p>
    </div>
  );
}

// Shared by the content list and detail views — one place that knows the
// obs_recording payload shape, so the two views can't quietly drift apart.
function describeRecording(payload: unknown, locale: Locale, t: Dict) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const p = payload as any;
  const videoStream = p.ffprobe?.streams?.find((s: { codec_type: string }) => s.codec_type === "video");
  return {
    filename: p.path?.split("/").pop() ?? t.common.unknown,
    path: p.path ?? "?",
    duration: p.ffprobe?.format?.duration
      ? fmt(t.content.seconds, { n: formatNumber(locale, Number(p.ffprobe.format.duration), { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })
      : t.common.unknown,
    resolution: videoStream ? `${videoStream.width}x${videoStream.height}` : "?",
    sceneName: p.sceneName ?? t.common.unknown,
    sceneCollection: p.sceneCollection ?? t.common.unknown,
  };
}
