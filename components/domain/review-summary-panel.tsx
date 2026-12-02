import { Icon } from "@/components/shared/icon";
import { LayersPanel } from "@/components/domain/layers-panel";
import { sampleLayersLine, summariseLayers } from "@/lib/layers";
import {
  caveatLine,
  completenessLine,
  findingsLine,
  gatesLine,
  rulesLine,
  triageLine,
  type ReviewSummary,
} from "@/lib/reviewSummary";

/**
 * The advocate's summary of what the review did on this draft: the seven layers as status chips, then
 * gate counts, triage, completeness and rules. Folded under the status strip like the layers list it replaces.
 *
 * It starts folded unless it is a live review where every layer ran and completeness was checked: sample
 * output, a skipped or failed layer, or completeness not checked all start folded. Folded, the header alone
 * carries the notices, joined on one line. Rules count as verified only when the summary carries an
 * advocate-verified `true`, so until then every review shows the unverified notice and the chip. It never
 * says a draft has "no issues": it counts findings recorded by the layers that ran, and says plainly what
 * was not checked.
 *
 * Sample output is labelled only when the summary itself says so (a stub reply). Mock mode does not add
 * the label on its own: a mock live case reads as live. The draft number is the page's own (`draft`), not
 * one carried by the reply, so it always matches the contract page.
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
  const isSample = summary.stub;
  const layerSummary = summariseLayers(summary.layers, clauseCount);
  // "All 7 layers ran" is the clean state: it is said only when the rules are advocate-verified.
  const headline = isSample
    ? sampleLayersLine(summary.layers, clauseCount)
    : layerSummary.allRan && summary.rules !== "verified"
      ? layerSummary.text.replace("All 7 layers ran", "7 of 7 layers ran")
      : layerSummary.text;
  const warn = summary.rules === "unverified" || summary.completeness === "not_checked";
  const startOpen = !isSample && layerSummary.allRan && summary.completeness !== "not_checked";

  return (
    <details open={startOpen} className="group border-t border-line bg-paper px-5 py-2 md:px-8" data-testid="review-summary">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 rounded-control text-meta text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent [&::-webkit-details-marker]:hidden">
        <Icon name="expand_more" size={18} className="transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        <span className="font-medium">Review summary · Draft {draft}</span>
        <span className="text-muted-fg">{headline}</span>
        {isSample && (
          <span className="rounded-full border border-dashed border-ink/60 bg-surface px-2.5 py-0.5 text-label font-medium text-ink">
            Sample output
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
        <LayersPanel layers={summary.layers} clauseCount={clauseCount} showFindings showSummary={false} variant="chips" />
        <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-meta">
          <Row term="Findings" detail={findingsLine(summary)} />
          <Row term="Triage" detail={triageLine(summary)} />
          <Row term="Rules" detail={rulesLine(summary.rules)} />
          <Row term="Gates" detail={`${gatesLine(summary.gates)} · ${completenessLine(summary.completeness)}`} />
        </dl>
      </div>
    </details>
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
