import { afterEach, describe, expect, it, vi } from "vitest";
import { buildAuditTrail } from "@/lib/audit";
import { noFindingsLine } from "@/lib/findings";
import { mockDocuments } from "@/lib/mock/documents.mock";
import { NO_FINDINGS_RECORDED, noFindingsText } from "./copy";

afterEach(() => vi.unstubAllEnvs());
const flag = (v: string) => vi.stubEnv("NEXT_PUBLIC_VIDHATA_DEMO", v);
const screening = () => {
  const doc = { ...structuredClone(mockDocuments[0]), status: "pending_review" as const, findings: [] };
  return buildAuditTrail(doc).map((e) => e.action).find((a) => a.startsWith("Screening"));
};

describe("an empty findings list", () => {
  it("keeps today's wording without the demo flag", () => {
    flag("");
    expect(noFindingsLine("under_review", false)).toBe("No findings raised");
    expect(noFindingsText("today's words")).toBe("today's words");
    expect(screening()).toBe("Screening completed · no findings raised");
  });
  it("is never worded as clean in the demo", () => {
    flag("1");
    expect(noFindingsLine("under_review", false)).toBe(NO_FINDINGS_RECORDED);
    expect(noFindingsLine("under_review", true)).toBe(NO_FINDINGS_RECORDED);
    expect(noFindingsText("today's words")).toBe(NO_FINDINGS_RECORDED);
    expect(screening()).toBe(`Screening completed · ${NO_FINDINGS_RECORDED}`);
  });
  it("still says a document not yet screened is not screened", () => {
    flag("1");
    expect(noFindingsLine("draft", false)).toBe("Not screened yet");
  });
});
