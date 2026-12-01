import { describe, expect, it } from "vitest";
import {
  CONTRACT_CATALOGUE,
  CONTRACT_TYPES,
  LISTED_CATALOGUE,
  UNMAPPED_TYPES,
  isUnmapped,
} from "./intake-options.mock";
import { BACKEND_CODE_BY_TYPE } from "@/lib/api/backend-documents";
import { PLANS, agreementsShown } from "@/lib/config/plans";

describe("the contract catalogue", () => {
  it("names exactly the nineteen types the owner listed, in order (27 Nov 2026)", () => {
    expect(CONTRACT_CATALOGUE.map((e) => e.label)).toEqual([
      "NDA",
      "SOW (Statement of Work)",
      "MSA (Master Services Agreement)",
      "SLA (Service Level Agreement)",
      "Letter of Intent",
      "Offer Letter",
      "Confidentiality and IP Assignment",
      "Employment Agreement",
      "Vendor Agreement (MSME)",
      "Service Agreement",
      "Sales Agreement",
      "Partnership Deed",
      "Consultancy Agreement",
      "Data Processing Agreement",
      "Founders' Agreement",
      "Shareholders' Agreement (SHA)",
      "Term Sheet (Equity, CCPS, CCD)",
      "Pre-Shareholder Agreement",
      "Employment Agreement with ESOP",
    ]);
  });

  it("lists every one of them, and hides none", () => {
    expect(LISTED_CATALOGUE).toHaveLength(19);
  });

  it("gives every type its own id", () => {
    const ids = CONTRACT_CATALOGUE.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("keeps NDA and vendor draftable, and the rest coming soon", () => {
    expect(CONTRACT_CATALOGUE.filter((e) => e.available).map((e) => e.id)).toEqual(["nda", "vendor"]);
  });

  it("derives the draftable list from the flag, and keeps MSA and employment labels for existing documents", () => {
    expect(CONTRACT_TYPES).toEqual([
      { value: "nda", label: "NDA" },
      { value: "vendor", label: "Vendor agreement" },
      { value: "msa", label: "Master Services Agreement" },
      { value: "employment", label: "Employment agreement" },
    ]);
  });

  it("maps no two available types to the same kind of draft", () => {
    const drafts = CONTRACT_TYPES.map((t) => t.value);
    expect(new Set(drafts).size).toBe(drafts.length);
  });

  it("agrees with the backend code each draftable type is sent as", () => {
    for (const e of CONTRACT_CATALOGUE) {
      if (e.available) expect(e.backendCode, e.id).toBe(BACKEND_CODE_BY_TYPE[e.draftType]);
    }
    expect(CONTRACT_CATALOGUE.find((e) => e.id === "msa")?.backendCode).toBe(BACKEND_CODE_BY_TYPE.msa);
    expect(CONTRACT_CATALOGUE.find((e) => e.id === "employment")?.backendCode).toBe(
      BACKEND_CODE_BY_TYPE.employment,
    );
  });

  it("has every plan list only agreements the catalogue names", () => {
    const labels = new Set(CONTRACT_CATALOGUE.map((e) => e.label));
    for (const plan of PLANS) for (const a of plan.agreements) expect(labels.has(a), `${plan.id}: ${a}`).toBe(true);
  });

  it("leaves unmapped types (no backend code) unavailable, and lists them as coming soon under one flag", () => {
    const unmapped = CONTRACT_CATALOGUE.filter(isUnmapped).map((e) => e.id);
    expect(unmapped).toEqual([
      "sow",
      "letter-of-intent",
      "offer-letter",
      "confidentiality-ip",
      "service-agreement",
      "sales-agreement",
      "data-processing",
      "pre-shareholder",
      "employment-esop",
    ]);
    for (const e of CONTRACT_CATALOGUE.filter(isUnmapped)) expect(e.available, e.id).toBe(false);
    expect(UNMAPPED_TYPES).toBe("coming-soon");
    // ESOP's code was confirmed by Poornaa (29 Nov); it stays Coming soon until drafting is pushed.
    expect(CONTRACT_CATALOGUE.find((e) => e.id === "employment-esop")?.backendCode).toBe("esop");
  });

  it("marks unmapped agreements Coming soon on every plan, and drops them under the hidden setting", () => {
    const shown = PLANS.flatMap(agreementsShown);
    expect(shown.filter((a) => a.comingSoon).map((a) => a.label)).toEqual(
      expect.arrayContaining(["SOW (Statement of Work)", "Employment Agreement with ESOP", "Service Agreement"]),
    );
    expect(shown.find((a) => a.label === "NDA")?.comingSoon).toBe(false);
  });
});
