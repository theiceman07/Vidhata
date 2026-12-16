import { beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.fn();
vi.mock("@/lib/auth/supabaseClient", () => ({ getSupabaseClient: () => ({ auth: { getSession } }) }));

import { requestDraftLive } from "@/lib/api/drafting";
import { clauseTier, type DraftClause } from "@/lib/drafting";

// A readable reply as the backend's #70 client reply is described: one source_tier for the draft,
// clauses with only clause_no, heading and text.
const READABLE = {
  client_may_read_draft: true,
  draft_label: "Draft, yet to be vetted by a legal expert", source_tier: "provisional", version_no: null, saved: false, complete: true,
  text: "Between A and B.", questions: [],
  clauses: [{ clause_no: "1", heading: "Parties", text: "Between A and B." }],
  stamp_duty: { state: null, status: "no_state", message: null },
  markers: { to_be_confirmed: 0, default: 0, advocate: 0 },
  skipped: [], notes: [], report: null,
};
const REQ = { disclosing_party: "A", receiving_party: "B", effective_date: "2026-12-07", term_months: 12, seat: "Mumbai", preview: true };
const call = (body: unknown) =>
  requestDraftLive("d", REQ, vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 })));

describe("a readable reply whose clauses carry no source_tier", () => {
  beforeEach(() => getSession.mockResolvedValue({ data: { session: { access_token: "tok", user: { id: "u" } } } }));

  it("is read, not refused as a bad reply", async () => {
    const out = await call(READABLE);
    if (!out.ok) throw new Error("expected a readable draft");
    expect(out.result.clauses[0].source_tier).toBeUndefined();
    expect(out.result.source_tier).toBe("provisional");
  });

  it("is still held when the setting is not true", async () => {
    const out = await call({ ...READABLE, client_may_read_draft: false, clauses: [], text: null, withheld: "Held." });
    expect(out.ok).toBe(false);
  });
});

describe("clauseTier", () => {
  const clause = (source_tier?: string): DraftClause => ({ clause_no: "1", heading: "H", text: "T", source_tier });
  it("uses the clause's own tier, else the draft's, else nothing", () => {
    expect(clauseTier(clause("staging"), { source_tier: "provisional" })).toBe("staging");
    expect(clauseTier(clause(), { source_tier: "provisional" })).toBe("provisional");
    expect(clauseTier(clause(), {})).toBeNull();
    expect(clauseTier(clause("  "), {})).toBeNull();
  });
  it("never returns a tier that says verified", () => {
    expect(clauseTier(clause("verified"), { source_tier: "provisional" })).toBeNull();
    expect(clauseTier(clause(), { source_tier: "Verified" })).toBeNull();
    expect(clauseTier(clause(), { source_tier: "lawyer-verified" })).toBeNull();
  });
});

// The seven fields the backend sends in a readable client reply, plus the three it always sends.
const SEVEN = {
  client_may_read_draft: true, text: "Between A and B.",
  clauses: [{ clause_no: "1", heading: "Parties", text: "Between A and B." }],
  draft_label: "Draft, yet to be vetted by a legal expert", source_tier: "provisional", version_no: null, saved: false, complete: false,
  questions: [{ slot: "fee", question: "What is the fee?", kind: "value", status: "missing", topic: "Money and payment" }],
  markers: { to_be_confirmed: 1, defaults: 0, advocate_notes: 0 },
};

import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DraftingOutput } from "@/components/domain/drafting-output";

// The tests compile JSX the classic way, which looks for React in scope.
(globalThis as { React?: typeof React }).React = React;

describe("a readable reply with only the backend's seven fields", () => {
  beforeEach(() => getSession.mockResolvedValue({ data: { session: { access_token: "tok", user: { id: "u" } } } }));

  it("is read, with the four missing fields left missing", async () => {
    const out = await call(SEVEN);
    if (!out.ok) throw new Error("expected a readable draft");
    expect(out.result.stamp_duty).toBeUndefined();
    expect(out.result.skipped).toBeUndefined();
    expect(out.result.notes).toBeUndefined();
    expect(out.result.report).toBeUndefined();
  });

  it("shows the draft and hides the stamp-duty panel and the skipped and notes sections", async () => {
    const out = await call(SEVEN);
    const html = renderToStaticMarkup(createElement(DraftingOutput, { outcome: out }));
    expect(html).toContain("Draft, yet to be vetted by a legal expert");
    expect(html).toContain("Between A and B.");
    expect(html).not.toContain("Stamp duty");
    expect(html).not.toContain("Clauses left out");
    expect(html).not.toContain('aria-labelledby="draft-notes"');
    expect(html).not.toMatch(/verified/i);
  });

  it("still shows each part when the reply does send it", async () => {
    const out = await call({
      ...READABLE, markers: { to_be_confirmed: 0, default: 0, advocate: 0 },
      skipped: [{ card_id: "NDA-09", reason: "Not needed." }], notes: ["NDA-09: check the term"],
    });
    const html = renderToStaticMarkup(createElement(DraftingOutput, { outcome: out }));
    expect(html).toContain("Stamp duty");
    expect(html).toContain("Clauses left out");
    expect(html).toContain("NDA-09");
  });
});
