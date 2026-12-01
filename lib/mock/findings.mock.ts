import { LAYER_NAMES, type LayerName } from "@/lib/layerNames";
import type { Finding, PipelineLayer, Severity } from "@/lib/types";

/**
 * MOCK. Findings as GET /documents/{id}/findings returns them for an advocate (the backend's
 * `LawyerFindingOut`, backend/app/findings/schemas.py), one row per finding, with these two
 * differences, which are deliberate:
 *  - `layer` is the number 0 to 6 and `layer_name` is its name. The backend today sends the name
 *    alone, in `layer`. lib/api/backend-findings.ts reads what the backend sends; this is the
 *    shape the screens were asked to be built against.
 *  - an advocate-added finding has no layer: both are null.
 *
 * A nullable field is null here and is drawn as a dash. Nothing below is a real review's output:
 * the rules and the rows are sample data, the citations are ones already in the product's
 * fixtures or "Internal:" references to the draft itself, and no statute text is written out.
 */

export type FindingRowStatus = "pending" | "confirmed" | "overridden" | "added";
export type CitationType = "STATUTORY" | "CASE" | "CORPUS" | "INTERNAL_BASELINE";

export interface FindingRow {
  finding_id: string;
  origin: "agent" | "advocate";
  version_no: number | null;
  /** 0 to 6; null for an advocate-added finding. */
  layer: PipelineLayer | null;
  layer_name: LayerName | null;
  severity: Severity;
  clause_reference: string | null;
  description: string;
  rule_applied: string | null;
  remedy_suggested: string | null;
  citation: string | null;
  citation_type: CitationType | null;
  status: FindingRowStatus;
  advocate_notes: string | null;
  adjudicated_at: string | null;
}

/** Shown wherever a nullable field has no value. Never replaced by wording. */
export const DASH = "—";

/**
 * What a finding says when it checks the draft against itself and names no statute. The same words as
 * NO_STATUTORY_SOURCE in documents.mock.ts (a test holds the two together; the constant cannot be
 * imported here because that file imports this one). Real backend rows would carry an "Internal:" reference.
 */
const NO_STATUTORY_SOURCE = "No statutory source";
export { NO_STATUTORY_SOURCE as NO_SOURCE_TEXT };

const id = (n: number) => `10000000-0000-4000-8000-00000000000${n}`;

/**
 * A first pass on a mutual NDA whose draft has no governing-law clause. One finding per status
 * (pending, confirmed, overridden, added), and the advocate-added one leaves every nullable field null.
 */
export const MOCK_FINDING_ROWS: FindingRow[] = [
  {
    finding_id: id(1),
    origin: "agent",
    version_no: 1,
    layer: 1,
    layer_name: "COMPLETENESS",
    severity: "high",
    clause_reference: "Missing (expected after Clause 6.1, Return of materials)",
    description:
      "The NDA does not state which law governs it or which courts have jurisdiction. If a dispute arises, the parties may first have to litigate where and under which law the claim is heard, which delays any injunction against disclosure.",
    rule_applied: "NDA_GOVERNING_LAW_MISSING",
    remedy_suggested:
      'Add a clause: "This Agreement is governed by the laws of India. The courts at Bengaluru, Karnataka have exclusive jurisdiction over any dispute arising out of or in connection with it."',
    citation: "Indian Contract Act, 1872, s.28",
    citation_type: "STATUTORY",
    status: "pending",
    advocate_notes: null,
    adjudicated_at: null,
  },
  {
    finding_id: id(2),
    origin: "agent",
    version_no: 1,
    layer: 3,
    layer_name: "CONSISTENCY",
    severity: "medium",
    clause_reference: "Clause 4.2",
    description:
      "Clause 4.1 ends the Agreement after twenty four months, while clause 4.2 keeps trade-secret duties running for as long as the information stays a trade secret. The draft does not say which governs after the term.",
    rule_applied: "NDA_TERM_SURVIVAL_CONFLICT",
    remedy_suggested: "State in clause 4.2 that it applies after the term in clause 4.1 has ended.",
    citation: NO_STATUTORY_SOURCE,
    citation_type: "INTERNAL_BASELINE",
    status: "confirmed",
    advocate_notes: null,
    adjudicated_at: "2026-09-30T07:22:00.000Z",
  },
  {
    finding_id: id(3),
    origin: "agent",
    version_no: 1,
    layer: 4,
    layer_name: "RISK_ASYMMETRY",
    severity: "low",
    clause_reference: "Clause 6.1",
    description:
      "Clause 6.1 lets the receiving party keep one copy of the materials. The disclosing party has no matching right.",
    rule_applied: "NDA_RETENTION_COPY_ASYMMETRY",
    remedy_suggested: "Give both parties the same right to keep one copy, or remove it.",
    citation: NO_STATUTORY_SOURCE,
    citation_type: "INTERNAL_BASELINE",
    status: "overridden",
    advocate_notes: "Both parties are disclosing parties under this mutual NDA, so the right is already shared.",
    adjudicated_at: "2026-09-30T07:31:00.000Z",
  },
  {
    // Added by the advocate: no layer, no rule, no remedy, no citation, and no clause it was attached to.
    finding_id: id(4),
    origin: "advocate",
    version_no: 1,
    layer: null,
    layer_name: null,
    severity: "medium",
    clause_reference: null,
    description: "The draft does not say who bears the cost of returning or destroying materials.",
    rule_applied: null,
    remedy_suggested: null,
    citation: null,
    citation_type: null,
    status: "added",
    advocate_notes: "Raise with the client before settling.",
    adjudicated_at: "2026-09-30T07:40:00.000Z",
  },
];

/**
 * One row as the screens' `Finding`. `number` is its place in the list.
 *
 * What the row leaves null is left empty here and drawn as a dash by the screen: no text is made up
 * for it. An advocate-added finding carries the layer the screens use as a stand-in (6), which no
 * screen shows for one (it says "Added by advocate").
 */
export function findingFromRow(row: FindingRow, number: string): Finding {
  const advocate = row.origin === "advocate";
  if (!advocate && (row.layer === null || row.layer_name === null)) {
    throw new Error(`finding ${row.finding_id}: an agent finding has no layer`);
  }
  if (!advocate && row.layer !== null && LAYER_NAMES[row.layer].name !== row.layer_name) {
    throw new Error(`finding ${row.finding_id}: layer ${row.layer} is not ${row.layer_name}`);
  }
  return {
    findingId: row.finding_id,
    number,
    // The first pass was handed on to the client with its pipeline findings, so they carry a client number;
    // an advocate-added one has none until a request is addressed to the client.
    clientNumber: advocate ? null : number,
    source: advocate ? "advocate" : "pipeline",
    layer: row.layer ?? 6,
    severity: row.severity,
    clauseReference: row.clause_reference ?? DASH,
    clauseText: "",
    description: row.description,
    ruleApplied: row.rule_applied ?? "",
    remedySuggested: row.remedy_suggested ?? "",
    citation: row.citation ?? "",
    disposition: row.status === "added" ? "confirmed" : row.status,
    overrideNote: row.status === "overridden" ? row.advocate_notes : null,
    resolvedAt: row.adjudicated_at,
    changeRequest: null,
  };
}

/** Every row as the screens' findings, numbered "01", "02" by position. */
export function findingsFromRows(rows: readonly FindingRow[]): Finding[] {
  return rows.map((row, i) => findingFromRow(row, String(i + 1).padStart(2, "0")));
}
