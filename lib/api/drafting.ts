import { z } from "zod";
import { isStubReply, MESSAGE_TEST_MODE, readRefusal, type DraftOutcome, type DraftRefusal, type DraftRequest, type ClientDraftResult } from "@/lib/drafting";
import { mockDraft } from "@/lib/mock/drafting.mock";
import { readDetail } from "@/lib/net/failure";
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
 * A 200 from a backend whose drafting is still the stub comes out as the "test_mode" outcome.
 *
 * The real call answers 200 with the draft, or 422/409 with a wrapped `{ detail }` body read
 * through `readRefusal`. Any other status, or a 422/409 body that is none of the three shapes, throws;
 * a 401, 403, 404 or 503 throws with the server's `detail` text.
 */
export async function requestDraft(documentId: string, request: DraftRequest): Promise<DraftOutcome> {
  if (backendDataEnabled() && draftBackendEnabled()) return requestDraftLive(documentId, request);
  refuseInBackendMode();
  // MOCK: everything below is the stand-in, never the real Drafting Agent.
  await randomDelay(300, 600);
  if (shouldSimulateFailure()) throw new MockApiError("We couldn't prepare the draft. Try again.");
  return mockDraft(request);
}

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Reads the server's reply into the shape the screens use. The server sends questions as one flat
 * list (each with its own `topic` and the wording in `question`), the marker counts as
 * `defaults` / `advocate_notes`, and the stamp-duty explanation in `notes`. Nothing is invented:
 * a field the server did not send stays missing, and the schema below then refuses the reply.
 * Exported for tests.
 */
export function fromServer(raw: unknown): unknown {
  if (!isObj(raw)) return raw;
  const out: Raw = { ...raw };

  const qs = raw.questions;
  if (Array.isArray(qs) && qs.every((q) => isObj(q) && !Array.isArray(q.questions))) {
    const groups: { topic: string; questions: Raw[] }[] = [];
    for (const q of qs as Raw[]) {
      const topic = typeof q.topic === "string" ? q.topic : "";
      let g = groups.find((x) => x.topic === topic);
      if (!g) groups.push((g = { topic, questions: [] }));
      g.questions.push({ ...q, prompt: typeof q.prompt === "string" ? q.prompt : q.question });
    }
    out.questions = groups;
  }

  const m = raw.markers;
  if (isObj(m)) {
    out.markers = {
      ...m,
      default: m.default ?? m.defaults,
      advocate: m.advocate ?? m.advocate_notes,
    };
  }

  const sd = raw.stamp_duty;
  if (isObj(sd) && !("message" in sd)) {
    out.stamp_duty = { ...sd, message: typeof sd.notes === "string" && sd.notes.trim() ? sd.notes : null };
  }

  return out;
}

/** Only the fields the screens depend on are checked; extra keys pass through untouched. */
const DraftResultSchema = z
  .object({
    text: z.string(),
    draft_label: z.string(),
    source_tier: z.string().optional(),
    clauses: z.array(z.object({ clause_no: z.string(), heading: z.string(), text: z.string(), source_tier: z.string().optional() }).passthrough()),
    questions: z.array(z.object({ topic: z.string(), questions: z.array(z.object({ slot: z.string(), prompt: z.string() }).passthrough()) }).passthrough()),
    // The client's reply from the backend sends none of stamp_duty, skipped, notes or report.
    stamp_duty: z
      .object({
        state: z.string().nullable(),
        status: z.string(),
        // The server leaves these three out of a row that quotes no figure; absent reads as null.
        article: z.string().nullable().default(null),
        duty: z.string().nullable().default(null),
        source: z.string().nullable().default(null),
        message: z.string().nullable(),
      })
      .passthrough()
      .optional(),
    markers: z.object({ to_be_confirmed: z.number(), default: z.number(), advocate: z.number() }).passthrough(),
    complete: z.boolean(),
    skipped: z.array(z.object({ card_id: z.string(), reason: z.string() }).passthrough()).optional(),
    notes: z.array(z.string()).optional(),
    report: z.string().nullable().optional(),
    version_no: z.number().nullable(),
    saved: z.boolean(),
  })
  .passthrough();

/** The backend's own sentence for a held draft (documents/visibility.py). Shown only if an ok reply ever reaches a client; a real held reply shows the server's `withheld` itself. */
export const HELD_DRAFT_TEXT = "The draft is with the advocate. You can read it once it is signed off.";

/** The client's reply before sign-off. Any draft wording in it makes it not this shape. */
const HeldDraftSchema = z.object({
  draft_label: z.string(),
  withheld: z.string().min(1),
  text: z.null(),
  clauses: z.array(z.unknown()).length(0),
  questions: DraftResultSchema.shape.questions.default([]),
});

const SHOWS_DETAIL = new Set([401, 403, 404, 503]);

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
      const body: unknown = await res.json();
      // Checked before the schema, so the stub is named as such and none of it reaches the screen.
      if (isStubReply(body)) return { ok: false, status: 200, refusal: { kind: "test_mode", text: MESSAGE_TEST_MODE } };
      const held = HeldDraftSchema.safeParse(fromServer(body));
      if (held.success) {
        const { withheld, questions } = held.data;
        return { ok: false, status: 200, refusal: { kind: "held", text: withheld, questions } as DraftRefusal };
      }
      const parsed = DraftResultSchema.safeParse(fromServer(body));
      if (!parsed.success) {
        throw new ApiError("bad_reply", {
          status: res.status,
          detail: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
        });
      }
      // The server says whether this client may read the draft. Anything but a true boolean, a
      // missing field included, is a held draft: the server's own `withheld` sentence, no clauses.
      if (!isObj(body) || body.client_may_read_draft !== true) {
        const withheld = isObj(body) && typeof body.withheld === "string" && body.withheld.trim() ? body.withheld : HELD_DRAFT_TEXT;
        return { ok: false, status: 200, refusal: { kind: "held", text: withheld, questions: parsed.data.questions } as DraftRefusal };
      }
      return { ok: true, result: parsed.data as unknown as ClientDraftResult };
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
      const failure = new ApiError(codeOfStatus(res.status), { status: res.status });
      // These statuses say why in `detail`: show the server's own text. Without text, the fixed message stays.
      if (SHOWS_DETAIL.has(res.status)) {
        const text = (await readDetail(res))?.trim();
        if (text) failure.message = text;
      }
      return failure;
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
