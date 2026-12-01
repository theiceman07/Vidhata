import { MOCK_LAYER_RUNS } from "@/lib/mock/layers.mock";
import type { LayerRun } from "@/lib/layers";
import { randomDelay } from "./delay";
import { backendDataEnabled } from "./source";

/**
 * Per-layer results for a document's current draft, or null when none are recorded.
 *
 * MOCK until the backend has a route for it: the backend computes them but only writes them to its
 * audit log (no route returns them). With the real backend on this returns null and makes no
 * request, so a screen says "not recorded" and never fills the gap with a claim that layers ran.
 */
export async function getLayerRuns(documentId: string): Promise<LayerRun[] | null> {
  if (backendDataEnabled()) return null;
  await randomDelay(100, 200);
  const runs = MOCK_LAYER_RUNS[documentId];
  return runs ? structuredClone(runs) : null;
}
