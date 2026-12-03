import { NO_FINDINGS_RECORDED, NOT_RECORDED } from "./copy";

/**
 * The report sections on the demo's review screen, built from the review-summary reply
 * (GET /documents/{id}/review-summary) and the findings on screen. Whatever the reply leaves out
 * reads "not recorded yet". No score, share or percentage is carried over, and nothing is summed up
 * as a verdict.
 */
export interface ReportRow {
  label: string;
  value: string;
}
export interface ReportSection {
  id: "run" | "findings" | "verification" | "layers" | "withheld" | "not-assessed" | "triage" | "evidence" | "notes";
  title: string;
  rows: ReportRow[];
  /** A plain list under the rows. Never empty: with nothing recorded it says so. */
  items?: string[];
}

const LAYERS = [
  ["R2_intake", "Intake"],
  ["R3_R4_R5_rules", "Rules"],
  ["R6_consistency", "Consistency"],
  ["R7_asymmetry", "Risk asymmetry"],
  ["R8_citation_gate", "Citation gate"],
  ["R9_triage", "Triage"],
] as const;

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Obj) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const count = (v: unknown): string => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? String(v) : NOT_RECORDED);
const word = (v: unknown): string => (typeof v === "string" && v.trim() ? v.trim().replace(/_/g, " ") : NOT_RECORDED);
const row = (label: string, value: string): ReportRow => ({ label, value });
const orNotRecorded = (items: string[]): string[] => (items.length > 0 ? items : [NOT_RECORDED]);

export function buildReport(raw: unknown, onScreen: { findings: number; unverified: number }): ReportSection[] {
  const reply = obj(raw);
  const layers = new Map(list(reply.layers).map((l) => [obj(l).key, obj(l)]));
  const layer = (key: string): Obj => layers.get(key) ?? {};
  const rules = layer("R3_R4_R5_rules");
  const gateLayer = layer("R8_citation_gate");
  const gate = obj(reply.gate);
  const triage = obj(reply.triage);
  const evidence = obj(reply.evidence);

  const notAssessed: string[] = [];
  for (const key of list(triage.not_assessed_layers)) {
    const name = LAYERS.find(([k]) => k === key)?.[1];
    if (name) notAssessed.push(`${name}: layer not assessed`);
  }
  if (typeof rules.skipped === "number" && rules.skipped > 0) notAssessed.push(`Rules skipped: ${rules.skipped}`);
  const checks = obj(layer("R7_asymmetry").checks).checks_not_assessed;
  if (typeof checks === "number" && checks > 0) notAssessed.push(`Risk asymmetry checks not assessed: ${checks}`);

  return [
    {
      id: "run",
      title: "Review run",
      rows: [
        row("Review recorded", reply.reviewed === true ? "yes" : reply.reviewed === false ? "no review recorded" : NOT_RECORDED),
        row("Mode", word(reply.mode)),
      ],
    },
    {
      id: "findings",
      title: "Findings",
      rows:
        onScreen.findings === 0
          ? [row("Findings listed", NO_FINDINGS_RECORDED)]
          : [row("Findings listed", String(onScreen.findings)), row("On a rule not verified", String(onScreen.unverified))],
    },
    {
      id: "verification",
      title: "Verification",
      rows: [
        row("Rules review status", word(rules.review_status)),
        row("In-force status not verified", count(gateLayer.in_force_unverified)),
        row("Support for the finding (entailment) not verified", count(gateLayer.entailment_not_verified)),
      ],
    },
    {
      id: "layers",
      title: "Layers",
      rows: LAYERS.map(([key, name]) => row(name, layer(key).ran === false ? "not run" : word(layer(key).status))),
    },
    {
      id: "withheld",
      title: "Withheld by the citation gate",
      rows: [
        row("Screened", count(gate.screened)),
        row("Withheld", count(gate.blocked)),
        row("Citations checked against", word(gate.corpus)),
      ],
    },
    { id: "not-assessed", title: "Not assessed", rows: [row("Completeness", word(rules.completeness_status))], items: orNotRecorded(notAssessed) },
    {
      id: "triage",
      title: "Triage (a routing indicator, not a legal assessment)",
      rows: [
        row("Review tier", word(triage.tier)),
        row("Weights", triage.provisional === true ? "provisional" : NOT_RECORDED),
      ],
    },
    {
      id: "evidence",
      title: "Evidence traced to the contract's words",
      rows: [row("Findings traced", count(evidence.evidenced)), row("Missing part of their evidence", count(evidence.not_evidenced))],
    },
    {
      id: "notes",
      title: "Notes from the review service",
      rows: [],
      items: orNotRecorded(list(reply.notes).filter((n): n is string => typeof n === "string" && n.trim() !== "")),
    },
  ];
}
