import { describe, expect, it } from "vitest";
import { NO_FINDINGS_RECORDED, NOT_RECORDED } from "./copy";
import { buildReport, type ReportSection } from "./report";

const section = (s: ReportSection[], id: string) => s.find((x) => x.id === id)!;
const value = (s: ReportSection[], id: string, label: string) => section(s, id).rows.find((r) => r.label === label)?.value;
const allText = (s: ReportSection[]) => JSON.stringify(s);

const FULL = {
  reviewed: true,
  mode: "demo",
  layers: [
    { key: "R3_R4_R5_rules", ran: true, status: "not_assessed", skipped: 31, review_status: "no_rules_verified", completeness_status: "skipped_unverified_in_strict_mode" },
    { key: "R7_asymmetry", ran: true, status: "partial", score: 2.5, attribution_share: 0.69, checks: { checks_not_assessed: 2 } },
    { key: "R8_citation_gate", ran: true, status: "completed", in_force_unverified: 3, entailment_not_verified: 0 },
  ],
  gate: { screened: 4, passed: 3, blocked: 1, corpus: "stub" },
  triage: { tier: "enhanced", score: 4.75, provisional: true, not_assessed_layers: ["R3_R4_R5_rules"] },
  evidence: { findings: 3, evidenced: 2, not_evidenced: 1 },
  notes: ["A note from the server."],
};

describe("report sections", () => {
  it.each([null, {}, "nonsense"])("say not recorded yet for everything when the reply is %j", (raw) => {
    const report = buildReport(raw, { findings: 2, unverified: 2 });
    for (const s of report) {
      for (const row of s.rows) {
        if (s.id === "findings") continue; // counted from the list on screen, not from the summary
        expect(row.value, `${s.id}: ${row.label}`).toBe(NOT_RECORDED);
      }
      if (s.items) expect(s.items).toEqual([NOT_RECORDED]);
    }
  });

  it("never shows an empty findings list as clean", () => {
    const report = buildReport(FULL, { findings: 0, unverified: 0 });
    expect(section(report, "findings").rows).toEqual([{ label: "Findings listed", value: NO_FINDINGS_RECORDED }]);
    expect(NO_FINDINGS_RECORDED).toBe("No findings recorded. This does not mean the document was checked.");
  });

  it("shows the in-force and entailment unverified counts the server returns, zero included", () => {
    const report = buildReport(FULL, { findings: 3, unverified: 3 });
    expect(value(report, "verification", "In-force status not verified")).toBe("3");
    expect(value(report, "verification", "Support for the finding (entailment) not verified")).toBe("0");
  });

  it("says not recorded yet for each count the server leaves out", () => {
    const report = buildReport({ ...FULL, layers: [{ key: "R8_citation_gate", status: "completed" }] }, { findings: 1, unverified: 1 });
    expect(value(report, "verification", "In-force status not verified")).toBe(NOT_RECORDED);
    expect(value(report, "verification", "Support for the finding (entailment) not verified")).toBe(NOT_RECORDED);
    expect(value(report, "layers", "Rules")).toBe(NOT_RECORDED);
  });

  it("lists what was not assessed", () => {
    const items = section(buildReport(FULL, { findings: 3, unverified: 3 }), "not-assessed").items!;
    expect(items).toEqual(["Rules: layer not assessed", "Rules skipped: 31", "Risk asymmetry checks not assessed: 2"]);
  });

  it("does not read an empty not-assessed list as everything checked", () => {
    const report = buildReport({ reviewed: true, layers: [], triage: { not_assessed_layers: [] } }, { findings: 0, unverified: 0 });
    expect(section(report, "not-assessed").items).toEqual([NOT_RECORDED]);
  });

  it("carries no percentage, score or compliance wording", () => {
    const text = allText(buildReport(FULL, { findings: 3, unverified: 3 }));
    expect(text).not.toMatch(/%|compliant|passed all|clean|0\.69|4\.75|2\.5|lawyer/i);
  });
});
