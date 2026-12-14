import { describe, expect, it } from "vitest";
import {
  CONTRACT_CATALOGUE,
  CONTRACT_GROUPS,
  CONTRACT_TYPES,
  DRAFTABLE_TYPES,
  LISTED_CATALOGUE,
} from "./intake-options.mock";

/** The backend's 19 launch contract codes (docs/drafting_agent_launch.md). */
const LAUNCH_CODES = [
  "nda", "sow", "msa", "sla", "loi", "offer_letter", "conf_ip_assignment", "employment_contract",
  "vendor_supplier", "service_agreement", "sales_agreement", "partnership_deed", "consultant_freelancer",
  "dpa", "founders_agreement", "sha", "term_sheet_investment", "pre_sha", "esop",
];

describe("the contract catalogue", () => {
  it("is exactly the backend's 19 launch contracts, each once", () => {
    const codes = CONTRACT_CATALOGUE.map((e) => e.code);
    expect([...codes].sort()).toEqual([...LAUNCH_CODES].sort());
    expect(new Set(CONTRACT_CATALOGUE.map((e) => e.id)).size).toBe(19);
  });

  it("puts every type in one of the groups, and leaves no group empty", () => {
    const ids = CONTRACT_GROUPS.map((g) => g.id);
    for (const e of CONTRACT_CATALOGUE) expect(ids).toContain(e.group);
    for (const g of CONTRACT_GROUPS) expect(CONTRACT_CATALOGUE.some((e) => e.group === g.id)).toBe(true);
  });

  it("marks Available only the contracts whose preview has passed", () => {
    expect(LISTED_CATALOGUE.filter((e) => e.available).map((e) => e.id).sort()).toEqual(["cofounder", "confidentiality-ip", "consultant", "data-processing", "employment", "esop", "loi", "msa", "nda", "offer-letter", "partnership", "pre-sha", "sales-agreement", "service-agreement", "shareholders", "sla", "sow", "term-sheet", "vendor"]);
    expect(DRAFTABLE_TYPES.map((t) => t.value).sort()).toEqual(["employment", "msa", "nda", "vendor"]);
  });

  it("keeps the label of every modelled type, so an existing document keeps its name", () => {
    expect(CONTRACT_TYPES.map((t) => t.value).sort()).toEqual(["employment", "msa", "nda", "vendor"]);
  });
});
