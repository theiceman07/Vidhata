import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ReviewSummaryPanel } from "@/components/domain/review-summary-panel";
import { getReviewSummary } from "@/lib/api/reviewSummary";
import {
  parseSummaryVariant,
  SUMMARY_CASES,
  SUMMARY_COMPLETENESS_SKIPPED,
  SUMMARY_FAILED,
  SUMMARY_LIVE_VERIFIED,
  SUMMARY_RULES_UNVERIFIED,
  SUMMARY_STUB_CORPUS,
  SUMMARY_VARIANTS,
  type SummaryVariant,
} from "@/lib/mock/reviewSummary.mock";
import {
  adaptReviewSummary,
  ASSESSED_IS_TERMINAL,
  caveatLine,
  completenessChecked,
  completenessLine,
  COMPLETENESS_NO_LIST_NOTE,
  COMPLETENESS_NOT_CHECKED_NOTE,
  COMPLETENESS_UNVERIFIED_NOTE,
  GATE_CORPUS_UNKNOWN_NOTE,
  GATE_STUB_NOTE,
  layersNotCompleted,
  findingsLine,
  FOR_ADVOCATE_REVIEW_LABEL,
  isCleanSummary,
  layersHeadline,
  RULES_UNVERIFIED_NOTE,
  rulesVerified,
  STUB_CORPUS_NOTE,
  SUMMARY_LAYERS,
  summaryCaveats,
  triageLine,
  type ReviewSummaryWire,
} from "@/lib/reviewSummary";

(globalThis as { React?: typeof React }).React = React;

const adapt = (raw: unknown) => adaptReviewSummary(raw)!;
const render = (raw: unknown, draft = 2) =>
  renderToStaticMarkup(
    React.createElement(ReviewSummaryPanel, { summary: adaptReviewSummary(raw), clauseCount: 12, draft }),
  );
const isOpen = (html: string) => /<details[^>]*\sopen/.test(html);
const toneOf = (raw: unknown, key: string) => adapt(raw).layers.find((l) => l.key === key)!.tone;
const withRules = (patch: Record<string, unknown>): ReviewSummaryWire => ({
  ...SUMMARY_LIVE_VERIFIED,
  layers: SUMMARY_LIVE_VERIFIED.layers!.map((l) => (l.key === "R3_R4_R5_rules" ? { ...l, ...patch } : l)),
});
const notClean = SUMMARY_CASES.filter((c) => c.id !== "live-verified");

describe("adaptReviewSummary", () => {
  it("always returns the six layers in order, filling what the reply left out as not run", () => {
    const s = adapt(SUMMARY_FAILED);
    expect(s.layers.map((l) => l.key)).toEqual(SUMMARY_LAYERS.map((l) => l.key));
    expect(s.layers.map((l) => l.status)).toEqual(["completed", "completed", "failed", "not_run", "not_run", "not_run"]);
  });

  it("reads ran:false as not run whatever status word came with it, and keeps no count for it", () => {
    const s = adapt({ layers: [{ key: "R6_consistency", ran: false, status: "completed", findings: 4 }] });
    const layer = s.layers.find((l) => l.key === "R6_consistency")!;
    expect(layer.status).toBe("not_run");
    expect(layer.findings).toBeUndefined();
  });

  it("reads an unknown or missing status word as unrecognised, neutral and not completed, and ignores unknown keys", () => {
    for (const status of ["done", "COMPLETED", "ok", "", 3, null, undefined]) {
      const s = adapt({ layers: [{ key: "R2_intake", ran: true, status }, { key: "MYSTERY", ran: true, status: "completed" }] });
      expect(s.layers[0].status, String(status)).toBe("unrecognised");
      expect(s.layers[0].tone, String(status)).toBe("neutral");
      expect(s.layers[0].completed, String(status)).toBe(false);
      expect(s.layers.slice(1).every((l) => l.status === "not_run")).toBe(true);
    }
  });

  it("draws an unrecognised status as neutral with the text status not recognised, never green", () => {
    const raw = {
      ...SUMMARY_LIVE_VERIFIED,
      layers: SUMMARY_LIVE_VERIFIED.layers!.map((l) => (l.key === "R6_consistency" ? { ...l, status: "finished" } : l)),
    };
    const html = render(raw);
    expect(html).toMatch(/data-layer="R6_consistency" data-status="unrecognised" data-tone="neutral"/);
    expect(html).toMatch(/Status not recognised/i);
    expect(html).not.toContain("All 6 layers completed");
    expect((html.match(/data-tone="done"/g) ?? []).length).toBe(5);
  });

  it("treats a missing or malformed count as not recorded, never as zero", () => {
    const s = adapt({ layers: [{ key: "R6_consistency", ran: true, status: "completed", findings: -1 }], gate: { passed: "4" } });
    expect(s.layers[2].findings).toBeUndefined();
    expect(s.gate).toBeNull();
  });

  it("reads the mode and the gate corpus, and nothing else as either", () => {
    expect(adapt({ mode: "advocate_review" }).mode).toBe("advocate_review");
    expect(adapt({ mode: "strict" }).mode).toBe("strict");
    expect(adapt({ mode: "ADVOCATE_REVIEW" }).mode).toBeNull();
    expect(adapt(SUMMARY_STUB_CORPUS).gate?.corpus).toBe("stub");
    expect(adapt(SUMMARY_LIVE_VERIFIED).gate?.corpus).toBe("database");
    expect(adapt({ gate: { screened: 1, passed: 1, blocked: 0, corpus: "elsewhere" } }).gate?.corpus).toBeNull();
  });

  it("defaults to the cautious reading: rules unverified, completeness not checked", () => {
    const s = adapt({});
    expect(rulesVerified(s)).toBe(false);
    expect(completenessChecked(s)).toBe(false);
    expect(s.layers.every((l) => l.status === "not_run")).toBe(true);
  });

  it("returns null for something that is not an object", () => {
    for (const bad of [null, undefined, "x", 3, []]) expect(adaptReviewSummary(bad)).toBeNull();
  });
});

describe("verified means review_status complete", () => {
  it("is verified only for review_status exactly complete", () => {
    expect(rulesVerified(adapt(SUMMARY_LIVE_VERIFIED))).toBe(true);
    for (const v of ["partial_unverified_rules", "no_rules_verified", "Complete", "verified", true, null, undefined]) {
      expect(rulesVerified(adapt(withRules({ review_status: v }))), String(v)).toBe(false);
    }
  });

  it("ignores the removed advocate_verified field and any top-level verified flag", () => {
    for (const extra of [{ advocate_verified: true }, { rules_status: "verified" }, { verified: true }]) {
      expect(rulesVerified(adapt({ ...SUMMARY_STUB_CORPUS, ...extra })), JSON.stringify(extra)).toBe(false);
    }
  });

  it("draws a layer green only when it concluded, and the rules layer only when review_status is complete", () => {
    expect(adapt(SUMMARY_LIVE_VERIFIED).layers.map((l) => l.tone)).toEqual(Array(6).fill("done"));
    expect(toneOf(withRules({ review_status: "partial_unverified_rules" }), "R3_R4_R5_rules")).toBe("caution");
    expect(toneOf(withRules({ review_status: "no_rules_verified" }), "R3_R4_R5_rules")).toBe("caution");
    const tone = (status: string) => toneOf({ layers: [{ key: "R6_consistency", ran: true, status }] }, "R6_consistency");
    expect([tone("partial"), tone("deferred"), tone("failed")]).toEqual(["caution", "caution", "caution"]);
    expect([tone("not_assessed"), tone("nonsense")]).toEqual(["neutral", "neutral"]);
    expect(tone("completed")).toBe("done");
  });

  it("counts assessed on the asymmetry layer as concluded: green and completed", () => {
    expect(ASSESSED_IS_TERMINAL).toBe(true);
    const raw = { layers: [{ key: "R7_asymmetry", ran: true, status: "assessed" }] };
    const layer = (r: ReturnType<typeof adaptReviewSummary>) => r!.layers.find((l) => l.key === "R7_asymmetry")!;
    expect(layer(adaptReviewSummary(raw))).toMatchObject({ status: "assessed", tone: "done", completed: true });
    expect(layer(adaptReviewSummary(raw, { assessedIsTerminal: false }))).toMatchObject({ tone: "neutral", completed: false });
  });

  it("keeps assessed on any other layer neutral and not completed, and it blocks completeness", () => {
    for (const { key } of SUMMARY_LAYERS.filter((l) => l.key !== "R7_asymmetry")) {
      const raw = {
        ...SUMMARY_LIVE_VERIFIED,
        layers: SUMMARY_LIVE_VERIFIED.layers!.map((l) => (l.key === key ? { ...l, status: "assessed" } : l)),
      };
      expect(adapt(raw).layers.find((l) => l.key === key), key).toMatchObject({ status: "assessed", tone: "neutral", completed: false });
      expect(completenessLine(adapt(raw)), key).toBe("Completeness not confirmed: 1 layer did not complete.");
      expect(isCleanSummary(adapt(raw)), key).toBe(false);
    }
  });

  it("shows Completeness checked on the live fixture, whose asymmetry layer is assessed", () => {
    for (const fixture of [SUMMARY_LIVE_VERIFIED, SUMMARY_COMPLETENESS_SKIPPED]) {
      expect(fixture.layers!.find((l) => l.key === "R7_asymmetry")!.status).toBe("assessed");
    }
    expect(completenessLine(adapt(SUMMARY_LIVE_VERIFIED))).toBe("Completeness checked");
    expect(render(SUMMARY_LIVE_VERIFIED)).toContain("Completeness checked");
  });

  it("is blocked by any completeness_status other than checked", () => {
    for (const completeness_status of ["skipped_unverified_in_strict_mode", "no_required_clause_list", "Checked", undefined]) {
      const raw = withRules({ completeness_status });
      expect(completenessChecked(adapt(raw)), String(completeness_status)).toBe(false);
      expect(render(raw), String(completeness_status)).not.toContain("Completeness checked");
    }
  });

  it("does not count a concluded assessed layer twice in the headline", () => {
    expect(layersHeadline(adapt(SUMMARY_RULES_UNVERIFIED), 12)).toBe("5 of 6 layers completed, 1 partial.");
  });

  it("never draws the citation gate green on a stub or unrecorded corpus, and puts a note on the chip", () => {
    const gateTone = (gate: unknown) =>
      adapt({ ...SUMMARY_LIVE_VERIFIED, gate }).layers.find((l) => l.key === "R8_citation_gate")!;
    expect(gateTone({ screened: 1, passed: 1, blocked: 0, corpus: "database" })).toMatchObject({ tone: "done" });
    expect(gateTone({ screened: 1, passed: 1, blocked: 0, corpus: "stub" })).toMatchObject({ tone: "caution", note: GATE_STUB_NOTE });
    expect(gateTone({ screened: 1, passed: 1, blocked: 0 })).toMatchObject({ tone: "caution", note: GATE_CORPUS_UNKNOWN_NOTE });
    expect(gateTone(undefined)).toMatchObject({ tone: "caution" });
    const stub = render(SUMMARY_STUB_CORPUS);
    expect(stub).toMatch(/data-layer="R8_citation_gate" data-status="completed" data-tone="caution"/);
    expect(stub).toContain('data-testid="layer-note">' + GATE_STUB_NOTE);
    expect(render(SUMMARY_LIVE_VERIFIED)).not.toContain("layer-note");
    // Even a stub corpus with everything else verified is not the clean state.
    const verifiedStub = { ...SUMMARY_LIVE_VERIFIED, gate: { screened: 1, passed: 1, blocked: 0, corpus: "stub" } };
    expect(isCleanSummary(adapt(verifiedStub))).toBe(false);
    expect(render(verifiedStub)).toContain("Not fully checked");
  });
});

describe("what the summary says", () => {
  it("only the live-verified fixture is clean; every other case carries a notice", () => {
    expect(isCleanSummary(adapt(SUMMARY_LIVE_VERIFIED))).toBe(true);
    expect(summaryCaveats(adapt(SUMMARY_LIVE_VERIFIED))).toEqual([]);
    for (const c of notClean) {
      expect(isCleanSummary(adapt(c.raw)), c.id).toBe(false);
      expect(summaryCaveats(adapt(c.raw)).length, c.id).toBeGreaterThan(0);
    }
  });

  it("says completeness was checked only when all six layers completed, review_status is complete AND completeness_status is checked", () => {
    expect(completenessLine(adapt(SUMMARY_LIVE_VERIFIED))).toBe("Completeness checked");
    // All six completed, rules layer not verified or completeness not checked: the existing wordings.
    expect(completenessLine(adapt(withRules({ review_status: "partial_unverified_rules" })))).toBe(COMPLETENESS_UNVERIFIED_NOTE);
    expect(completenessLine(adapt(withRules({ review_status: "no_rules_verified" })))).toBe(COMPLETENESS_UNVERIFIED_NOTE);
    expect(completenessLine(adapt(withRules({ completeness_status: "no_required_clause_list" })))).toBe(COMPLETENESS_NO_LIST_NOTE);
    expect(completenessLine(adapt(withRules({ completeness_status: "skipped_unverified_in_strict_mode" })))).toBe(
      COMPLETENESS_NOT_CHECKED_NOTE,
    );
    expect(completenessLine(adapt(withRules({ completeness_status: undefined })))).toBe(COMPLETENESS_NOT_CHECKED_NOTE);
    for (const patch of [
      { review_status: "partial_unverified_rules" },
      { review_status: "no_rules_verified" },
      { completeness_status: "no_required_clause_list" },
      { completeness_status: undefined },
    ]) {
      expect(completenessChecked(adapt(withRules(patch))), JSON.stringify(patch)).toBe(false);
    }
  });

  it("says Completeness not confirmed: N layers did not complete when any layer did not, whatever the rules say", () => {
    expect(completenessLine(adapt(SUMMARY_STUB_CORPUS))).toBe("Completeness not confirmed: 2 layers did not complete.");
    expect(completenessLine(adapt(SUMMARY_RULES_UNVERIFIED))).toBe("Completeness not confirmed: 1 layer did not complete.");
    expect(completenessLine(adapt(SUMMARY_FAILED))).toBe("Completeness not confirmed: 4 layers did not complete.");
    // Rules verified and completeness_status checked, but one layer is partial: not confirmed.
    const raw = {
      ...SUMMARY_LIVE_VERIFIED,
      layers: SUMMARY_LIVE_VERIFIED.layers!.map((l) => (l.key === "R6_consistency" ? { ...l, status: "partial" } : l)),
    };
    expect(completenessChecked(adapt(raw))).toBe(false);
    expect(completenessLine(adapt(raw))).toBe("Completeness not confirmed: 1 layer did not complete.");
    expect(render(raw)).toContain("Completeness not confirmed: 1 layer did not complete.");
    expect(render(raw)).not.toContain("Completeness checked");
    // The count includes not run and unrecognised layers.
    expect(layersNotCompleted(adapt({ layers: [{ key: "R2_intake", ran: true, status: "completed" }] }))).toBe(5);
    expect(completenessLine(adapt(SUMMARY_COMPLETENESS_SKIPPED))).toBe(COMPLETENESS_NO_LIST_NOTE);
  });

  it('the words "Completeness checked" appear in no fixture but the fully verified one', () => {
    for (const c of notClean) expect(render(c.raw), c.id).not.toMatch(/Completeness checked/);
    expect(render(SUMMARY_LIVE_VERIFIED)).toContain("Completeness checked");
  });

  it("reads zero findings on unverified rules as nothing checked, never as no issues", () => {
    const zero = adapt({ ...SUMMARY_STUB_CORPUS, layers: SUMMARY_STUB_CORPUS.layers!.map((l) => ({ ...l, findings: 0 })) });
    expect(findingsLine(zero)).toBe("Rules not yet verified; nothing was checked");
    expect(findingsLine(adapt(SUMMARY_RULES_UNVERIFIED))).toBe("5 findings recorded, on rules not yet verified");
    expect(findingsLine(adapt(SUMMARY_LIVE_VERIFIED))).toBe("4 findings recorded by the layers that ran");
  });

  it("names the stub corpus and a failed layer in the notices", () => {
    expect(summaryCaveats(adapt(SUMMARY_STUB_CORPUS))).toEqual([RULES_UNVERIFIED_NOTE, STUB_CORPUS_NOTE]);
    expect(summaryCaveats(adapt(SUMMARY_FAILED)).join(" ")).toContain("did not finish");
  });

  it("joins the notices on one line with a middle dot", () => {
    expect(caveatLine(adapt(SUMMARY_STUB_CORPUS))).toBe(`${RULES_UNVERIFIED_NOTE} · ${STUB_CORPUS_NOTE}`);
    expect(caveatLine(adapt(SUMMARY_LIVE_VERIFIED))).toBe("");
  });

  it("says the all-layers sentence only for the clean state", () => {
    expect(layersHeadline(adapt(SUMMARY_LIVE_VERIFIED), 12)).toBe("All 6 layers completed on the 12 clauses.");
    for (const c of notClean) expect(layersHeadline(adapt(c.raw), 12), c.id).not.toMatch(/all 6/i);
    expect(layersHeadline(adapt(SUMMARY_STUB_CORPUS), 12)).toBe("3 of 6 layers completed, 1 partial, 1 not assessed, 1 not confirmed.");
  });

  it("reads the triage tier, and says triage did not run when it did not", () => {
    expect(triageLine(adapt(SUMMARY_LIVE_VERIFIED))).toBe("Standard review tier");
    expect(triageLine(adapt(SUMMARY_STUB_CORPUS))).toBe("Enhanced review tier · provisional");
    expect(triageLine(adapt(SUMMARY_FAILED))).toBe("Triage did not run");
  });
});

describe("the panel", () => {
  it("draws six layer chips with a status label each", () => {
    const html = render(SUMMARY_STUB_CORPUS);
    expect((html.match(/data-layer="/g) ?? []).length).toBe(6);
    for (const word of ["Completed", "Partial", "Not assessed"]) expect(html).toContain(word);
  });

  it("is green only on layers that concluded, and the rules layer is not green on unverified rules", () => {
    const green = (html: string) => (html.match(/data-tone="done"/g) ?? []).length;
    expect(green(render(SUMMARY_LIVE_VERIFIED))).toBe(6);
    expect(green(render(SUMMARY_STUB_CORPUS))).toBe(3);
    expect(render(withRules({ review_status: "no_rules_verified" }))).toMatch(
      /data-layer="R3_R4_R5_rules" data-status="completed" data-tone="caution"/,
    );
  });

  it("starts open only for the clean state; every other case starts folded with its notices in the header", () => {
    expect(isOpen(render(SUMMARY_LIVE_VERIFIED))).toBe(true);
    for (const c of notClean) {
      const html = render(c.raw);
      expect(isOpen(html), c.id).toBe(false);
      expect(html.indexOf('data-testid="review-summary-caveats"'), c.id).toBeGreaterThan(-1);
      expect(html.indexOf('data-testid="review-summary-caveats"'), c.id).toBeLessThan(html.indexOf("</summary>"));
    }
  });

  it("folds the notices into one line, not one element per notice", () => {
    const html = render(SUMMARY_STUB_CORPUS);
    expect((html.match(/data-testid="review-summary-caveats"/g) ?? []).length).toBe(1);
    expect(html).toMatch(/data-testid="review-summary-caveats">[^<]*<\/span>/);
    expect(html).toContain(`${RULES_UNVERIFIED_NOTE} · ${STUB_CORPUS_NOTE}`);
  });

  it("lays four rows on one grid with one label width", () => {
    const html = render(SUMMARY_LIVE_VERIFIED);
    expect(html).toContain("grid-cols-[7rem_minmax(0,1fr)]");
    expect((html.match(/<dt /g) ?? []).length).toBe(4);
  });

  it("shows the Not fully checked chip on every case but the clean one, and the unverified notice where rules are unverified", () => {
    for (const c of notClean) expect(render(c.raw), c.id).toContain("Not fully checked");
    for (const id of ["stub-corpus", "rules-unverified"]) {
      expect(render(SUMMARY_CASES.find((c) => c.id === id)!.raw), id).toContain(RULES_UNVERIFIED_NOTE);
    }
  });

  it("renders the clean state only for a rules layer with review_status complete and completeness checked", () => {
    const clean = render(SUMMARY_LIVE_VERIFIED);
    expect(clean).toContain("All 6 layers completed on the 12 clauses.");
    expect(clean).not.toContain("Not fully checked");
    expect(clean).not.toContain("review-summary-caveats");
    for (const patch of [
      { review_status: "partial_unverified_rules" },
      { review_status: "no_rules_verified" },
      { completeness_status: "no_required_clause_list" },
      { completeness_status: "skipped_unverified_in_strict_mode" },
    ]) {
      const html = render(withRules(patch));
      expect(html, JSON.stringify(patch)).not.toContain("All 6 layers completed");
      expect(html, JSON.stringify(patch)).toContain("Not fully checked");
    }
    expect(render({ ...SUMMARY_STUB_CORPUS, advocate_verified: true })).not.toContain("All 6 layers completed");
  });

  it("labels advocate_review mode For advocate review, and strict mode not", () => {
    expect(render(SUMMARY_RULES_UNVERIFIED)).toContain(FOR_ADVOCATE_REVIEW_LABEL);
    expect(render(SUMMARY_STUB_CORPUS)).not.toContain(FOR_ADVOCATE_REVIEW_LABEL);
    expect(render(SUMMARY_LIVE_VERIFIED)).not.toContain(FOR_ADVOCATE_REVIEW_LABEL);
  });

  it("says nothing is recorded, and claims no check ran, when there is no summary", () => {
    const html = renderToStaticMarkup(React.createElement(ReviewSummaryPanel, { summary: null, clauseCount: 12, draft: 2 }));
    expect(html).toContain("Not recorded yet");
    expect(html).not.toMatch(/layers completed|all 6/i);
    expect(html).not.toContain("data-layer=");
  });

  it('never says "no issues" or "all clear" for any case, and uses no em dash or "lawyer"', () => {
    for (const c of SUMMARY_CASES) {
      const html = render(c.raw);
      expect(html, c.id).not.toMatch(/no issues|all clear|no problems/i);
      expect(html, c.id).not.toContain("—");
      expect(html, c.id).not.toMatch(/lawyer/i);
    }
  });

  it("shows the page's draft number", () => {
    expect(render(SUMMARY_LIVE_VERIFIED, 1)).toContain("Draft 1");
    expect(render(SUMMARY_LIVE_VERIFIED, 1)).not.toContain("Draft 2");
  });
});

describe("getReviewSummary", () => {
  it("reads a recorded document through the adapter and has nothing for an unknown one", async () => {
    const s = await getReviewSummary("doc-msa-pending");
    expect(s?.gate?.corpus).toBe("stub");
    expect(s?.layers).toHaveLength(6);
    expect(await getReviewSummary("doc-unknown")).toBeNull();
  });

  it("makes no network request", async () => {
    const original = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (() => {
      calls += 1;
      return Promise.reject(new Error("no network"));
    }) as typeof fetch;
    try {
      await getReviewSummary("doc-msa-pending", "live");
    } finally {
      globalThis.fetch = original;
    }
    expect(calls).toBe(0);
  });
});

describe("source hygiene", () => {
  const files = [
    "lib/reviewSummary.ts",
    "lib/api/reviewSummary.ts",
    "lib/mock/reviewSummary.mock.ts",
    "components/domain/review-summary-panel.tsx",
  ];
  it("has no em dash, no literal stub marker, no 'lawyer' and no advocate_verified in the files", () => {
    for (const f of files) {
      const src = readFileSync(path.join(__dirname, "..", f), "utf8");
      expect(src, f).not.toContain("—");
      expect(src, f).not.toContain("[" + "STUB" + "]");
      expect(src, f).not.toMatch(/lawyer/i);
      expect(src, f).not.toContain("advocate_verified");
    }
  });
});

describe("the ?layers= variants (mock mode)", () => {
  const MOCK_DOCS = ["doc-msa-pending", "doc-employment-rereview", "doc-vendor-revision"];

  it("parses only the five known values", () => {
    expect(["live", "stub", "unverified", "unchecked", "failed"].map(parseSummaryVariant)).toEqual([
      "live",
      "stub",
      "unverified",
      "unchecked",
      "failed",
    ]);
    for (const bad of [null, undefined, "", "LIVE", "toString", "__proto__", "constructor", "x"]) {
      expect(parseSummaryVariant(bad), String(bad)).toBeNull();
    }
  });

  it("reaches all five cases on each of the three mock documents", async () => {
    for (const id of MOCK_DOCS) {
      const got = await Promise.all(
        (Object.keys(SUMMARY_VARIANTS) as SummaryVariant[]).map(async (v) => [v, await getReviewSummary(id, v)] as const),
      );
      const by = Object.fromEntries(got);
      expect(by.live && isCleanSummary(by.live), id).toBe(true);
      expect(by.stub?.gate?.corpus, id).toBe("stub");
      expect(by.unverified?.mode, id).toBe("advocate_review");
      expect(by.unchecked?.rules.completeness, id).toBe("no_required_clause_list");
      expect(by.failed?.layers[2].status, id).toBe("failed");
    }
  });

  it("keeps the per-document fixture when the value is absent or unknown", async () => {
    for (const v of [undefined, null, "", "nonsense"]) {
      expect((await getReviewSummary("doc-msa-pending", v))?.gate?.corpus).toBe("stub");
      const clean = await getReviewSummary("doc-employment-rereview", v);
      expect(clean && isCleanSummary(clean)).toBe(true);
    }
    expect(await getReviewSummary("doc-unknown", "nonsense")).toBeNull();
  });
});
