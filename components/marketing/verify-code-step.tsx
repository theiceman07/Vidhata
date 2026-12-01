"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/shared/icon";
import {
  CODE_LENGTH,
  MOCK_CODES,
  RESEND_SECONDS,
  VerifyError,
  emailVerifier,
  type VerifyFailure,
} from "@/lib/api/email-verification";

const MESSAGE: Record<VerifyFailure, string> = {
  invalid: "That code isn't right. Check it and try again.",
  expired: "That code has expired. Send a new one.",
  locked: "Too many wrong codes. Send a new code to try again.",
  network: "We couldn't reach the server. Check your connection and try again.",
  rate_limited: "Too many codes requested. Wait a few minutes and try again.",
};

/**
 * "Check your email": six digits, a Resend button with a 60-second wait, and a message for each way
 * it can fail. Talks only to `emailVerifier` (lib/api/email-verification.ts), which is a MOCK today.
 */
export function VerifyCodeStep({ email }: { email: string }) {
  const [digits, setDigits] = useState<string[]>(() => Array(CODE_LENGTH).fill(""));
  const [error, setError] = useState<VerifyFailure | "">("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(false);
  const [wait, setWait] = useState(RESEND_SECONDS);
  const [resending, setResending] = useState(false);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    inputs.current[0]?.focus();
  }, []);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  useEffect(() => {
    if (verified) headingRef.current?.focus();
  }, [verified]);

  async function submit(code: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await emailVerifier.verify(email, code);
      setVerified(true);
    } catch (err) {
      setError(err instanceof VerifyError ? err.reason : "network");
      if (!(err instanceof VerifyError) || err.reason === "invalid") {
        setDigits(Array(CODE_LENGTH).fill(""));
        // The boxes are disabled until `busy` clears below, so focus once that has rendered.
        requestAnimationFrame(() => inputs.current[0]?.focus());
      }
    } finally {
      setBusy(false);
    }
  }

  function setAt(index: number, raw: string) {
    const clean = raw.replace(/\D/g, "");
    if (!clean) {
      setDigits((d) => d.map((v, i) => (i === index ? "" : v)));
      return;
    }
    // A paste or an autofill brings several digits at once: spread them from this box.
    const next = [...digits];
    clean
      .slice(0, CODE_LENGTH - index)
      .split("")
      .forEach((c, i) => (next[index + i] = c));
    setDigits(next);
    setError("");
    const last = Math.min(index + clean.length, CODE_LENGTH - 1);
    inputs.current[last]?.focus();
    if (next.every(Boolean)) submit(next.join(""));
  }

  function onKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digits[index] && index > 0) inputs.current[index - 1]?.focus();
    if (e.key === "ArrowLeft" && index > 0) inputs.current[index - 1]?.focus();
    if (e.key === "ArrowRight" && index < CODE_LENGTH - 1) inputs.current[index + 1]?.focus();
  }

  async function resend() {
    setResending(true);
    setError("");
    setNotice("");
    try {
      await emailVerifier.resend(email);
      setDigits(Array(CODE_LENGTH).fill(""));
      setWait(RESEND_SECONDS);
      setNotice("We've sent a new code.");
      inputs.current[0]?.focus();
    } catch (err) {
      setError(err instanceof VerifyError ? err.reason : "network");
    } finally {
      setResending(false);
    }
  }

  if (verified) {
    return (
      <div className="rounded-card border border-line bg-paper p-8 motion-safe:animate-in motion-safe:fade-in-0 md:p-10">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-done text-paper">
          <Icon name="check" size={20} />
        </span>
        <h2 ref={headingRef} tabIndex={-1} className="mt-5 font-display text-h2 text-ink outline-none">
          Code accepted.
        </h2>
        <p className="mt-3 max-w-measure text-body text-muted-fg">
          Your account is created. Sign in to start your first document.
        </p>
        <div className="mt-6">
          <Button asChild size="lg">
            <Link href="/login">Go to sign in</Link>
          </Button>
        </div>
      </div>
    );
  }

  const code = digits.join("");

  return (
    <div className="rounded-card border border-line bg-paper p-8 motion-safe:animate-in motion-safe:fade-in-0 md:p-10">
      <h2 className="font-display text-h2 text-ink">Check your email.</h2>
      <p className="mt-3 max-w-measure text-body text-muted-fg">
        Enter the {CODE_LENGTH}-digit code we sent to <span className="text-ink">{email}</span>.
      </p>

      <div role="group" aria-label={`${CODE_LENGTH}-digit code`} className="mt-8 flex gap-2 sm:gap-3">
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => {
              inputs.current[i] = el;
            }}
            value={d}
            onChange={(e) => setAt(i, e.target.value)}
            onKeyDown={(e) => onKeyDown(i, e)}
            onFocus={(e) => e.target.select()}
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            maxLength={CODE_LENGTH}
            disabled={busy}
            aria-label={`Digit ${i + 1}`}
            aria-invalid={!!error}
            aria-describedby={error ? "code-error" : undefined}
            className="h-14 w-11 rounded-control border border-line bg-paper text-center font-display text-h3 text-ink focus-visible:border-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent disabled:opacity-50 aria-[invalid=true]:border-blocked sm:w-14"
          />
        ))}
      </div>

      <div aria-live="polite" className="min-h-6">
        {error && (
          <p id="code-error" role="alert" className="mt-4 flex items-center gap-1.5 text-small text-ink">
            <Icon name="error" size={16} className="text-blocked" />
            {MESSAGE[error]}
          </p>
        )}
        {notice && !error && <p className="mt-4 text-small text-muted-fg">{notice}</p>}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Button type="button" size="lg" disabled={busy || code.length < CODE_LENGTH} onClick={() => submit(code)}>
          {busy ? "Checking…" : "Verify"}
        </Button>
        <Button type="button" size="lg" variant="outline" disabled={wait > 0 || resending || busy} onClick={resend}>
          {resending ? "Sending…" : wait > 0 ? `Resend code in ${wait}s` : "Resend code"}
        </Button>
      </div>

      {process.env.NODE_ENV !== "production" && (
        <p className="mt-8 rounded-control bg-parchment px-4 py-3 text-meta text-muted-fg">
          Mock, development only: no email is sent. {MOCK_CODES.ok} is accepted, {MOCK_CODES.expired} is expired,{" "}
          {MOCK_CODES.network} is a network failure, any other code is wrong (5 wrong locks it).
        </p>
      )}
    </div>
  );
}
