import { notFound } from "next/navigation";
import { LayersPanel } from "@/components/domain/layers-panel";
import { devPagesEnabled } from "@/lib/devOnly";
import { LAYER_CASES } from "@/lib/mock/layers.mock";

/**
 * Development-only: the Layers panel for each case it must draw truthfully. The lists are the mock
 * in lib/mock/layers.mock.ts, shaped like `layers: [{ layer, name, status, findings?, ms?, reason? }]`.
 * Counts are shown here as an advocate would see them; a client's screen leaves them off.
 */
export default function LayersCasesPage() {
  // Also checked here, not only in app/dev/layout.tsx: development only.
  if (!devPagesEnabled()) notFound();
  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-8">
      <p className="text-meta text-muted-fg">Development only. Mock layer results, drawn by LayersPanel.</p>
      <h1 className="mt-1 font-display text-h2 text-ink">Layers panel states</h1>
      <div className="mt-6 grid gap-8 lg:grid-cols-2 [&>*]:min-w-0">
        {LAYER_CASES.map((c) => (
          <section key={c.id} aria-labelledby={`case-${c.id}`}>
            <h2 id={`case-${c.id}`} className="mb-2 text-meta font-medium text-ink">
              {c.title}
            </h2>
            <LayersPanel layers={c.layers} clauseCount={c.clauseCount} showFindings />
          </section>
        ))}
        <section aria-labelledby="case-none">
          <h2 id="case-none" className="mb-2 text-meta font-medium text-ink">
            Nothing recorded
          </h2>
          <LayersPanel layers={null} clauseCount={12} />
        </section>
      </div>
    </main>
  );
}
