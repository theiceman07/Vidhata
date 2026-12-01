import type { Metadata } from "next";
import Link from "next/link";
import { GlowBackdrop } from "@/components/marketing/glow-backdrop";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";
import { LISTED_CATALOGUE } from "@/lib/mock/intake-options.mock";
import { AgreementInterest } from "@/components/marketing/access-forms";

export const metadata: Metadata = {
  title: "Agreements",
  description:
    "The agreement types Vidhataa drafts, and the ones that are coming, for Indian startups and MSMEs.",
};

/** One plain line for each agreement: what it is for. A description, never advice. Keyed by the catalogue's id. */
const WHAT_IT_IS: Record<string, string> = {
  nda: "Keeps shared business information confidential between two parties.",
  sow: "Defines the work, deliverables and timelines for a project.",
  msa: "Sets the standing terms for ongoing work between two parties.",
  sla: "Sets the service levels a provider commits to deliver.",
  "letter-of-intent": "Records the main terms two parties intend to agree before a final contract.",
  "offer-letter": "Sets out the role, pay and terms offered to a new hire.",
  "confidentiality-ip": "Protects confidential information and assigns work product to the company.",
  employment: "Sets out the terms of an employee's job.",
  vendor: "Sets the terms for goods or services supplied by an MSME vendor.",
  "service-agreement": "Sets the terms for services one party provides to another.",
  "sales-agreement": "Sets the terms for the sale of goods between a seller and a buyer.",
  partnership: "Records how partners share capital, profit and responsibility.",
  consultancy: "Sets the terms for an independent consultant or freelancer's work.",
  "data-processing": "Sets how personal data is handled when one party processes it for another.",
  cofounder: "Records how founders share ownership, roles and decisions.",
  shareholders: "Sets the rights and obligations of a company's shareholders.",
  "term-sheet": "Summarises the main terms of an equity investment before the full documents.",
  "pre-shareholder": "Records terms agreed among parties ahead of a shareholders' agreement.",
  "employment-esop": "Sets the terms of a job together with an employee stock option plan.",
};

/** "an NDA", "an SOW", "a Letter of Intent": the article for the spoken name. */
function withArticle(label: string): string {
  return /^([AEIOU]|SOW|SLA|MSA|NDA)/.test(label) ? `an ${label}` : `a ${label}`;
}

const START_LINK =
  "inline-flex h-11 w-fit items-center rounded-full bg-ink px-6 text-body font-medium text-paper transition-colors hover:bg-ink/85 focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2";

/**
 * The agreement types, from the same catalogue the intake picker reads, so
 * the two never disagree: a type is Available here when it is there, and the
 * flag in lib/mock/intake-options.mock.ts is the only switch. The ones that
 * can be drafted now come first, in their own row; the rest follow, quieter.
 */
export default function ContractsPage() {
  const now = LISTED_CATALOGUE.filter((t) => t.available);
  const soon = LISTED_CATALOGUE.filter((t) => !t.available);

  return (
    <div>
      <SiteHeader />
      <main>
        <GlowBackdrop>
          <section className="site-wrap pb-10 pt-14 md:pb-14 md:pt-20">
            <div className="grid gap-x-5 gap-y-4 lg:grid-cols-2 lg:items-end">
              <h1 className="text-balance font-display text-h1 text-ink">
                The agreements Vidhataa drafts.
              </h1>
              <p className="max-w-xl text-body text-muted-fg">
                {LISTED_CATALOGUE.length} agreement types.{" "}
                {now.length} can be drafted now. The rest are coming soon: tell us which one you need and we&apos;ll let you know when it&apos;s ready.
              </p>
            </div>
          </section>
        </GlowBackdrop>

        <section className="tile-grain w-full bg-parchment">
          <div className="site-wrap space-y-14 py-12 md:py-16">
            <div>
              <h2 id="draft-now" className="font-display text-h2 text-ink">
                Draft now
              </h2>
              <ul aria-labelledby="draft-now" className="mt-5 grid gap-5 md:grid-cols-2">
                {now.map((type) => (
                  <li key={type.id} className="flex flex-col justify-between gap-8 rounded-card border border-line bg-paper p-6 md:p-8">
                    <div>
                      <span className="inline-flex w-fit items-center rounded-full bg-ink px-2.5 py-0.5 text-label font-medium text-paper">
                        Available
                      </span>
                      <p className="mt-4 font-display text-h2 text-ink">{type.label}</p>
                      <p className="mt-2 max-w-measure text-body text-muted-fg">{WHAT_IT_IS[type.id]}</p>
                    </div>
                    <Link href="/signup" aria-label={`Start a draft of ${type.label}`} className={START_LINK}>
                      Start a draft
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h2 id="coming-soon" className="font-display text-h3 text-ink">
                Coming soon
              </h2>
              <ul aria-labelledby="coming-soon" className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {soon.map((type) => (
                  <li key={type.id} className="flex flex-col justify-between gap-4 rounded-card border border-line/70 bg-paper/60 p-4">
                    <div>
                      <p className="text-body font-medium text-ink">{type.label}</p>
                      <p className="mt-1 text-meta text-muted-fg">{WHAT_IT_IS[type.id]}</p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                      <span className="inline-flex w-fit items-center text-label text-muted-fg">Coming soon</span>
                      {/* A Coming soon type is a demand signal, not a dead end (review, 25 Nov 2026). */}
                      <AgreementInterest
                        agreement={type.label}
                        accessibleName={`Tell us you need ${withArticle(type.label)}`}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
