import { readFileSync } from "node:fs";
import path from "node:path";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

(globalThis as { React?: typeof React }).React = React;

import { ClientDraft, DRAFT_NOT_AVAILABLE, MOCK_DRAFT_NOTICE } from "@/components/domain/client-draft";
import { DraftingOutput } from "@/components/domain/drafting-output";
import { MockChecklistSteps } from "@/components/domain/mock-checklist-steps";
import StatusPage, { SAMPLE_COMPONENTS, STATUS_NOT_LIVE } from "@/app/(public)/status/page";
import ContractsPage from "@/app/(public)/contracts/page";
import { PLANS, agreementsShown } from "@/lib/config/plans";
import { mockDraft, DRAFT_CASES } from "@/lib/mock/drafting.mock";
import {
  MOCK_STEPS_LABEL,
  MOCK_STEP_TYPES,
  allMockStepLists,
  mockStepsFor,
} from "@/lib/mock/checklist-steps.mock";
import { CONTRACT_CATALOGUE, LISTED_CATALOGUE } from "@/lib/mock/intake-options.mock";
import { mockDocuments } from "@/lib/mock/documents.mock";
import { shapeClientDocument } from "@/lib/api/client/shape-document";
import { documentTabs } from "@/lib/documentTabs";
import { requestDraft } from "@/lib/api/drafting";

const root = path.resolve(__dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const html = (el: React.ReactElement) => renderToStaticMarkup(el);
const text = (el: React.ReactElement) =>
  html(el).replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

afterEach(() => vi.unstubAllEnvs());

describe("Task 1: the draft on the client's document page", () => {
  const page = read("app/(client)/documents/[id]/page.tsx");

  it("mounts ClientDraft where a document awaiting its draft was shown the Upload screen", () => {
    expect(page).toContain("<ClientDraft");
    // The draft state returns the draft first; the upload panel is only an addition in backend mode with the flag on.
    expect(page).toMatch(/if \(doc\.status === "draft"\) \{\s*return \(\s*<Frame>\s*<ClientDraft/);
    expect(page).toMatch(/doc\.status === "draft" && backendDataEnabled\(\)[^]*?<ClientDraft docId=\{doc\.id\} \/>[^]*?uploadPathEnabled\(\)\s*\?\s*\(\s*<UploadContractPanel/);
  });

  it("no longer starts the first pass by itself for a draft: the client sends it", () => {
    expect(page).toContain('if (docStatus === "draft") return;');
    expect(page).not.toMatch(/startClientAnalysis\(ORG, docId\)/);
    expect(page).toContain("startClientAnalysis(ORG, doc.id)");
  });

  it("draws the draft under the response's own 'Draft for Advocate Settlement' banner", () => {
    const outcome = mockDraft(DRAFT_CASES[0].request);
    expect(outcome.ok).toBe(true);
    const shown = text(createElement(DraftingOutput, { outcome }));
    expect(shown).toContain("Draft for Advocate Settlement");
    if (outcome.ok) expect(shown).toContain(outcome.result.draft_label);
  });

  it("backend mode says it is not available yet, draws no draft and no banner, and never reaches /draft", async () => {
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_DATA", "backend");
    const shown = text(createElement(ClientDraft, { docId: "doc-x" }));
    expect(shown).toContain(DRAFT_NOT_AVAILABLE);
    expect(shown).not.toContain("Draft for Advocate Settlement");
    expect(shown).not.toContain("Send for review");
    await expect(requestDraft("doc-x", DRAFT_CASES[0].request)).rejects.toThrow();
  });

  it("mock mode labels the draft as a mock, not drafted from the client's answers", () => {
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_DATA", "mock");
    const shown = text(createElement(ClientDraft, { docId: "doc-x" }));
    expect(shown).toContain(MOCK_DRAFT_NOTICE);
    expect(MOCK_DRAFT_NOTICE).toMatch(/^Mock draft/);
    expect(MOCK_DRAFT_NOTICE).toContain("not drafted from your answers");
  });

  it("keeps the rest of the rule: version drafts and diffs stay closed to a client", () => {
    const claude = read("CLAUDE.md");
    expect(claude).toContain("Version drafts and diffs stay closed");
    expect(claude).toContain("Draft for Advocate Settlement");
    expect(read("components/domain/client-draft.tsx")).not.toMatch(/getVersion|lib\/diff|version-history/);
  });
});

describe("Task 2a: pricing amounts are unchanged", () => {
  it("holds the four plans and their amounts", () => {
    expect(PLANS.map((p) => [p.label, p.amount, p.price, p.per])).toEqual([
      ["Freemium", 0, "₹0", "per month, 1 contract"],
      ["Standard", 2499, PLANS[1].price, "per contract"],
      ["Business", 4000, PLANS[2].price, "per contract"],
      ["Premium", 6000, PLANS[3].price, "per contract"],
    ]);
  });
});

describe("Task 2a: pricing 'Coming soon' agrees with the agreements page", () => {
  it("marks an agreement Coming soon on every plan exactly when the catalogue says it is not available", () => {
    for (const p of PLANS) {
      for (const a of agreementsShown(p)) {
        const entry = CONTRACT_CATALOGUE.find((e) => e.label === a.label)!;
        expect(a.comingSoon, `${p.label}: ${a.label}`).toBe(!entry.available);
      }
    }
  });
});

describe("Task 2b: the agreements page matches the 19-type catalogue", () => {
  it("lists 19 types, in the catalogue's order and wording, 'Coming soon' wherever not available", () => {
    expect(CONTRACT_CATALOGUE).toHaveLength(19);
    expect(LISTED_CATALOGUE).toHaveLength(19);
    const shown = text(createElement(ContractsPage));
    // The ones that can be drafted now come first, in their own row; then the rest, each group in catalogue order.
    const ordered = [...LISTED_CATALOGUE.filter((t) => t.available), ...LISTED_CATALOGUE.filter((t) => !t.available)];
    let at = -1;
    for (const t of ordered) {
      const i = shown.indexOf(t.label.replace(/&/g, "&"));
      expect(i, t.label).toBeGreaterThan(at);
      at = i;
    }
    const comingSoon = shown.split("Coming soon").length - 1;
    const notAvailable = LISTED_CATALOGUE.filter((t) => !t.available).length;
    // One badge per type, plus the "Coming soon" heading (the lead line's "coming soon" is lower case, so not counted here).
    expect(comingSoon).toBe(notAvailable + 1);
    expect(shown.split("Available").length - 1).toBe(LISTED_CATALOGUE.filter((t) => t.available).length);
  });
});

describe("Task 2c: Privacy Policy and Terms stay marked placeholders", () => {
  // Source, not a render: the page header reads the app router, which a test render does not mount.
  it.each([
    ["Privacy", "app/(public)/privacy/page.tsx"],
    ["Terms", "app/(public)/terms/page.tsx"],
  ])("%s says PLACEHOLDER, pending counsel and lead approval, with no policy text", (_n, file) => {
    const src = read(file).replace(/\s+/g, " ");
    expect(src).toContain("PLACEHOLDER");
    expect(src).toContain("pending counsel and lead approval");
    expect(src).not.toMatch(/we (collect|store|share|retain)|you agree|governed by|liab/i);
  });
});

describe("Task 2d: the status page is labelled not live and shows no figures", () => {
  it("carries the label, marks every row Sample, and has no digit, percentage, uptime or time", () => {
    // Only the page's own <main>: the shared header and footer carry a copyright year.
    const shown = html(createElement(StatusPage))
      .match(/<main[^]*<\/main>/)![0]
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ");
    expect(STATUS_NOT_LIVE).toBe("Not live: sample status, no real monitoring");
    expect(shown).toContain(STATUS_NOT_LIVE);
    expect(html(createElement(StatusPage)).split(">Sample<").length - 1).toBe(SAMPLE_COMPONENTS.length);
    expect(shown).not.toMatch(/\d/);
    expect(shown).not.toMatch(/%|uptime|ms\b|last checked|updated/i);
  });

  it("is not indexed and sits under the public group", () => {
    expect(read("app/(public)/status/page.tsx")).toContain("robots: { index: false }");
  });
});

describe("Task 3: execution checklist mock steps", () => {
  it("has a list for every one of the 19 catalogue types", () => {
    expect(MOCK_STEP_TYPES).toHaveLength(19);
    const lists = allMockStepLists();
    expect(lists.map((l) => l.typeId)).toEqual(CONTRACT_CATALOGUE.map((t) => t.id));
    for (const l of lists) expect(l.steps.length, l.typeId).toBeGreaterThanOrEqual(4);
  });

  it("states no legal or stamp-duty figure: no digit, rupee sign, 'Rs', 'stamp duty', section or Act", () => {
    for (const l of allMockStepLists()) {
      for (const s of l.steps) {
        expect(s, `${l.typeId}: ${s}`).not.toMatch(/\d|₹|\bRs\b|stamp duty|\bsection\b|\bAct\b|%/i);
      }
    }
  });

  it("marks the list itself, visibly, for each type", () => {
    expect(MOCK_STEPS_LABEL).toBe("Mock steps, not yet checked by an advocate");
    for (const id of ["nda", "vendor", "msa", "employment"] as const) {
      const sample = shapeClientDocument(structuredClone(mockDocuments.find((d) => d.id === "doc-nda-settled-2")!));
      const doc = { ...sample, type: id };
      const shown = text(createElement(MockChecklistSteps, { doc }));
      expect(shown).toContain(MOCK_STEPS_LABEL);
      expect(shown).toContain(mockStepsFor(id)!.typeLabel);
    }
  });

  it("draws nothing for an 'other' document: no list is invented", () => {
    expect(mockStepsFor("other")).toBeNull();
  });

  it("a signed-off document with no generated steps reaches the page as zero applicable steps, and the page then shows the mock list", () => {
    // A signed-off document with nothing generated (what the backend hands over today), built here.
    const bare = { ...structuredClone(mockDocuments.find((d) => d.id === "doc-nda-settled-2")!), executionSteps: [] };
    const shaped = shapeClientDocument(bare);
    expect(shaped.executionSteps.filter((s) => s.applicable)).toHaveLength(0);
    const page = read("app/(client)/documents/[id]/checklist/page.tsx");
    expect(page).toContain("<MockChecklistSteps");
    expect(page).toContain("doc.executionSteps.filter((s) => s.applicable).length === 0 && <MockChecklistSteps");
  });

  it("a document that has real steps gets no mock list beside them", () => {
    const settled = mockDocuments.find((d) => d.id === "doc-nda-settled")!;
    const shaped = shapeClientDocument(structuredClone(settled));
    expect(shaped.executionSteps.filter((s) => s.applicable).length).toBeGreaterThan(0);
  });

  it("shows no '0/0' badge on the Checklist tab when there are no steps, and the real count otherwise", () => {
    const badge = (c: { done: number; total: number }) =>
      documentTabs({ documentId: "d", signedOff: true, checklist: c }).find((t) => t.key === "checklist")!.badge;
    expect(badge({ done: 0, total: 0 })).toBeUndefined();
    expect(badge({ done: 1, total: 3 })).toBe("1/3");
  });
});
