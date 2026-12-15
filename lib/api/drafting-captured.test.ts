import { beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.fn();
vi.mock("@/lib/auth/supabaseClient", () => ({ getSupabaseClient: () => ({ auth: { getSession } }) }));

import { requestDraftLive } from "@/lib/api/drafting";

// Manoj's captured client replies at backend 4159344 (made-up test cards, not the real library; 5 Dec 2026).
// One required answer is missing and one falls to its default.
const PREVIEW = {
 "draft_label": "Draft for Advocate Settlement: provisional library clauses, to be settled by the advocate",
 "client_may_read_draft": true,
 "source_tier": "provisional",
 "complete": false,
 "questions": [
  {
   "slot": "survival_years",
   "question": "Survival years",
   "kind": "value",
   "options": [],
   "number": true,
   "status": "missing",
   "topic": "Intellectual property and confidentiality"
  },
  {
   "slot": "notice_days",
   "question": "Notice days",
   "kind": "value",
   "options": [],
   "number": true,
   "status": "default",
   "topic": "Term and termination"
  }
 ],
 "markers": {
  "to_be_confirmed": 1,
  "defaults": 1,
  "advocate_notes": 0
 },
 "clauses": [],
 "text": null,
 "withheld": "The draft is with the advocate. You can read it once it is signed off.",
 "version_no": null,
 "saved": false
};
const SAVED = {
 "draft_label": "Draft for Advocate Settlement: provisional library clauses, to be settled by the advocate",
 "client_may_read_draft": true,
 "source_tier": "provisional",
 "complete": false,
 "questions": [
  {
   "slot": "survival_years",
   "question": "Survival years",
   "kind": "value",
   "options": [],
   "number": true,
   "status": "missing",
   "topic": "Intellectual property and confidentiality"
  },
  {
   "slot": "notice_days",
   "question": "Notice days",
   "kind": "value",
   "options": [],
   "number": true,
   "status": "default",
   "topic": "Term and termination"
  }
 ],
 "markers": {
  "to_be_confirmed": 1,
  "defaults": 1,
  "advocate_notes": 0
 },
 "clauses": [],
 "text": null,
 "withheld": "The draft is with the advocate. You can read it once it is signed off.",
 "version_no": 1,
 "saved": true
};
const REQ = { disclosing_party: "A", receiving_party: "B", effective_date: "2026-12-07", term_months: 12, seat: "Mumbai", preview: true };
const call = (body: unknown) =>
  requestDraftLive("d", REQ, vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 })));

describe("captured replies with open questions", () => {
  beforeEach(() => getSession.mockResolvedValue({ data: { session: { access_token: "tok", user: { id: "u" } } } }));

  it.each([["preview", PREVIEW], ["saved", SAVED]])("the %s reply is held, grouped by topic, with both questions", async (_n, body) => {
    const out = await call(body);
    if (out.ok || out.refusal.kind !== "held") throw new Error("expected held");
    expect(out.refusal.text).toBe(PREVIEW.withheld);
    expect(out.refusal.questions.map((g) => g.topic)).toEqual(["Intellectual property and confidentiality", "Term and termination"]);
    expect(out.refusal.questions.flatMap((g) => g.questions.map((q) => [q.slot, q.prompt]))).toEqual([
      ["survival_years", "Survival years"],
      ["notice_days", "Notice days"],
    ]);
  });
});
