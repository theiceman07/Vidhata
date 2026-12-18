import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ReviewedByAdvocate } from "@/components/domain/reviewed-label";
import { toContractDocument } from "@/lib/api/backend-documents";
import { shapeClientDocument, shapeClientSummary } from "@/lib/api/client/shape-document";
import { signOffRecord } from "@/lib/api/client/shape-findings";

// The shared Icon relies on the global React under this test runner.
vi.stubGlobal("React", React);

const advocate = { id: "a1", name: "Test Advocate", bar: "TEST/1" };
const at = "2026-12-04T10:00:00Z";
const html = (status: Parameters<typeof signOffRecord>[0]["status"], who: typeof advocate | null = advocate, when: string | null = at) =>
  renderToStaticMarkup(createElement(ReviewedByAdvocate, { signOff: signOffRecord({ status, advocate: who, settledAt: when }) }));

describe("the Vetted by a legal expert label", () => {
  it("shows once sign-off is on record", () => {
    for (const s of ["settled", "executed"] as const) expect(html(s)).toContain("Vetted by a legal expert");
  });
  it("is absent before sign-off, including on an AI draft", () => {
    for (const s of ["draft", "analysing", "pending_review", "under_review", "revision", "ai_draft"] as const) expect(html(s)).toBe("");
  });
  it("is absent when the advocate or the date is missing", () => {
    expect(html("settled", null)).toBe("");
    expect(html("settled", advocate, null)).toBe("");
  });
  it("is absent without an enrolment number or a name", () => {
    expect(html("settled", { ...advocate, bar: "" })).toBe("");
    expect(html("settled", { ...advocate, bar: "  " })).toBe("");
    expect(html("settled", { ...advocate, name: "" })).toBe("");
  });
  it("leaves nothing about sign-off in what a client reads when any of the three is missing", () => {
    const base = toContractDocument({
      id: "11111111-1111-4111-8111-111111111111", org_id: "o1", doc_type: "nda", state: "lawyer_approved",
      assigned_lawyer_id: "a1", state_of_execution: null, transaction_value: null,
      created_at: at, updated_at: at,
    });
    const full = { ...base, advocate, settledAt: at };
    expect(shapeClientDocument(full).signOff).not.toBeNull();
    const broken = [
      base,
      { ...full, advocate: { ...advocate, name: "" } },
      { ...full, advocate: { ...advocate, name: "Assigned advocate" } },
      { ...full, advocate: { ...advocate, bar: " " } },
      { ...full, settledAt: null },
    ];
    for (const doc of broken) {
      for (const read of [shapeClientDocument(doc), shapeClientSummary(doc)]) {
        expect(read.signOff).toBeNull();
        expect(["settled", "executed"]).not.toContain(read.status);
      }
    }
  });
});
