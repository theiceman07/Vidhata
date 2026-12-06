import { afterEach, describe, expect, it, vi } from "vitest";
import { identityName } from "./identity";

afterEach(() => vi.unstubAllEnvs());

/** The pair is decided when the module is evaluated, as a build decides it, so each case loads afresh. */
async function load(env: { preview?: string; data?: string }) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_VIDHATA_PREVIEW_MODE", env.preview ?? "");
  vi.stubEnv("NEXT_PUBLIC_VIDHATA_DATA", env.data ?? "");
  const { MOCK_PREVIEW_CREDENTIALS: pair } = await import("@/lib/mock/auth.mock");
  const { mockCredentialsAccepted } = await import("./mock-credentials");
  return { pair, mockCredentialsAccepted };
}

describe("mock credentials", () => {
  it("accepts the sample credentials in preview mode with the mock data", async () => {
    const { pair, mockCredentialsAccepted } = await load({ preview: "1" });
    expect(pair).not.toBeNull();
    expect(mockCredentialsAccepted(pair!.username, pair!.password)).toBe(true);
    expect(mockCredentialsAccepted(pair!.username, `${pair!.password}x`)).toBe(false);
  });

  it.each([undefined, "0", "true"])("holds no pair when the preview flag is %s", async (preview) => {
    const sample = (await load({ preview: "1" })).pair!;
    const { pair, mockCredentialsAccepted } = await load({ preview });
    expect(pair).toBeNull();
    expect(mockCredentialsAccepted(sample.username, sample.password)).toBe(false);
  });

  it("rejects the sample credentials when the real backend is on, preview flag or not", async () => {
    const { pair, mockCredentialsAccepted } = await load({ preview: "1", data: "backend" });
    expect(mockCredentialsAccepted(pair!.username, pair!.password)).toBe(false);
  });
});

describe("identity name", () => {
  it("keeps the sample name in the preview", () => {
    expect(identityName(false, "Anaya Textiles Pvt Ltd", null, "Client")).toBe("Anaya Textiles Pvt Ltd");
  });

  it("shows the stored display name with the backend on", () => {
    expect(identityName(true, "Ishita Rao", "Asha Menon", "Lawyer")).toBe("Asha Menon");
  });

  it("shows the neutral label when there is no stored name, never the sample name or the email", () => {
    expect(identityName(true, "Ishita Rao", null, "Lawyer")).toBe("Lawyer");
    expect(identityName(true, "Meera Shah", "  ", "Client")).toBe("Client");
  });
});
