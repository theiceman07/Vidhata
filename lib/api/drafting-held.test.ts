import { beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.fn();
vi.mock("@/lib/auth/supabaseClient", () => ({ getSupabaseClient: () => ({ auth: { getSession } }) }));

import { ApiError } from "@/lib/api/backend";
import { HELD_DRAFT_TEXT, requestDraftLive } from "@/lib/api/drafting";

// Written from backend documents/visibility.py client_draft (5100592). Not a captured reply.
const HELD = {
  draft_label: "Draft for Advocate Settlement", source_tier: "provisional", version_no: null, saved: false, complete: false,
  questions: [{ slot: "fee", question: "What is the fee?", kind: "value", status: "missing", topic: "Money and payment" }],
  markers: { to_be_confirmed: 1, defaults: 0, advocate_notes: 0 },
  clauses: [], text: null, withheld: "The draft is with the advocate. You can read it once it is signed off.",
};
const REQ = { disclosing_party: "A", receiving_party: "B", effective_date: "2026-12-07", term_months: 12, seat: "Mumbai", preview: true };
const call = (body: unknown) =>
  requestDraftLive("d", REQ, vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 })));

describe("the client's draft reply before sign-off", () => {
  beforeEach(() => getSession.mockResolvedValue({ data: { session: { access_token: "tok", user: { id: "u" } } } }));

  it("uses the backend's sentence in the fallback too", () => {
    expect(HELD_DRAFT_TEXT).toBe(HELD.withheld);
  });

  it("is read as held, with the server's line and the open questions", async () => {
    const out = await call(HELD);
    if (out.ok || out.refusal.kind !== "held") throw new Error("expected held");
    expect(out.refusal.text).toBe(HELD.withheld);
    expect(out.refusal.questions[0].topic).toBe("Money and payment");
    expect(out.refusal.questions[0].questions[0].prompt).toBe("What is the fee?");
  });

  it("is refused as a bad reply if it carries draft wording", async () => {
    await expect(call({ ...HELD, text: undefined })).rejects.toBeInstanceOf(ApiError);
    await expect(call({ ...HELD, clauses: [{ text: "x" }] })).rejects.toBeInstanceOf(ApiError);
  });
});

describe("client_may_read_draft (labelled release)", () => {
  const readable = {
    text: "Draft", draft_label: "Draft, yet to be vetted by a legal expert", clauses: [], questions: [],
    stamp_duty: { state: null, status: "no_state", article: null, duty: null, source: null, message: null },
    markers: { to_be_confirmed: 0, defaults: 0, advocate_notes: 0 }, complete: true, skipped: [], notes: [],
    report: null, version_no: null, saved: false,
  };
  const call = async (body: unknown) => {
    const { requestDraftLive } = await import("@/lib/api/drafting");
    return requestDraftLive("d1", { preview: true } as never, (async () => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } })) as never);
  };

  it("false: shows the server's withheld sentence and no draft", async () => {
    const out = await call({ ...readable, client_may_read_draft: false, withheld: "The server's own sentence." });
    expect(out).toMatchObject({ ok: false, refusal: { kind: "held", text: "The server's own sentence." } });
  });

  it("missing: treated as held", async () => {
    const out = await call(readable);
    expect(out).toMatchObject({ ok: false, refusal: { kind: "held" } });
  });

  it("true: the draft is returned", async () => {
    const out = await call({ ...readable, client_may_read_draft: true });
    expect(out).toMatchObject({ ok: true });
  });
});
