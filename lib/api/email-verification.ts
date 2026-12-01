/**
 * ============================  MOCK  ============================
 * Email-code verification for /signup. NOTHING HERE TALKS TO SUPABASE OR TO AN EMAIL PROVIDER.
 * The code is not sent and not checked against anything real: the mock below accepts a fixed code.
 * A code the mock accepts proves nothing about the address, so the screen that uses it is shown
 * only where `otpEntryEnabled()` says so (dev builds, or NEXT_PUBLIC_VIDHATA_OTP_MOCK=1).
 *
 * TO SWAP IN THE REAL THING (Resend is not set up yet):
 *   1. Write an object that satisfies `EmailVerifier` below, e.g. `supabaseEmailVerifier`:
 *        verify -> getSupabaseClient().auth.verifyOtp({ email, token: code, type: "signup" })
 *        resend -> getSupabaseClient().auth.resend({ type: "signup", email })
 *      and map its errors to the `VerifyFailure` reasons (expired, invalid, locked, rate_limited).
 *   2. Change the one line `export const emailVerifier: EmailVerifier = mockEmailVerifier;`.
 *   3. Make `otpEntryEnabled()` return true, and delete the mock.
 * components/marketing/verify-code-step.tsx imports only `emailVerifier` and the types.
 * ================================================================
 */

export const CODE_LENGTH = 6;
/** Seconds before Resend can be used again. */
export const RESEND_SECONDS = 60;

export type VerifyFailure = "invalid" | "expired" | "locked" | "network" | "rate_limited";

export class VerifyError extends Error {
  constructor(public readonly reason: VerifyFailure) {
    super(reason);
    this.name = "VerifyError";
  }
}

export interface EmailVerifier {
  /** Resolves when the code is right. Rejects with a VerifyError. */
  verify(email: string, code: string): Promise<void>;
  /** Asks for a new code. Rejects with a VerifyError. */
  resend(email: string): Promise<void>;
}

/** Whether the code-entry screen is shown after Create account. False in production unless opted in. */
export function otpEntryEnabled(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_VIDHATA_OTP_MOCK === "1";
}

/** MOCK. The codes it reacts to, so every state can be reached by hand. Shown in dev only. */
export const MOCK_CODES = {
  ok: "123456",
  expired: "000000",
  network: "999999",
} as const;

const MAX_ATTEMPTS = 5;
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

function createMockVerifier(): EmailVerifier {
  let wrong = 0;
  let resends = 0;
  return {
    async verify(_email, code) {
      await delay(600);
      if (wrong >= MAX_ATTEMPTS) throw new VerifyError("locked");
      if (code === MOCK_CODES.network) throw new VerifyError("network");
      if (code === MOCK_CODES.expired) throw new VerifyError("expired");
      if (code !== MOCK_CODES.ok) {
        wrong += 1;
        throw new VerifyError(wrong >= MAX_ATTEMPTS ? "locked" : "invalid");
      }
      wrong = 0;
    },
    async resend() {
      await delay(500);
      resends += 1;
      // MOCK: the 4th resend in a page load is refused, so the rate-limit state can be seen.
      if (resends > 3) throw new VerifyError("rate_limited");
      wrong = 0;
    },
  };
}

export const mockEmailVerifier: EmailVerifier = createMockVerifier();

/** The one line to change when the real verifier exists (see the header). */
export const emailVerifier: EmailVerifier = mockEmailVerifier;
