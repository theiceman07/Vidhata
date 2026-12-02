import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ReviewSummaryPanel } from "@/components/domain/review-summary-panel";
import { getReviewSummary } from "@/lib/api/reviewSummary";
import { LAYER_NAMES } from "@/lib/layerNames";
import {
  parseSummaryVariant,
  SUMMARY_VARIANTS,
  type SummaryVariant,
  SUMMARY_CASES,
  SUMMARY_COMPLETENESS_NOT_CHECKED,
  SUMMARY_FAILED_PARTIAL,
  SUMMARY_LIVE_COMPLETE,
  SUMMARY_RULES_UNVERIFIED,
  SUMMARY_STUB,
} from "@/lib/mock/reviewSummary.mock";
import {
  adaptReviewSummary,
  caveatLine,
  COMPLETENESS_NOT_CHECKED_NOTE,
  findingsLine,
  isCleanSummary,
  RULES_UNVERIFIED_NOTE,
  SAMPLE_OUTPUT_NOTE,
  summaryCaveats,
  triageLine,
} from "@/lib/reviewSummary";

(globalThis as { React?: typeof React }).React = React;

const adapt = (raw: unknown) => adaptReviewSummary(raw)!;
const render = (raw: unknown, draft = 2) =>
  renderToStaticMarkup(
    React.createElement(ReviewSummaryPanel, { summary: adaptReviewSummary(raw), clauseCount: 12, draft }),
  );

describe("adaptReviewSummary", () => {
  it("always returns the seven layers in order, filling what the reply left out as not run", () => {
    const s = adapt(SUMMARY_FAILED_PARTIAL);
    expect(s.layers.map((l) => l.name)).toEqual(LAYER_NAMES.map((l) => l.name));
    expect(s.layers.map((l) => l.status)).toEqual(["ran", "ran", "ran", "failed", "not_run", "not_run", "not_run"]);
  });

  it("keeps a recorded count for a layer that ran and none for one that did not", () => {
    const s = adapt(SUMMARY_COMPLETENESS_NOT_CHECKED);
    expect(s.layers[1].status).toBe("skipped");
    expect(s.layers[1].findings).toBeUndefined();
    expect(s.layers[2].findings).toBe(2);
  });

  it("treats a missing or malformed count as not recorded, never as zero", () => {
    const s = adapt({ ...SUMMARY_LIVE_COMPLETE, gate_counts: { passed: "4" }, triage: { high: 1, medium: -1, low: 0 } });
    expect(s.gates).toBeNull();
    expect(s.triage).toBeNull();
  });

  it("reads unknown statuses and unknown layer names as not run and ignores them", () => {
    const s = adapt({ layers: [{ layer: "INTAKE", status: "done" }, { layer: "MYSTERY", status: "ran" }] });
    expect(s.layers.every((l) => l.status === "not_run")).toBe(true);
  });

  it("defaults to the cautious reading: sample, rules unverified, completeness not checked", () => {
    const s = adapt({});
    expect([s.stub, s.rules, s.completeness]).toEqual([true, "unverified", "not_checked"]);
  });

  it("is live only when the reply says so", () => {
    expect(adapt({ mode: "live" }).stub).toBe(false);
    expect(adapt({ mode: "stub" }).stub).toBe(true);
    expect(adapt({ mode: "LIVE " }).stub).toBe(true);
  });

  it("returns null for something that is not an object", () => {
    for (const bad of [null, undefined, "x", 3, []]) expect(adaptReviewSummary(bad)).toBeNull();
  });
});

describe("what the summary says", () => {
  it("every fixture carries the unverified notice; only advocate_verified true removes it", () => {
    expect(summaryCaveats(adapt(SUMMARY_LIVE_COMPLETE))).toEqual([RULES_UNVERIFIED_NOTE]);
    expect(summaryCaveats(adapt(SUMMARY_STUB))).toEqual([
      SAMPLE_OUTPUT_NOTE,
      RULES_UNVERIFIED_NOTE,
      COMPLETENESS_NOT_CHECKED_NOTE,
    ]);
    expect(summaryCaveats(adapt(SUMMARY_RULES_UNVERIFIED))).toEqual([RULES_UNVERIFIED_NOTE]);
    expect(summaryCaveats(adapt(SUMMARY_COMPLETENESS_NOT_CHECKED))).toEqual([
      RULES_UNVERIFIED_NOTE,
      COMPLETENESS_NOT_CHECKED_NOTE,
    ]);
    for (const c of SUMMARY_CASES) expect(isCleanSummary(adapt(c.raw)), c.id).toBe(false);
    expect(summaryCaveats(adapt({ ...SUMMARY_LIVE_COMPLETE, advocate_verified: true }))).toEqual([]);
  });

  it("reads rules as verified only for advocate_verified exactly true", () => {
    expect(adapt(SUMMARY_LIVE_COMPLETE).rules).toBe("unverified");
    for (const v of [false, "true", 1, null, undefined, "verified"]) {
      expect(adapt({ ...SUMMARY_LIVE_COMPLETE, advocate_verified: v }).rules, String(v)).toBe("unverified");
    }
    expect(adapt({ ...SUMMARY_LIVE_COMPLETE, rules_status: "verified" }).rules).toBe("unverified");
    expect(adapt({ ...SUMMARY_LIVE_COMPLETE, advocate_verified: true }).rules).toBe("verified");
  });

  it("joins the notices on one line with a middle dot", () => {
    expect(caveatLine(adapt(SUMMARY_COMPLETENESS_NOT_CHECKED))).toBe(
      `${RULES_UNVERIFIED_NOTE} · ${COMPLETENESS_NOT_CHECKED_NOTE}`,
    );
    expect(caveatLine(adapt({ ...SUMMARY_LIVE_COMPLETE, advocate_verified: true }))).toBe("");
  });

  it("shows triage counts only when the triage layer ran", () => {
    expect(triageLine(adapt(SUMMARY_LIVE_COMPLETE))).toBe("High 1 · Medium 2 · Low 2");
    expect(triageLine(adapt(SUMMARY_FAILED_PARTIAL))).toBe("Triage did not run");
  });

  it("counts findings from the layers that ran, and says when none were recorded", () => {
    expect(findingsLine(adapt(SUMMARY_LIVE_COMPLETE))).toBe("5 findings recorded by the layers that ran");
    expect(findingsLine(adapt({ layers: [] }))).toBe("No finding counts recorded");
  });
});

describe("the panel", () => {
  it("draws all seven layers as chips", () => {
    const html = render(SUMMARY_LIVE_COMPLETE);
    expect((html.match(/data-layer="/g) ?? []).length).toBe(7);
  });

  it("labels stub output as sample and starts folded with the notices in the header", () => {
    const html = render(SUMMARY_STUB);
    expect(html).toContain("Sample output");
    expect(html).toContain(SAMPLE_OUTPUT_NOTE);
    expect(html).not.toMatch(/<details[^>]*\sopen/);
    expect(html.indexOf(SAMPLE_OUTPUT_NOTE)).toBeLessThan(html.indexOf("</summary>"));
  });

  it("says when rules are unverified or completeness was not checked", () => {
    expect(render(SUMMARY_RULES_UNVERIFIED)).toContain(RULES_UNVERIFIED_NOTE);
    expect(render(SUMMARY_COMPLETENESS_NOT_CHECKED)).toContain(COMPLETENESS_NOT_CHECKED_NOTE);
  });

  it("folds the notices into one line, not one element per notice", () => {
    const html = render(SUMMARY_STUB);
    expect((html.match(/data-testid="review-summary-caveats"/g) ?? []).length).toBe(1);
    expect(html).toMatch(/data-testid="review-summary-caveats">[^<]*<\/span>/);
    expect(html).toContain(`${SAMPLE_OUTPUT_NOTE} · ${RULES_UNVERIFIED_NOTE} · ${COMPLETENESS_NOT_CHECKED_NOTE}`);
  });

  it("starts folded for stub, unverified, unchecked and failed, and open only for the live case", () => {
    const open = (raw: unknown) => /<details[^>]*\sopen/.test(render(raw));
    expect(open(SUMMARY_STUB)).toBe(false);
    expect(open(SUMMARY_RULES_UNVERIFIED)).toBe(false);
    expect(open(SUMMARY_COMPLETENESS_NOT_CHECKED)).toBe(false);
    expect(open(SUMMARY_FAILED_PARTIAL)).toBe(false);
    expect(open(SUMMARY_LIVE_COMPLETE)).toBe(true);
  });

  it("lays the four rows on one grid with one label width", () => {
    const html = render(SUMMARY_LIVE_COMPLETE);
    expect(html).toContain("grid-cols-[7rem_minmax(0,1fr)]");
    expect((html.match(/<dt /g) ?? []).length).toBe(4);
    expect(html).not.toContain("sm:grid-cols-2");
  });

  it("shows the unverified notice and the chip on every case, the live fixture included", () => {
    for (const c of SUMMARY_CASES) {
      const html = render(c.raw);
      expect(html, c.id).toContain(RULES_UNVERIFIED_NOTE);
      expect(html, c.id).toContain("Not fully checked");
      expect(html, c.id).not.toContain("All 7 layers ran");
    }
  });

  it("renders the clean state only for a summary with advocate_verified true", () => {
    const verified = render({ ...SUMMARY_LIVE_COMPLETE, advocate_verified: true });
    expect(verified).toContain("All 7 layers ran on the 12 clauses.");
    expect(verified).not.toContain("Not fully checked");
    expect(verified).not.toContain(RULES_UNVERIFIED_NOTE);
    expect(verified).not.toContain("review-summary-caveats");
    expect(isCleanSummary(adapt({ ...SUMMARY_LIVE_COMPLETE, advocate_verified: true }))).toBe(true);
    // Nothing else gets there: not the fixture, not other truthy-looking fields.
    for (const extra of [{}, { advocate_verified: false }, { advocate_verified: "true" }, { rules_status: "verified" }]) {
      const html = render({ ...SUMMARY_LIVE_COMPLETE, ...extra });
      expect(html, JSON.stringify(extra)).not.toContain("All 7 layers ran");
      expect(html, JSON.stringify(extra)).toContain("Not fully checked");
    }
  });

  it("says nothing is recorded, and claims no check ran, when there is no summary", () => {
    const html = renderToStaticMarkup(
      React.createElement(ReviewSummaryPanel, { summary: null, clauseCount: 12, draft: 2 }),
    );
    expect(html).toContain("Not recorded yet");
    expect(html).not.toMatch(/layers ran|shown as ran|all 7/i);
    expect(html).not.toContain("data-layer=");
  });

  it('never says "no issues" or "all clear" for any case, and uses no em dash', () => {
    for (const c of SUMMARY_CASES) {
      const html = render(c.raw);
      expect(html, c.id).not.toMatch(/no issues|all clear|no problems/i);
      expect(html, c.id).not.toContain("—");
      expect(html, c.id).not.toMatch(/lawyer/i);
    }
  });

  it("says zero findings as a count, even when the checks were unverified", () => {
    const zero = { ...SUMMARY_RULES_UNVERIFIED, layers: SUMMARY_RULES_UNVERIFIED.layers!.map((l) => ({ ...l, findings: 0 })) };
    const html = render(zero);
    expect(html).toContain("0 findings recorded by the layers that ran");
    expect(html).toContain(RULES_UNVERIFIED_NOTE);
  });
});

describe("getReviewSummary", () => {
  it("reads a recorded document through the adapter and has nothing for an unknown one", async () => {
    const s = await getReviewSummary("doc-msa-pending");
    expect(s?.rules).toBe("unverified");
    expect(s?.layers).toHaveLength(7);
    expect(await getReviewSummary("doc-unknown")).toBeNull();
  });
});

describe("source hygiene", () => {
  const files = [
    "lib/reviewSummary.ts",
    "lib/api/reviewSummary.ts",
    "lib/mock/reviewSummary.mock.ts",
    "components/domain/review-summary-panel.tsx",
  ];
  it("has no em dash, no literal stub marker and no 'lawyer' in the new files", () => {
    for (const f of files) {
      const src = readFileSync(path.join(__dirname, "..", f), "utf8");
      expect(src, f).not.toContain("—");
      expect(src, f).not.toContain("[" + "STUB" + "]");
      expect(src, f).not.toMatch(/lawyer/i);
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
      expect(by.live?.stub, id).toBe(false);
      expect(by.stub?.stub, id).toBe(true);
      expect(by.unverified?.rules, id).toBe("unverified");
      expect(by.unchecked?.completeness, id).toBe("not_checked");
      expect(by.failed?.layers[3].status, id).toBe("failed");
    }
  });

  it("keeps the per-document fixture when the value is absent or unknown", async () => {
    for (const v of [undefined, null, "", "nonsense"]) {
      expect((await getReviewSummary("doc-msa-pending", v))?.rules).toBe("unverified");
      expect((await getReviewSummary("doc-employment-rereview", v))?.stub).toBe(false);
    }
    expect(await getReviewSummary("doc-unknown", "nonsense")).toBeNull();
  });
});

describe("sample label and draft number", () => {
  it("a live reply shows no sample marker and no 'shown as ran' wording", () => {
    const html = render(SUMMARY_LIVE_COMPLETE);
    expect(html).not.toContain("Sample output");
    expect(html).not.toMatch(/Sample:|shown as ran/);
    expect(html).toContain("7 of 7 layers ran on the 12 clauses.");
  });

  it("a stub reply is still labelled, and says the layers are shown as ran", () => {
    const html = render(SUMMARY_STUB);
    expect(html).toContain("Sample output");
    expect(html).toContain("shown as ran");
  });

  it("shows the page's draft number, whatever draft the reply carries", () => {
    expect(SUMMARY_LIVE_COMPLETE.draft_version).toBe(2);
    expect(render(SUMMARY_LIVE_COMPLETE, 1)).toContain("Draft 1");
    expect(render(SUMMARY_LIVE_COMPLETE, 1)).not.toContain("Draft 2");
  });
});
