import { describe, expect, it } from "vitest";
import { toContractDocument } from "@/lib/api/backend-documents";
import { signOffRecord } from "@/lib/api/client/shape-findings";

// Shape from backend #28 (documents/service.py with_signoff). Synthetic values.
const ROW = {
  id: "00000000-0000-4000-8000-000000000001", org_id: "o", doc_type: "nda", state: "lawyer_approved",
  state_of_execution: null, transaction_value: null, assigned_lawyer_id: "l",
  created_at: "2026-12-05T10:00:00Z", updated_at: "2026-12-05T12:00:00Z",
};
const SIGNOFF = { advocate_name: "Synthetic Advocate", advocate_enrolment_number: "TEST/1/2026", signed_off_at: "2026-12-05T11:00:00Z" };

describe("the backend's sign-off details", () => {
  it("name the advocate on a settled document, with the signing time", () => {
    expect(signOffRecord(toContractDocument({ ...ROW, signoff: SIGNOFF }))).toEqual({
      advocate: "Synthetic Advocate", enrolment: "TEST/1/2026", at: "2026-12-05T11:00:00Z",
    });
  });

  it("show no sign-off when null or absent", () => {
    expect(signOffRecord(toContractDocument({ ...ROW, signoff: null }))).toBeNull();
    expect(signOffRecord(toContractDocument(ROW))).toBeNull();
  });

  it("are ignored on a document that is not settled", () => {
    const doc = toContractDocument({ ...ROW, state: "pending_lawyer_review", signoff: SIGNOFF });
    expect(doc.settledAt).toBeNull();
    expect(doc.advocate?.name).toBe("Assigned advocate");
  });

  it("read as no sign-off when a part is blank, so the row still loads", () => {
    const blank = { ...SIGNOFF, advocate_enrolment_number: " " };
    expect(signOffRecord(toContractDocument({ ...ROW, signoff: blank }))).toBeNull();
    expect(() => toContractDocument({ ...ROW, signoff: { ...SIGNOFF, advocate_name: "" } })).not.toThrow();
  });

  it("do not stop an unsettled row from loading when a part is blank", () => {
    const doc = toContractDocument({
      ...ROW, state: "pending_lawyer_review", signoff: { ...SIGNOFF, advocate_name: "  " },
    });
    expect(doc.status).toBe("under_review");
    expect(doc.advocate?.name).toBe("Assigned advocate");
    expect(doc.settledAt).toBeNull();
  });

  it("treat a missing key the same as null", () => {
    const { signoff: _omit, ...withoutKey } = { ...ROW, signoff: SIGNOFF };
    expect(signOffRecord(toContractDocument(withoutKey))).toBeNull();
  });
});
