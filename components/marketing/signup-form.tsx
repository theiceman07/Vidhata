"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { PasswordInput } from "@/components/shared/password-input";
import { ProviderButtons } from "@/components/shared/provider-buttons";
import { Icon } from "@/components/shared/icon";
import { Field, describedBy } from "@/components/marketing/access-forms";
import { LIMITS, isEmail } from "@/lib/api/access-requests";
import { SIGNUPS_CLOSED, SignupsClosedError, signUpClient } from "@/lib/api/auth";
import { otpEntryEnabled } from "@/lib/api/email-verification";
import { isCompanySize } from "@/lib/config/company-size";
import { CompanySizeSelect } from "@/components/shared/company-size-select";
import { VerifyCodeStep } from "@/components/marketing/verify-code-step";

const MIN_PASSWORD = 8;

type Errors = Record<string, string>;

/**
 * Client registration: the same tile as ClientAccessForm (rounded-card, hairline, bright paper),
 * placed in a RequestBand on /signup. One call to Supabase signUp; nothing is read back.
 */
export function SignupForm() {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [companySize, setCompanySize] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState("");
  const [closed, setClosed] = useState(false);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (done) doneRef.current?.focus();
  }, [done]);

  function validate(): boolean {
    const next: Errors = {};
    if (!name.trim()) next.name = "Enter your full name.";
    if (!email.trim()) next.email = "Enter your work email.";
    else if (!isEmail(email)) next.email = "Enter an email address, like name@company.com.";
    if (!company.trim()) next.company = "Enter your company's name.";
    if (!isCompanySize(companySize)) next.companySize = "Choose your company size.";
    if (password.length < MIN_PASSWORD) next.password = `Use at least ${MIN_PASSWORD} characters.`;
    if (!confirm) next.confirm = "Enter the password again.";
    else if (confirm !== password) next.confirm = "The two passwords don't match.";
    if (!terms) next.terms = "Accept the terms to create an account.";
    setErrors(next);
    if (Object.keys(next).length) {
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
      return false;
    }
    return true;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFailure("");
    setClosed(false);
    if (!validate()) return;
    setSending(true);
    try {
      if (!isCompanySize(companySize)) return;
      await signUpClient({ fullName: name.trim(), email: email.trim(), company: company.trim(), password });
      setPassword("");
      setConfirm("");
      setDone(true);
    } catch (err) {
      if (err instanceof SignupsClosedError) setClosed(true);
      else setFailure(err instanceof Error ? err.message : "We couldn't create the account. Try again.");
    } finally {
      setSending(false);
    }
  }

  // MOCK code entry (lib/api/email-verification.ts). Where it is off, the link screen below stands.
  if (done && otpEntryEnabled()) return <VerifyCodeStep email={email.trim()} />;

  if (done) {
    return (
      <div
        ref={doneRef}
        tabIndex={-1}
        role="status"
        className="rounded-card border border-line bg-paper p-8 outline-none motion-safe:duration-300 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 md:p-10"
      >
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-done text-paper">
          <Icon name="check" size={20} />
        </span>
        <h2 className="mt-5 font-display text-h2 text-ink">Check your email.</h2>
        <div className="mt-3 max-w-measure text-body text-muted-fg">
          <p>
            If <span className="text-ink">{email.trim()}</span> can be registered, we&apos;ve sent a link to confirm it.
            Open the link, then sign in.
          </p>
          <p className="mt-4">
            <Link href="/login" className="link">
              Go to sign in
            </Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <form
      ref={form}
      noValidate
      onSubmit={handleSubmit}
      className="relative space-y-6 rounded-card border border-line bg-paper p-8 md:p-10"
    >
      {/* Google only, and only when NEXT_PUBLIC_VIDHATA_OAUTH_PROVIDERS lists it. Renders nothing otherwise. */}
      <ProviderButtons only={["google"]} divider="or" />

      {closed && (
        <div role="alert" className="rounded-control bg-move-tint px-4 py-3 text-body text-move-text">
          <p className="font-medium">{SIGNUPS_CLOSED}</p>
          <p className="mt-1">Please check back soon.</p>
        </div>
      )}

      <div className="grid gap-6 sm:grid-cols-2">
        <Field id={`${id}-name`} label="Full name" error={errors.name}>
          <Input
            id={`${id}-name`}
            value={name}
            maxLength={LIMITS.name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            aria-invalid={!!errors.name}
            aria-describedby={describedBy(`${id}-name`, errors.name)}
          />
        </Field>
        <Field id={`${id}-email`} label="Work email" error={errors.email}>
          <Input
            id={`${id}-email`}
            type="email"
            inputMode="email"
            value={email}
            maxLength={LIMITS.email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            aria-invalid={!!errors.email}
            aria-describedby={describedBy(`${id}-email`, errors.email)}
          />
        </Field>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <Field id={`${id}-company`} label="Company" error={errors.company}>
          <Input
            id={`${id}-company`}
            value={company}
            maxLength={LIMITS.company}
            onChange={(e) => setCompany(e.target.value)}
            autoComplete="organization"
            aria-invalid={!!errors.company}
            aria-describedby={describedBy(`${id}-company`, errors.company)}
          />
        </Field>
        <Field id={`${id}-size`} label="Company size" error={errors.companySize}>
          {/* Form state only. Not stored or sent anywhere. The organisation is created later, on its own setup page (MOCK: lib/api/organisation.ts). */}
          <CompanySizeSelect
            id={`${id}-size`}
            value={companySize}
            onValueChange={setCompanySize}
            invalid={!!errors.companySize}
            describedBy={describedBy(`${id}-size`, errors.companySize)}
          />
        </Field>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <Field id={`${id}-password`} label="Password" error={errors.password}>
          <PasswordInput
            id={`${id}-password`}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            aria-invalid={!!errors.password}
            aria-describedby={describedBy(`${id}-password`, errors.password)}
          />
        </Field>
        <Field id={`${id}-confirm`} label="Confirm password" error={errors.confirm}>
          <PasswordInput
            id={`${id}-confirm`}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            aria-invalid={!!errors.confirm}
            aria-describedby={describedBy(`${id}-confirm`, errors.confirm)}
          />
        </Field>
      </div>

      <div>
        <div className="flex items-start gap-3">
          <Checkbox
            id={`${id}-terms`}
            checked={terms}
            onCheckedChange={(v) => setTerms(v === true)}
            className="mt-1"
            aria-invalid={!!errors.terms}
            aria-describedby={describedBy(`${id}-terms`, errors.terms)}
          />
          <label htmlFor={`${id}-terms`} className="text-body text-ink">
            I accept the{" "}
            <Link href="/terms" className="link" target="_blank">
              Terms
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="link" target="_blank">
              Privacy Policy
            </Link>
            .
          </label>
        </div>
        {errors.terms && (
          <p id={`${id}-terms-error`} className="mt-1.5 flex items-center gap-1.5 text-small text-ink">
            <Icon name="error" size={16} className="text-blocked" />
            {errors.terms}
          </p>
        )}
      </div>

      {failure && (
        <p role="alert" className="rounded-control bg-blocked-tint px-4 py-3 text-body text-ink">
          {failure}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <Button type="submit" size="lg" disabled={sending}>
          {sending ? "Creating account…" : "Create account"}
        </Button>
        <p className="text-body text-muted-fg">
          Already have an account?{" "}
          <Link href="/login" className="link">
            Sign in
          </Link>
        </p>
      </div>
    </form>
  );
}
