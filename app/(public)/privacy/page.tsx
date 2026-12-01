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
        <p className="font-medium">PLACEHOLDER · This is not the Privacy Policy.</p>
        <p className="mt-2 text-muted-fg">
          No privacy policy has been published. The text is pending counsel
          and lead approval, and nothing on this page states how your data is
          handled.
        </p>
      </div>
    </main>
      <SiteFooter />
    </div>
  );
}
