import { afterEach, describe, expect, it, vi } from "vitest";
import { MOCK_CODES, VerifyError, mockEmailVerifier, otpEntryEnabled } from "./email-verification";

afterEach(() => vi.unstubAllEnvs());

async function reason(p: Promise<void>) {
  try {
    await p;
  } catch (e) {
    return e instanceof VerifyError ? e.reason : "other";
  }
  return "ok";
}

describe("the email-code mock", () => {
  it("accepts the fixed code and rejects the rest, by reason", async () => {
    expect(await reason(mockEmailVerifier.verify("a@b.co", MOCK_CODES.ok))).toBe("ok");
    expect(await reason(mockEmailVerifier.verify("a@b.co", MOCK_CODES.expired))).toBe("expired");
    expect(await reason(mockEmailVerifier.verify("a@b.co", MOCK_CODES.network))).toBe("network");
    expect(await reason(mockEmailVerifier.verify("a@b.co", "111111"))).toBe("invalid");
  });

  it("is shown in development, and in production only when opted in", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(otpEntryEnabled()).toBe(true);
    vi.stubEnv("NODE_ENV", "production");
    expect(otpEntryEnabled()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_OTP_MOCK", "1");
    expect(otpEntryEnabled()).toBe(true);
  });
});
