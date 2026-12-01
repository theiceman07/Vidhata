import { LayersPanel } from "@/components/domain/layers-panel";
import { Icon } from "@/components/shared/icon";
import { sampleLayersLine, summariseLayers, type LayerRun } from "@/lib/layers";

/**
 * The advocate's view of what each pipeline layer did on this draft, folded under the status strip.
 * An advocate may see the per-layer finding counts; the client's screen never does (it has no such
 * prop, and passes none). The summary line is said from what was recorded: with nothing recorded it
 * says so, and never that layers ran.
 *
 * `sample` is set where the layer results are mock data (never in backend mode): the header then
 * carries a "Sample data" chip and says the layers are shown as ran, not that they ran.
 */
export function ReviewLayers({
  layers,
  clauseCount,
  draft,
  sample = false,
  defaultOpen = false,
}: {
  /** What was recorded of each layer on this draft, or null. */
  layers: readonly LayerRun[] | null;
  clauseCount: number;
  draft: number;
  /** The results are sample (mock) data. */
  sample?: boolean;
  defaultOpen?: boolean;
}) {
  const recorded = layers ? summariseLayers(layers, clauseCount) : null;
  const line = !layers
    ? "Which layers ran is not recorded yet."
    : sample
      ? `${recorded!.ran} of ${layers.length} ran (sample)`
      : recorded!.text;
  return (
    <details open={defaultOpen} className="group border-t border-line bg-paper px-5 py-2 md:px-8">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 rounded-control text-meta text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent [&::-webkit-details-marker]:hidden">
        <Icon name="expand_more" size={18} className="transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        <span className="font-medium">Layers · Draft {draft}</span>
        <span className="text-muted-fg">{sample && layers ? `· ${line}` : line}</span>
        {sample && (
          <span className="rounded-full border border-dashed border-ink/60 bg-surface px-2.5 py-0.5 text-label font-medium text-ink">
            Sample data
          </span>
        )}
      </summary>
      <div className="w-full pb-3 pt-3">
        {sample && layers && (
          <p className="mb-3 text-meta text-ink" data-testid="layers-sample-line">
            {sampleLayersLine(layers, clauseCount)}
          </p>
        )}
        <LayersPanel layers={layers} clauseCount={clauseCount} showFindings showSummary={false} variant="chips" />
      </div>
    </details>
  );
}
