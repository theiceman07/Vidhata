import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";

export const metadata: Metadata = {
  title: "Privacy Policy",
  robots: { index: false },
};

// QA 7.2: same rationale as app/(public)/terms/page.tsx — a placeholder,
// not invented policy text, since this product handles contract data and
// its data-retention/empanelment disclosures need to be accurate, not
// drafted speculatively.
export default function PrivacyPage() {
  return (
    <div>
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl px-6 pb-20 pt-24 md:pt-32">
      <PageHeader title="Privacy Policy" back={{ fallbackHref: "/", label: "Home" }} />
      <div className="rounded-card border border-line bg-sand p-6 text-body text-ink">
        <p className="font-medium">Privacy Policy · pending publication.</p>
        <p className="mt-2 text-muted-fg">
          This page is a placeholder. Vidhataa handles contract data, so our
          Privacy Policy, including data retention, advocate empanelment
          disclosures and how findings are stored, will be published here
          before general availability, reviewed by qualified counsel. Note
          also: Vidhataa&apos;s chat agent does not give legal advice, and a
          draft is marked &quot;Draft, yet to be vetted by a legal expert&quot;.
        </p>
      </div>
    </main>
      <SiteFooter />
    </div>
  );
}
