import type { Metadata } from "next";
import { Icon } from "@/components/shared/icon";
import { PageOpening } from "@/components/marketing/page-opening";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";

export const metadata: Metadata = {
  title: "Status",
  description: "Not live: sample status, no real monitoring.",
  robots: { index: false },
};

/** The label that stands over the whole page and on every row. A test holds the exact text. */
export const STATUS_NOT_LIVE = "Not live: sample status, no real monitoring";

/**
 * The parts of the product a status page would cover. The status words are SAMPLE text: nothing is
 * monitored, nothing was checked, and no figure (uptime, response time, date or time of a check) is
 * shown, because none was measured.
 */
export const SAMPLE_COMPONENTS: { name: string; sample: string }[] = [
  { name: "Web app", sample: "Operational" },
  { name: "Sign-in", sample: "Operational" },
  { name: "Drafting", sample: "Degraded" },
  { name: "Advocate review", sample: "Operational" },
];

export default function StatusPage() {
  return (
    <div>
      <SiteHeader />
      <main>
        <PageOpening title="Status." lead="This page does not report on the live service." />
        <section className="site-wrap pb-24">
          <div role="note" className="flex items-start gap-3 rounded-card border border-line bg-ink px-6 py-5 text-paper">
            <Icon name="warning" size={24} className="mt-0.5 shrink-0" />
            <p className="text-body font-medium">{STATUS_NOT_LIVE}.</p>
          </div>
          <ul className="mt-6 divide-y divide-line rounded-card border border-line bg-paper">
            {SAMPLE_COMPONENTS.map((c) => (
              <li key={c.name} className="flex flex-wrap items-center justify-between gap-2 px-6 py-4">
                <span className="text-body font-medium text-ink">{c.name}</span>
                <span className="inline-flex items-center gap-2 text-meta text-muted-fg">
                  <span className="rounded-full border border-line px-2.5 py-0.5 text-label font-medium">Sample</span>
                  {c.sample}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-meta text-muted-fg">
            These words are examples of how a status page would read. Nothing here was checked.
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
