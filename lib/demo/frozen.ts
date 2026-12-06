import { z } from "zod";
import { NOT_RECORDED } from "./copy";

/**
 * A saved demo output, in the shape the backend's scripts/freeze_demo.py writes. A list the file
 * leaves out is null ("not recorded yet"); an empty one stays empty. A file that cannot be read in
 * full is refused, never shown in part.
 */
const text = z.string().nullish();
const fileSchema = z.object({
  run: z.object({ mode: text, timestamp: text, commit: text }).nullish(),
  document: z.object({ file: text, contract_type: text, source_note: text }).nullish(),
  findings: z
    .array(
      z.object({
        description: z.string(),
        severity: text,
        clause_reference: text,
        rule_applied: text,
        remedy_suggested: text,
        citation: text,
        verification: text,
      }),
    )
    .nullish(),
  blocked: z.array(z.object({ rule_applied: text, reason: text })).nullish(),
  not_assessed: z.array(z.object({ layer: text, id: text, reason: text })).nullish(),
  tier: text,
});

const or = (v: string | null | undefined) => v?.trim() || NOT_RECORDED;

export function parseFrozen(source: string) {
  let json: unknown;
  try {
    json = JSON.parse(source);
  } catch {
    return null;
  }
  const parsed = fileSchema.safeParse(json);
  if (!parsed.success) return null;
  const f = parsed.data;
  return {
    /** Every file here is shown under the test-data banner, whatever it says of itself. */
    synthetic: true as const,
    file: or(f.document?.file),
    contractType: or(f.document?.contract_type),
    sourceNote: or(f.document?.source_note),
    mode: or(f.run?.mode),
    savedAt: or(f.run?.timestamp),
    commit: or(f.run?.commit),
    tier: or(f.tier),
    findings:
      f.findings?.map((x) => ({
        description: x.description,
        severity: or(x.severity),
        clause: or(x.clause_reference),
        rule: or(x.rule_applied),
        remedy: or(x.remedy_suggested),
        citation: or(x.citation),
        ruleVerified: x.verification === "verified",
      })) ?? null,
    blocked: f.blocked?.map((x) => ({ rule: or(x.rule_applied), reason: or(x.reason) })) ?? null,
    notAssessed: f.not_assessed?.map((x) => ({ layer: or(x.layer), id: or(x.id), reason: or(x.reason) })) ?? null,
  };
}

export type FrozenOutput = NonNullable<ReturnType<typeof parseFrozen>>;
