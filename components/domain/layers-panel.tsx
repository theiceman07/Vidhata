import { Icon } from "@/components/shared/icon";
import { Tick } from "@/components/shared/tick";
import { cn } from "@/lib/utils";
import { LAYER_DISPLAY_NAMES } from "@/lib/layerNames";
import { LAYER_STATUS_LABEL, layerNote, summariseLayers, type LayerRun } from "@/lib/layers";

/**
 * The pipeline's layers 0 to 6, each with what is recorded of it: ran, skipped, failed or not run.
 *
 * Nothing here is assumed. "All 7 layers ran" is said only when all seven are recorded as having
 * run and the draft has clauses (summariseLayers); otherwise the sentence counts what did not. A
 * skipped layer shows its recorded reason; a failed layer shows a fixed message and never a recorded
 * error (layerNote), and a finding count only when `showFindings` is set
 * and the layer gave one: a client's screen leaves it off, because which layer raised a finding is
 * the pipeline's machinery and a client is never told it.
 */
export function LayersPanel({
  layers,
  clauseCount,
  showFindings = false,
  showSummary = true,
  variant = "list",
  className,
}: {
  /** What was recorded, or null when nothing was. */
  layers: readonly LayerRun[] | null;
  /** Clauses in the draft the layers were run on. */
  clauseCount: number;
  showFindings?: boolean;
  /** The sentence above the list. Off where the page already says it. */
  showSummary?: boolean;
  /** "chips": a compact grid of short names, four to a row. The default is the full list. */
  variant?: "list" | "chips";
  className?: string;
}) {
  if (!layers) {
    return (
      <p className={cn("text-meta text-muted-fg", className)}>
        Which layers ran on this draft is not recorded yet.
      </p>
    );
  }
  const summary = summariseLayers(layers, clauseCount);
  if (variant === "chips") {
    return (
      <div className={className}>
        {showSummary && (
          <p className="text-meta text-ink" data-testid="layers-summary">
            {summary.text}
          </p>
        )}
        <ol className={cn(showSummary && "mt-3", "grid grid-cols-2 gap-2 sm:grid-cols-4")}>
          {layers.map((l) => (
            <li
              key={l.layer}
              data-layer={l.layer}
              data-status={l.status}
              title={`Layer ${l.layer}: ${LAYER_STATUS_LABEL[l.status]}`}
              className="flex min-w-0 items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-meta text-ink"
            >
              <StatusMark status={l.status} />
              <span className="min-w-0 flex-1 truncate">{LAYER_DISPLAY_NAMES[l.name]}</span>
              {l.status === "ran" ? (
                <span className="sr-only">{LAYER_STATUS_LABEL[l.status]}</span>
              ) : (
                <span className="shrink-0 text-label text-muted-fg">{LAYER_STATUS_LABEL[l.status]}</span>
              )}
              {showFindings && l.findings !== undefined && (
                <span className="shrink-0 text-label tabular-nums text-muted-fg">
                  <span aria-hidden>{l.findings}</span>
                  <span className="sr-only">
                    {l.findings} {l.findings === 1 ? "finding" : "findings"}
                  </span>
                </span>
              )}
            </li>
          ))}
        </ol>
        {layers.some((l) => layerNote(l)) && (
          <ul className="mt-2 space-y-0.5">
            {layers.map((l) =>
              layerNote(l) ? (
                <li key={l.layer} data-layer-note className="text-label text-muted-fg">
                  {LAYER_DISPLAY_NAMES[l.name]}: {layerNote(l)}
                </li>
              ) : null,
            )}
          </ul>
        )}
      </div>
    );
  }
  return (
    <div className={className}>
      {showSummary && (
        <p className="text-meta text-ink" data-testid="layers-summary">
          {summary.text}
        </p>
      )}
      <ol className={cn(showSummary && "mt-3", "divide-y divide-line rounded-control bg-surface")}>
        {layers.map((l) => (
          <li
            key={l.layer}
            data-layer={l.layer}
            data-status={l.status}
            className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-3 py-2"
          >
            <span className="w-14 shrink-0 text-label tabular-nums text-muted-fg">Layer {l.layer}</span>
            <span className="min-w-0 flex-1 font-mono text-meta text-ink">{l.name}</span>
            <span className="inline-flex shrink-0 items-center gap-1.5 text-meta text-ink">
              <StatusMark status={l.status} />
              {LAYER_STATUS_LABEL[l.status]}
            </span>
            {showFindings && l.findings !== undefined && (
              <span className="w-24 shrink-0 text-right text-meta tabular-nums text-muted-fg">
                {l.findings} {l.findings === 1 ? "finding" : "findings"}
              </span>
            )}
            {layerNote(l) && (
              <p data-layer-note className="basis-full pl-[4.25rem] text-label text-muted-fg">
                {layerNote(l)}
              </p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function StatusMark({ status }: { status: LayerRun["status"] }) {
  if (status === "ran") return <Tick state="done" size="sm" />;
  if (status === "failed") return <Icon name="error" size={18} className="text-blocked" />;
  return <Tick state={status === "skipped" ? "na" : "ahead"} size="sm" />;
}
