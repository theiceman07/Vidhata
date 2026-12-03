import { z } from "zod";
import { MOCK_REVIEW_SUMMARIES, SUMMARY_VARIANTS, parseSummaryVariant } from "@/lib/mock/reviewSummary.mock";
import { authed, type Fetcher } from "./backend";
import { backendDataEnabled, demoEnabled } from "./source";

export interface ReportSource {
  /** The review-summary reply as it came, or null. lib/demo/report reads it field by field. */
  raw: unknown;
  /** The route was asked and gave no usable answer, which is not the same as nothing recorded. */
  unreadable: boolean;
}

/**
 * What the demo's report sections are built from. Without the demo flag it makes no request, so
 * production behaves as before. In the demo with the backend on it reads
 * GET /documents/{id}/review-summary; on the mock data it reads the review-summary fixtures.
 */
export async function getReportSource(documentId: string, variant?: string | null, fetchImpl?: Fetcher): Promise<ReportSource> {
  if (!demoEnabled()) return { raw: null, unreadable: false };
  if (!backendDataEnabled()) {
    const picked = parseSummaryVariant(variant);
    const raw = picked ? SUMMARY_VARIANTS[picked] : MOCK_REVIEW_SUMMARIES[documentId];
    return { raw: raw ? structuredClone(raw) : null, unreadable: false };
  }
  try {
    const raw = await authed(
      `/documents/${encodeURIComponent(documentId)}/review-summary`,
      { method: "GET" },
      z.record(z.unknown()),
      fetchImpl,
    );
    return { raw, unreadable: false };
  } catch {
    return { raw: null, unreadable: true };
  }
}
