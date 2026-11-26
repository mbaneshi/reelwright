// A framed platform tool (spec §5.3). Browsers don't expose frame-load errors, so the
// "open in new tab" link is the fallback, always visible.
export function EmbedView({ label, url }: { label: string; url: string }) {
  return (
    <div className="flex h-[calc(100dvh-7rem)] flex-col gap-3 md:h-[calc(100dvh-4rem)]">
      <div className="flex items-center justify-between">
        <div className="flex flex-col gap-2">
          <span className="brand-pill">Platform</span>
          <h1 className="text-4xl font-medium">{label}</h1>
        </div>
        <a href={url} target="_blank" rel="noreferrer" className="text-sm text-accent hover:underline">
          Open in new tab ↗
        </a>
      </div>
      <iframe src={url} title={label} className="min-h-0 w-full flex-1 rounded-md border border-border bg-background" />
    </div>
  );
}
