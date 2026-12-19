import { describe, expect, it } from "vitest";
import { buildAuditTrail } from "@/lib/audit";
import { mockDocuments } from "@/lib/mock/documents.mock";

/**
 * Tejaswi, 11:16 AM and 3:54 PM, 18 Dec 2026: the advocate is never named on any output, advocate-only
 * pages included. The advocate-side trail may say "Advocate" (a role label) and nothing more.
 */
describe("the advocate-side audit trail", () => {
  it("never prints an advocate's name or enrolment number", () => {
    const held = mockDocuments.filter((d) => d.advocate);
    expect(held.length).toBeGreaterThan(0);
    for (const d of held) {
      const text = buildAuditTrail(d).map((e) => `${e.actor} ${e.action}`).join("\n");
      expect(text).not.toContain(d.advocate!.name);
      expect(text).not.toContain(d.advocate!.bar);
      expect(text).not.toMatch(/enrolment/i);
    }
  });
  it("names no change-requesting advocate either", () => {
    const names = new Set(mockDocuments.flatMap((d) => d.findings?.map((f) => f.changeRequest?.requestedBy) ?? []).filter(Boolean) as string[]);
    for (const d of mockDocuments) {
      const text = buildAuditTrail(d).map((e) => e.actor).join("\n");
      for (const n of names) expect(text).not.toContain(n);
    }
  });
});
