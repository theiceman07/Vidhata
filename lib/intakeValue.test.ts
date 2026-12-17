import { describe, expect, it, vi } from "vitest";

const getSession = vi.fn();
vi.mock("@/lib/auth/supabaseClient", () => ({ getSupabaseClient: () => ({ auth: { getSession } }) }));

import { createBackendDocument } from "@/lib/api/backend-documents";
import { intakeSchema } from "@/lib/intakeSchema";

const base = {
  title: "Synthetic deal",
  type: "other",
  typeCode: "service_agreement",
  clientName: "Alpha Pvt Ltd",
  counterpartyName: "Beta Pvt Ltd",
  counterpartyIsMsme: false,
  durationMonths: 12,
  stateOfExecution: "Maharashtra",
  governingLaw: "Laws of India",
  plan: "standard",
};

describe("transaction value left blank (Tejaswi, 17 Dec 2026)", () => {
  it("reads a blank box, null and NaN as no value, and a typed 0 as a real zero", () => {
    for (const blank of ["", null, undefined, Number.NaN]) {
      const r = intakeSchema.safeParse({ ...base, transactionValue: blank });
      expect(r.success && r.data.transactionValue).toBeUndefined();
    }
    const zero = intakeSchema.safeParse({ ...base, transactionValue: "0" });
    expect(zero.success && zero.data.transactionValue).toBe(0);
    const some = intakeSchema.safeParse({ ...base, transactionValue: "250000" });
    expect(some.success && some.data.transactionValue).toBe(250000);
    expect(intakeSchema.safeParse({ ...base, transactionValue: "-1" }).success).toBe(false);
  });

  it("sends no transaction_value when blank and sends 0 when typed", async () => {
    const reply = () => new Response(JSON.stringify({ id: "11111111-1111-4111-8111-111111111111", doc_type: "nda", state: "drafted" }), { status: 201, headers: { "Content-Type": "application/json" } });
    getSession.mockResolvedValue({ data: { session: { access_token: "t" } } });
    const blank = vi.fn().mockResolvedValue(reply());
    await createBackendDocument("nda", blank as never, { stateOfExecution: "Karnataka", transactionValue: undefined });
    expect(JSON.parse(blank.mock.calls[0][1].body)).not.toHaveProperty("transaction_value");
    const zero = vi.fn().mockResolvedValue(reply());
    await createBackendDocument("nda", zero as never, { stateOfExecution: "Karnataka", transactionValue: 0 });
    expect(JSON.parse(zero.mock.calls[0][1].body).transaction_value).toBe(0);
  });
});
