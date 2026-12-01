import { afterEach, describe, expect, it, vi } from "vitest";
import { requestDraft } from "@/lib/api/drafting";
import { draftBackendEnabled } from "@/lib/api/source";
import { NOT_AVAILABLE_YET } from "@/lib/api/unavailable";

const REQ = {
  disclosing_party: "Test Alpha Pvt Ltd",
  receiving_party: "Test Beta Pvt Ltd",
  effective_date: "2026-12-01",
  term_months: 12,
  seat: "Mumbai",
  mutual: true,
  preview: true,
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Drafting Agent flag", () => {
  it("is off unless NEXT_PUBLIC_VIDHATA_DRAFT is exactly 1", () => {
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_DRAFT", "");
    expect(draftBackendEnabled()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_DRAFT", "true");
    expect(draftBackendEnabled()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_DRAFT", "1");
    expect(draftBackendEnabled()).toBe(true);
  });

  it("backend mode without the flag refuses and calls no route", async () => {
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_DATA", "backend");
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_DRAFT", "");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    await expect(requestDraft("doc-1", REQ)).rejects.toThrow(NOT_AVAILABLE_YET);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("the flag alone, without backend mode, still uses the mock", async () => {
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_DATA", "");
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_DRAFT", "1");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_MOCK_FAILURE_RATE", "0");
    const out = await requestDraft("doc-1", REQ).catch(() => null);
    expect(fetchSpy).not.toHaveBeenCalled();
    if (out) expect(out.ok).toBeDefined();
  });
});
