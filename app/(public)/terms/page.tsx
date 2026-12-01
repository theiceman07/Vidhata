import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";

export const metadata: Metadata = {
  title: "Terms of Service",
  robots: { index: false },
};

// QA 7.2: placeholder, deliberately not drafted here — Vidhataa's Terms of
// Service must be written or approved by a qualified person before
// publication on a legal-services product. Shipping the route with an
// explicit "pending" state is safer than either omitting it (the original
// defect) or inventing legal text.
export default function TermsPage() {
  return (
    <div>
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl px-6 pb-20 pt-24 md:pt-32">
      <PageHeader title="Terms of Service" back={{ fallbackHref: "/", label: "Home" }} />
      <div className="rounded-card border border-line bg-sand p-6 text-body text-ink">
        <p className="font-medium">PLACEHOLDER · These are not the Terms of Service.</p>
        <p className="mt-2 text-muted-fg">
          No terms have been published. The text is pending counsel and lead
          approval, and nothing on this page sets out any term of use.
        </p>
      </div>
    </main>
      <SiteFooter />
    </div>
  );
}
