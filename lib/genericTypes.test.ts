import { afterEach, describe, expect, it } from "vitest";
import { PLANS, plansFor } from "@/lib/config/plans";
import { intakeSchema } from "@/lib/intakeSchema";
import { CONTRACT_CATALOGUE, LISTED_CATALOGUE } from "@/lib/mock/intake-options.mock";

const deal = {
  title: "Test deal", clientName: "Test Alpha", counterpartyName: "Test Beta", counterpartyIsMsme: false,
  transactionValue: 0, durationMonths: 12, stateOfExecution: "Karnataka", governingLaw: "Laws of India",
};

describe("the 19 types by backend code", () => {
  it("has a plan for every listed type", () => {
    expect(LISTED_CATALOGUE).toHaveLength(19);
    for (const e of LISTED_CATALOGUE) expect(plansFor(e.draftType ?? "other", e.code).length, e.code).toBeGreaterThan(0);
  });

  it("uses every agreement named on a plan", () => {
    const covered = (id: string) => LISTED_CATALOGUE.filter((e) => plansFor(e.draftType ?? "other", e.code).some((p) => p.id === id)).length;
    for (const p of PLANS) expect(covered(p.id), p.id).toBe(p.id === "standard" ? 7 : p.agreements.length);
  });

  it("opens exactly the types opened so far", () => {
    expect(CONTRACT_CATALOGUE.filter((e) => e.available).map((e) => e.code).sort()).toEqual(["conf_ip_assignment", "consultant_freelancer", "dpa", "employment_contract", "esop", "founders_agreement", "loi", "msa", "nda", "offer_letter", "partnership_deed", "pre_sha", "sales_agreement", "service_agreement", "sha", "sla", "sow", "term_sheet_investment", "vendor_supplier"]);
  });

  const sow = CONTRACT_CATALOGUE.find((e) => e.code === "sow")!;
  const sowAtStart = sow.available;
  afterEach(() => { sow.available = sowAtStart; });

  it("refuses an unmodelled type until it is available, then accepts it with its plan", () => {
    const input = { ...deal, type: "other", typeCode: "sow", plan: "standard" };
    sow.available = false;   // a closed type is refused whatever else is open
    expect(intakeSchema.safeParse(input).success).toBe(false);
    sow.available = true;
    expect(intakeSchema.safeParse(input).success).toBe(true);
    expect(intakeSchema.safeParse({ ...input, plan: "premium" }).success).toBe(false);
    expect(intakeSchema.safeParse({ ...input, typeCode: undefined }).success).toBe(false);
  });

  it("refuses the modelled types too until they are available", () => {
    for (const [type, code, plan] of [["msa", "msa", "business"]] as const) {
      const entry = CONTRACT_CATALOGUE.find((e) => e.code === code)!;
      const input = { ...deal, type, plan };
      const atStart = entry.available;
      try {
        entry.available = false;   // a closed type is refused whatever else is open
        expect(intakeSchema.safeParse(input).success, code).toBe(false);
        entry.available = true;
        expect(intakeSchema.safeParse(input).success, code).toBe(true);
      } finally { entry.available = atStart; }
    }
    expect(intakeSchema.safeParse({ ...deal, type: "nda", plan: "standard" }).success).toBe(true);
    expect(intakeSchema.safeParse({ ...deal, type: "vendor", plan: "standard" }).success).toBe(true);
  });
});
