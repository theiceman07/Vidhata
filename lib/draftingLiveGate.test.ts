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

  it("always sends preview: true to the live route, even if a caller asks to save", async () => {
    vi.resetModules();
    vi.doMock("@/lib/api/backend", async (orig) => ({
      ...(await orig<typeof import("@/lib/api/backend")>()),
      accessToken: async () => "test-token",
    }));
    const { requestDraftLive } = await import("@/lib/api/drafting");
    let sent: { preview?: unknown } | null = null;
    const fake = (async (_url: string, init?: RequestInit) => {
      sent = JSON.parse(String(init?.body));
      return new Response("{}", { status: 500 });
    }) as typeof fetch;
    await requestDraftLive("doc", { preview: false } as never, fake).catch(() => undefined);
    expect(sent).not.toBeNull();
    expect(sent!.preview).toBe(true);
    vi.doUnmock("@/lib/api/backend");
  });
});
