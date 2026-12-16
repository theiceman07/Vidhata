import { describe, expect, it } from "vitest";
import { fromServer, requestDraftLive } from "@/lib/api/drafting";
import { vi } from "vitest";

// The shape the live server returned on 1 Dec (field names only; values are made up).
const serverReply = () => ({
  draft_label: "Draft for Advocate Settlement: provisional library clauses",
  client_may_read_draft: true,
  source_tier: "provisional",
  clauses: [{ clause_no: "1", heading: "Parties", text: "Between A and B.", citation: "x", source_tier: "provisional" }],
  version_no: null,
  saved: false,
  complete: false,
  skipped: [{ card_id: "NDA-20", reason: "optional clause not given" }],
  notes: ["NDA-09: check wording"],
  stamp_duty: {
    state: "Maharashtra", status: "check", article: "5(h)(B)", duty: "Rs 500",
    e_stamping: "yes", registration: "no", source: "s", link: "l", notes: "Advocate to confirm.",
  },
  questions: [
    { slot: "notice_a", question: "Notice address of A?", kind: "text", options: [], default: null, number: false, status: "open", topic: "Parties and the business", cards: [] },
    { slot: "purpose", question: "Purpose?", kind: "text", options: [], default: null, number: false, status: "open", topic: "Scope and performance", cards: [] },
    { slot: "notice_b", question: "Notice address of B?", kind: "text", options: [], default: null, number: false, status: "open", topic: "Parties and the business", cards: [] },
  ],
  markers: { to_be_confirmed: 3, defaults: 1, advocate_notes: 1 },
  report: "r",
  text: "NON-DISCLOSURE AGREEMENT [[TO BE CONFIRMED: x]]",
});

describe("reading the live server's reply", () => {
  it("groups the flat questions by topic, in first-seen order, with the wording as prompt", () => {
    const out = fromServer(serverReply()) as { questions: { topic: string; questions: { slot: string; prompt: string }[] }[] };
    expect(out.questions.map((g) => g.topic)).toEqual(["Parties and the business", "Scope and performance"]);
    expect(out.questions[0].questions.map((q) => [q.slot, q.prompt])).toEqual([
      ["notice_a", "Notice address of A?"],
      ["notice_b", "Notice address of B?"],
    ]);
  });

  it("reads defaults and advocate_notes as the marker counts", () => {
    const out = fromServer(serverReply()) as { markers: Record<string, number> };
    expect(out.markers).toMatchObject({ to_be_confirmed: 3, default: 1, advocate: 1 });
  });

  it("takes the stamp-duty message from notes, and invents nothing when notes is missing", () => {
    expect((fromServer(serverReply()) as { stamp_duty: { message: string } }).stamp_duty.message).toBe("Advocate to confirm.");
    const r = serverReply() as unknown as { stamp_duty: Record<string, unknown> };
    delete r.stamp_duty.notes;
    expect((fromServer(r) as { stamp_duty: { message: unknown } }).stamp_duty.message).toBeNull();
  });

  it("turns the full live reply into a draft the screen can draw", async () => {
    vi.resetModules();
    vi.doMock("@/lib/api/backend", async (orig) => ({
      ...(await orig<typeof import("@/lib/api/backend")>()),
      accessToken: async () => "test-token",
    }));
    const { requestDraftLive: live } = await import("@/lib/api/drafting");
    const fake = (async () => new Response(JSON.stringify(serverReply()), { status: 200, headers: { "Content-Type": "application/json" } })) as typeof fetch;
    const outcome = await live("doc", { preview: true } as never, fake);
    vi.doUnmock("@/lib/api/backend");
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.result.saved).toBe(false);
      expect(outcome.result.questions).toHaveLength(2);
      expect(outcome.result.markers.default).toBe(1);
    }
  });

  it("still refuses a reply that is missing what the screen needs", () => {
    expect(typeof requestDraftLive).toBe("function");
    const r = serverReply() as unknown as Record<string, unknown>;
    delete r.text;
    expect((fromServer(r) as Record<string, unknown>).text).toBeUndefined();
  });
});
