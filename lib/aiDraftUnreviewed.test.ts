import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/supabaseClient", () => ({ getSupabaseClient: () => ({ auth: { getSession: vi.fn() } }) }));

import { toContractDocument } from "@/lib/api/backend-documents";
import { clientFindingSchema, clientFindingToScreen } from "@/lib/api/backend-findings";
import { isReleased } from "@/lib/api/documents";
import { FINDING_TONE, DOCUMENT_TONE } from "@/lib/tone";
import { groupOf } from "@/lib/moves";
import { FindingBar } from "@/components/document/finding-bar";
import { UnreviewedProvider } from "@/components/document/review-scope-context";
import type { WorkspaceFinding } from "@/lib/types";

// The tests compile JSX the classic way, which looks for React in scope (see clientScreens.test.ts).
(globalThis as { React?: typeof React }).React = React;

const ID = "11111111-1111-4111-8111-111111111111";
const ORG = "22222222-2222-4222-8222-222222222222";
const FINDING = "44444444-4444-4444-8444-444444444444";
const row = (over: Record<string, unknown> = {}) => ({
  id: ID, org_id: ORG, created_by: ORG, doc_type: "nda", state: "ai_draft_delivered", state_of_execution: "Karnataka",
  transaction_value: 0, triage_tier: null, assigned_lawyer_id: null, draft_for_settlement: false,
  created_at: "2026-10-18T08:00:00Z", updated_at: "2026-10-18T09:00:00Z", ...over,
});
// The shape findings/service.py _ai_draft_findings sends (values made up).
const unreviewedWire = {
  finding_id: FINDING, severity: "high", clause_reference: "Clause 7.2", description: "Non-compete is void under s.27.",
  remedy_suggested: "Remove the clause.", citation: "Indian Contract Act, 1872, s.27", citation_type: "statute",
  status: "unreviewed", origin: "agent",
};

describe("a Freemium AI draft from the backend", () => {
  it("maps ai_draft_delivered to the ai_draft status", () => {
    expect(toContractDocument(row()).status).toBe("ai_draft");
  });

  it("is never released to the advocate side", () => {
    expect(isReleased({ status: "ai_draft" })).toBe(false);
  });

  it("is done as far as its plan goes: it waits on no one", () => {
    expect(groupOf({ status: "ai_draft", checklist: [] } as never)).toBe("done");
  });

  it("is labelled as having no advocate", () => {
    expect(DOCUMENT_TONE.ai_draft.text).toBe("AI draft · no advocate");
  });
});

describe("an unreviewed finding", () => {
  it("is read from the client's findings", () => {
    expect(clientFindingSchema.safeParse(unreviewedWire).success).toBe(true);
  });

  it("is never made confirmed: it stays undecided", () => {
    const f = clientFindingToScreen(clientFindingSchema.parse(unreviewedWire), "01");
    expect(f.disposition).toBe("pending");
    expect(f.disposition).not.toBe("confirmed");
    expect(f.resolvedAt).toBeNull();
  });

  it("an advocate-confirmed finding is still confirmed", () => {
    const f = clientFindingToScreen(clientFindingSchema.parse({ ...unreviewedWire, status: "confirmed" }), "01");
    expect(f.disposition).toBe("confirmed");
  });

  it("is labelled 'Not reviewed by an advocate'", () => {
    expect(FINDING_TONE.unreviewed.text).toBe("Not reviewed by an advocate");
  });

  it("in an AI draft's workspace reads 'Not reviewed by an advocate', never settled, confirmed or approved", () => {
    const finding = {
      ...clientFindingToScreen(clientFindingSchema.parse(unreviewedWire), "01"),
      clauseText: "",
    } as unknown as WorkspaceFinding;
    const html = renderToStaticMarkup(
      createElement(
        UnreviewedProvider,
        { value: true },
        createElement(FindingBar, { finding, number: "01", selected: false, onSelect: () => {} }),
      ),
    );
    expect(html).toContain("Not reviewed by an advocate");
    expect(html).not.toMatch(/settled|confirmed|approved|signed off/i);
  });
});
