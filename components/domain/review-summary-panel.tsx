import { Icon } from "@/components/shared/icon";
import { cn } from "@/lib/utils";
import {
  caveatLine,
  completenessLine,
  findingsLine,
  FOR_ADVOCATE_REVIEW_LABEL,
  gateLine,
  isCleanSummary,
  layersHeadline,
  rulesLine,
  STATUS_LABEL,
  triageLine,
  type ReviewSummary,
  type SummaryLayer,
} from "@/lib/reviewSummary";

/**
 * The advocate's summary of what the review did on this draft: the six layers as status chips, then
 * four rows (findings, triage, rules, gates and completeness). Folded under the status strip.
 *
 * A layer is green only when it concluded; the rules layer also needs verified rules (review_status complete)
 * and the citation gate needs the statute database, so a stub corpus draws it amber with a note on the chip.
 * Assessed concludes the asymmetry layer only. Partial, deferred and failed read amber-side; assessed on any
 * other layer, not assessed, not run and an unrecognised status read neutral. It starts open only for the clean state (rules verified, completeness checked, every layer
 * green); everything else starts folded, with the notices joined on one line in the header. It never says
 * a draft has "no issues": with unverified rules and no findings it says nothing was checked.
 *
 * Backend mode: no summary is read (the route is not called), so the panel says it is not recorded yet.
 */
export function ReviewSummaryPanel({
  summary,
  clauseCount,
  draft,
}: {
  /** What was recorded, or null. */
  summary: ReviewSummary | null;
  clauseCount: number;
  draft: number;
}) {
  if (!summary) {
    return (
      <div className="border-t border-line bg-paper px-5 py-2 text-meta text-muted-fg md:px-8" data-testid="review-summary-empty">
        <span className="font-medium text-ink">Review summary · Draft {draft}</span> · Not recorded yet, so nothing is
        claimed about which checks ran.
      </div>
    );
  }

  const notices = caveatLine(summary);
  const warn = !isCleanSummary(summary);

  return (
    <details open={isCleanSummary(summary)} className="group border-t border-line bg-paper px-5 py-2 md:px-8" data-testid="review-summary">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 rounded-control text-meta text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent [&::-webkit-details-marker]:hidden">
        <Icon name="expand_more" size={18} className="transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        <span className="font-medium">Review summary · Draft {draft}</span>
        <span className="text-muted-fg">{layersHeadline(summary, clauseCount)}</span>
        {summary.mode === "advocate_review" && (
          <span className="rounded-full border border-dashed border-ink/60 bg-surface px-2.5 py-0.5 text-label font-medium text-ink">
            {FOR_ADVOCATE_REVIEW_LABEL}
          </span>
        )}
        {warn && (
          <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-label font-medium text-ink">
            Not fully checked
          </span>
        )}
        {notices && (
          <span className="basis-full pl-6 text-meta text-ink" data-testid="review-summary-caveats">
            {notices}
          </span>
        )}
      </summary>
      <div className="w-full space-y-3 pb-3 pt-3">
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="review-summary-layers">
          {summary.layers.map((layer) => (
            <LayerChip key={layer.key} layer={layer} />
          ))}
        </ol>
        <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-meta">
          <Row term="Findings" detail={findingsLine(summary)} />
          <Row term="Triage" detail={triageLine(summary)} />
          <Row term="Rules" detail={rulesLine(summary)} />
          <Row term="Gates" detail={`${gateLine(summary.gate)} · ${completenessLine(summary)}`} />
        </dl>
      </div>
    </details>
  );
}

function LayerChip({ layer }: { layer: SummaryLayer }) {
  const label = STATUS_LABEL[layer.status];
  return (
    <li
      data-layer={layer.key}
      data-status={layer.status}
      data-tone={layer.tone}
      title={`${layer.label}: ${label}${layer.note ? `. ${layer.note}` : ""}`}
      className={cn(
        "flex min-w-0 items-center gap-2 border bg-surface px-3 py-1.5 text-meta text-ink",
        layer.note ? "flex-wrap rounded-2xl" : "rounded-full",
        layer.tone === "caution" ? "border-dashed border-ink/60" : "border-line",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
          layer.tone === "done" && "bg-done text-white",
          layer.tone === "caution" && "border border-ink/60 text-ink",
          layer.tone === "neutral" && "border border-line text-muted-fg",
        )}
      >
        <Icon name={layer.tone === "done" ? "check" : layer.tone === "caution" ? "warning" : "remove"} size={16} />
      </span>
      <span className="min-w-0 flex-1 truncate">{layer.label}</span>
      <span className="shrink-0 text-label text-muted-fg">{label}</span>
      {layer.findings !== undefined && (
        <span className="shrink-0 text-label tabular-nums text-muted-fg">
          <span aria-hidden>{layer.findings}</span>
          <span className="sr-only">
            {layer.findings} {layer.findings === 1 ? "finding" : "findings"}
          </span>
        </span>
      )}
      {layer.note && (
        <span className="basis-full pl-7 text-label text-ink" data-testid="layer-note">
          {layer.note}
        </span>
      )}
    </li>
  );
}

function Row({ term, detail }: { term: string; detail: string }) {
  return (
    <div className="contents">
      <dt className="text-label text-muted-fg">{term}</dt>
      <dd className="min-w-0 text-ink">{detail}</dd>
    </div>
  );
}
