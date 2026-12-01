import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LAYER_NAMES } from "@/lib/layerNames";
import { clientVisibleFindings } from "@/lib/findings";
import { shapeClientFindings } from "@/lib/api/client/shape-findings";
import { getMockDocumentById, NO_STATUTORY_SOURCE } from "@/lib/mock/documents.mock";
import {
  DASH,
  MOCK_FINDING_ROWS,
  NO_SOURCE_TEXT,
  findingFromRow,
  findingsFromRows,
  type FindingRow,
} from "@/lib/mock/findings.mock";

const read = (...p: string[]) => readFileSync(path.join(__dirname, "..", ...p), "utf8");
const ROW_KEYS = [
  "adjudicated_at", "advocate_notes", "citation", "citation_type", "clause_reference", "description",
  "finding_id", "layer", "layer_name", "origin", "remedy_suggested", "rule_applied", "severity", "status", "version_no",
];

describe("the findings mock rows (GET /documents/{id}/findings, section 4)", () => {
  it("carry exactly the fields of the agreed shape, on every row", () => {
    for (const row of MOCK_FINDING_ROWS) expect(Object.keys(row).sort()).toEqual(ROW_KEYS);
  });

  it("give an agent row a layer number 0 to 6 and the matching layer name", () => {
    for (const row of MOCK_FINDING_ROWS.filter((r) => r.origin === "agent")) {
      expect(Number.isInteger(row.layer)).toBe(true);
      expect(LAYER_NAMES[row.layer as number].name).toBe(row.layer_name);
    }
  });

  it("leave an advocate-added row with no layer, and every nullable field null, never text", () => {
    const added = MOCK_FINDING_ROWS.filter((r) => r.origin === "advocate");
    expect(added.length).toBeGreaterThan(0);
    for (const row of added) {
      expect(row.layer).toBeNull();
      expect(row.layer_name).toBeNull();
      expect(row.status).toBe("added");
      expect(row.clause_reference).toBeNull();
      expect(row.rule_applied).toBeNull();
      expect(row.remedy_suggested).toBeNull();
      expect(row.citation).toBeNull();
      expect(row.citation_type).toBeNull();
    }
  });

  it("show every status once and use no [STUB] wording", () => {
    expect(new Set(MOCK_FINDING_ROWS.map((r) => r.status))).toEqual(new Set(["pending", "confirmed", "overridden", "added"]));
    expect(JSON.stringify(MOCK_FINDING_ROWS)).not.toContain("[STUB]");
  });

  it("say 'No statutory source' in the same words as the document fixtures", () => {
    expect(NO_SOURCE_TEXT).toBe(NO_STATUTORY_SOURCE);
  });
});

describe("a row as the screens' finding", () => {
  const [pending, confirmed, overridden, added] = findingsFromRows(MOCK_FINDING_ROWS);

  it("maps the agent fields across and numbers by position", () => {
    expect(pending).toMatchObject({ number: "01", source: "pipeline", layer: 1, ruleApplied: "NDA_GOVERNING_LAW_MISSING", disposition: "pending" });
    expect(confirmed).toMatchObject({ layer: 3, disposition: "confirmed", resolvedAt: "2026-09-30T07:22:00.000Z" });
    expect(overridden.disposition).toBe("overridden");
    expect(overridden.overrideNote).toMatch(/mutual NDA/);
  });

  it("marks an advocate-added row as the advocate's and gives it no rule, remedy or citation", () => {
    expect(added).toMatchObject({ source: "advocate", ruleApplied: "", remedySuggested: "", citation: "", clientNumber: null });
    expect(added.clauseReference).toBe(DASH);
    expect(added.disposition).toBe("confirmed");
  });

  it("refuses an agent row with no layer, or with a layer that is not its name", () => {
    const base = MOCK_FINDING_ROWS[0];
    expect(() => findingFromRow({ ...base, layer: null, layer_name: null }, "01")).toThrow(/no layer/);
    expect(() => findingFromRow({ ...base, layer: 2, layer_name: "COMPLETENESS" } as FindingRow, "01")).toThrow(/not COMPLETENESS/);
  });
});

describe("the review document in mock mode", () => {
  const doc = getMockDocumentById("doc-nda-first-pass")!;

  it("holds the rows' findings, in order", () => {
    expect(doc.findings.map((f) => f.findingId)).toEqual(MOCK_FINDING_ROWS.map((r) => r.finding_id));
  });

  it("is claimed by an advocate and under review, so the review page opens it", () => {
    expect(doc.status).toBe("under_review");
    expect(doc.advocate).not.toBeNull();
  });
});

describe("the client's view of those findings (no layer, no rule)", () => {
  const doc = getMockDocumentById("doc-nda-first-pass")!;
  const shaped = shapeClientFindings(doc);

  it("is handed no layer, rule, citation type or advocate note", () => {
    expect(shaped.length).toBeGreaterThan(0);
    for (const f of shaped) {
      expect(f).not.toHaveProperty("layer");
      expect(f).not.toHaveProperty("ruleApplied");
      expect(f).not.toHaveProperty("layer_name");
      expect(f).not.toHaveProperty("rule_applied");
    }
  });

  it("is the findings the client may know of: pipeline ones, not the advocate's own", () => {
    const known = clientVisibleFindings(doc).map((f) => f.findingId);
    expect(shaped).toHaveLength(known.length);
    expect(known).not.toContain(MOCK_FINDING_ROWS[3].finding_id);
  });
});

describe("the screens draw a missing value as a dash", () => {
  const detail = read("components", "document", "finding-detail.tsx");
  const citation = read("components", "document", "citation-block.tsx");

  it("shows a dash for a missing rule, remedy and citation, and names no layer for an advocate's finding", () => {
    expect(detail).toContain('finding.ruleApplied?.trim() || "—"');
    expect(detail).toMatch(/Suggested remedy[\s\S]*?<p className="text-meta text-muted-fg">—<\/p>/);
    expect(citation.match(/citation\.trim\(\) \|\| "—"/g)).toHaveLength(2);
    expect(detail).toContain("Added by the advocate in review");
  });

  it("names the layer with its number and name, e.g. Layer 2 · STATUTORY", () => {
    expect(detail).toContain("`Layer ${finding.layer} · ${layerName(finding.layer)}`");
  });

  it("has no [STUB] presentation anywhere in the app", () => {
    for (const f of [["components", "document", "finding-detail.tsx"], ["app", "(lawyer)", "review", "[id]", "page.tsx"], ["lib", "mock", "findings.mock.ts"]]) {
      expect(read(...f)).not.toContain("[STUB]");
    }
  });
});
