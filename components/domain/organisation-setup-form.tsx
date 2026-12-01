"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Icon } from "@/components/shared/icon";
import { CompanySizeSelect } from "@/components/shared/company-size-select";
import { Field, describedBy } from "@/components/marketing/access-forms";
import {
  ORGANISATION_LIMITS,
  createOrganisation,
  organisationProblems,
  type Organisation,
  type OrganisationProblems,
} from "@/lib/api/organisation";
import { isCompanySize } from "@/lib/config/company-size";

/** How long the success screen shows before the client is taken to their documents. */
export const SUCCESS_REDIRECT_MS = 1800;

/**
 * Organisation setup: name, company size, and optionally industry and city. Calls the MOCK
 * createOrganisation() (lib/api/organisation.ts); nothing is sent or stored. Checks here are
 * for a message beside the field only: the backend validates for real. The form tile of the
 * two-tile layout on /onboarding/organisation.
 */
export function OrganisationSetupForm() {
  const id = useId();
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  const [name, setName] = useState("");
  const [companySize, setCompanySize] = useState("");
  const [industry, setIndustry] = useState("");
  const [city, setCity] = useState("");
  const [errors, setErrors] = useState<OrganisationProblems>({});
  const [failure, setFailure] = useState("");
  const [sending, setSending] = useState(false);
  const [created, setCreated] = useState<Organisation | null>(null);

  useEffect(() => {
    if (!created) return;
    doneRef.current?.focus();
    const timer = setTimeout(() => router.push("/documents"), SUCCESS_REDIRECT_MS);
    return () => clearTimeout(timer);
  }, [created, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFailure("");
    const problems = organisationProblems({ name, companySize, industry, city });
    setErrors(problems);
    if (Object.keys(problems).length) {
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
      return;
    }
    if (!isCompanySize(companySize)) return;
    setSending(true);
    try {
      setCreated(await createOrganisation({ name, companySize, industry, city }));
    } catch (err) {
      setFailure(err instanceof Error ? err.message : "We couldn't set up your organisation. Try again.");
    } finally {
      setSending(false);
    }
  }

  if (created) {
    return (
      <div
        ref={doneRef}
        tabIndex={-1}
        role="status"
        className="w-full rounded-card border border-line bg-paper p-8 outline-none motion-safe:duration-300 motion-safe:animate-in motion-safe:fade-in-0 md:p-10"
      >
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-done text-paper">
          <Icon name="check" size={20} />
        </span>
        <h2 className="mt-5 font-display text-h2 text-ink">Your organisation is set up.</h2>
        <p className="mt-3 max-w-measure text-body text-muted-fg">
          <span className="text-ink">{created.name}</span> is ready. Taking you to your documents.
        </p>
        <p className="mt-4 text-body">
          <Link href="/documents" className="link">
            Go to documents now
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form
      ref={form}
      noValidate
      onSubmit={handleSubmit}
      aria-busy={sending}
      className="flex h-full w-full flex-col gap-5 rounded-card border border-line bg-paper p-5 md:p-6"
    >
      <div className="grid gap-6 sm:grid-cols-2">
        <Field id={`${id}-name`} label="Organisation name" error={errors.name}>
          <Input
            id={`${id}-name`}
            value={name}
            maxLength={ORGANISATION_LIMITS.name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="organization"
            aria-invalid={!!errors.name}
            aria-describedby={describedBy(`${id}-name`, errors.name)}
          />
        </Field>
        <Field id={`${id}-size`} label="Company size" error={errors.companySize}>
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
        <Field id={`${id}-industry`} label="Industry" optional error={errors.industry}>
          <Input
            id={`${id}-industry`}
            value={industry}
            maxLength={ORGANISATION_LIMITS.industry}
            onChange={(e) => setIndustry(e.target.value)}
            aria-invalid={!!errors.industry}
            aria-describedby={describedBy(`${id}-industry`, errors.industry)}
          />
        </Field>
        <Field id={`${id}-city`} label="City" optional error={errors.city}>
          <Input
            id={`${id}-city`}
            value={city}
            maxLength={ORGANISATION_LIMITS.city}
            onChange={(e) => setCity(e.target.value)}
            autoComplete="address-level2"
            aria-invalid={!!errors.city}
            aria-describedby={describedBy(`${id}-city`, errors.city)}
          />
        </Field>
      </div>

      {failure && (
        <p role="alert" className="rounded-control bg-blocked-tint px-4 py-3 text-body text-ink">
          {failure}
        </p>
      )}

      <div className="mt-auto flex justify-end border-t border-line pt-4">
        <Button type="submit" size="lg" disabled={sending}>
          {sending ? "Setting up…" : "Set up organisation"}
        </Button>
      </div>
    </form>
  );
}
