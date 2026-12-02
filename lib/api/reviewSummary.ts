import { MOCK_REVIEW_SUMMARIES, SUMMARY_VARIANTS, parseSummaryVariant } from "@/lib/mock/reviewSummary.mock";
import { adaptReviewSummary, type ReviewSummary } from "@/lib/reviewSummary";
import { randomDelay } from "./delay";
import { backendDataEnabled } from "./source";

/**
 * The review summary for a document's current draft, or null when none is recorded.
 *
 * MOCK until GET /documents/{id}/review-summary exists. With the real backend on this returns null and
 * makes no request, so the screen says "not recorded" and never fills the gap with a claim that checks ran.
 *
 * `variant` is the page's ?layers= value. In mock mode a known value picks that fixture for any document, so
 * each case can be opened on any mock document; an unknown or absent value keeps the per-document fixture.
 * With the real backend on it is ignored.
 */
export async function getReviewSummary(documentId: string, variant?: string | null): Promise<ReviewSummary | null> {
  if (backendDataEnabled()) return null;
  await randomDelay(100, 200);
  const picked = parseSummaryVariant(variant);
  const raw = picked ? SUMMARY_VARIANTS[picked] : MOCK_REVIEW_SUMMARIES[documentId];
  return raw ? adaptReviewSummary(structuredClone(raw)) : null;
}
