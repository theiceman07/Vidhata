import { z } from "zod";
import { readRefusal, type DraftOutcome, type DraftRequest, type DraftResult } from "@/lib/drafting";
import { mockDraft } from "@/lib/mock/drafting.mock";
import { accessToken, apiBase, ApiError, API_TIMEOUT_MS, bounded, codeOfStatus, type Fetcher } from "./backend";
import { MockApiError, randomDelay, shouldSimulateFailure } from "./delay";
import { backendDataEnabled, draftBackendEnabled } from "./source";
import { refuseInBackendMode } from "./unavailable";

/**
 * POST /documents/{doc_id}/draft (the Drafting Agent; contract: Part A of docs/drafting_agent_launch.md
 * in the backend repo, and Claude outputs/integration-contract-draft-2026-11-29.md section 1a).
 *
 * Which path runs:
 *  - mock mode (the default): the in-browser mock, no network call.
 *  - backend mode with NEXT_PUBLIC_VIDHATA_DRAFT=1: the real route.
 *  - backend mode without that flag: refuses with "Not available yet.", as before.
 *
 * The real call answers 200 with the draft, or 422/409 with a wrapped `{ detail }` body read
 * through `readRefusal`. Any other status, or a 422/409 body that is none of the three shapes, throws.
 */
export async function requestDraft(documentId: string, request: DraftRequest): Promise<DraftOutcome> {
  if (backendDataEnabled() && draftBackendEnabled()) return requestDraftLive(documentId, request);
  refuseInBackendMode();
  // MOCK: everything below is the stand-in, never the real Drafting Agent.
  await randomDelay(300, 600);
  if (shouldSimulateFailure()) throw new MockApiError("We couldn't prepare the draft. Try again.");
  return mockDraft(request);
}

/** Only the fields the screens depend on are checked; extra keys pass through untouched. */
const DraftResultSchema = z
  .object({
    text: z.string(),
    draft_label: z.string(),
    clauses: z.array(z.object({ clause_no: z.string(), heading: z.string(), text: z.string(), source_tier: z.string() }).passthrough()),
    questions: z.array(z.object({ topic: z.string(), questions: z.array(z.object({ slot: z.string(), prompt: z.string() }).passthrough()) }).passthrough()),
    stamp_duty: z
      .object({
        state: z.string().nullable(),
        status: z.string(),
        article: z.string().nullable(),
        duty: z.string().nullable(),
        source: z.string().nullable(),
        message: z.string().nullable(),
      })
      .passthrough(),
    markers: z.object({ to_be_confirmed: z.number(), default: z.number(), advocate: z.number() }).passthrough(),
    complete: z.boolean(),
    skipped: z.array(z.object({ card_id: z.string(), reason: z.string() }).passthrough()),
    notes: z.array(z.string()),
    report: z.string().nullable(),
    version_no: z.number().nullable(),
    saved: z.boolean(),
  })
  .passthrough();

/** Not exported for screens; exported for tests (fetchImpl). */
export async function requestDraftLive(
  documentId: string,
  request: DraftRequest,
  fetchImpl: Fetcher = fetch,
): Promise<DraftOutcome> {
  const token = await accessToken();
  return bounded(
    fetchImpl,
    `${apiBase()}/documents/${encodeURIComponent(documentId)}/draft`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      // This release is preview only: the live call never asks the server to save.
      body: JSON.stringify({ ...request, preview: true }),
    },
    API_TIMEOUT_MS,
    async (res): Promise<DraftOutcome> => {
      const parsed = DraftResultSchema.safeParse(await res.json());
      if (!parsed.success) {
        throw new ApiError("bad_reply", {
          status: res.status,
          detail: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
        });
      }
      return { ok: true, result: parsed.data as unknown as DraftResult };
    },
    async (res) => {
      if (res.status === 422 || res.status === 409) {
        let body: unknown = null;
        try {
          body = await res.json();
        } catch {
          body = null;
        }
        const refusal = readRefusal(body);
        // A refusal is an outcome the screen draws, not a failure: carry it out through a typed throw.
        if (refusal) throw new DraftRefused({ ok: false, status: res.status, refusal });
      }
      return new ApiError(codeOfStatus(res.status), { status: res.status });
    },
  ).catch((err: unknown) => {
    if (err instanceof DraftRefused) return err.outcome;
    throw err;
  });
}

/** Internal: lets `onNotOk` hand back a 422/409 refusal as an outcome. */
class DraftRefused extends ApiError {
  readonly outcome: DraftOutcome;
  constructor(outcome: Extract<DraftOutcome, { ok: false }>) {
    super("rejected", { status: outcome.status });
    this.outcome = outcome;
  }
}
