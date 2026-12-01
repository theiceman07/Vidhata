import { PageHeader } from "@/components/shared/page-header";
import { OrganisationSetupForm } from "@/components/domain/organisation-setup-form";

const STEPS = [
  "Set up your organisation",
  "Create or upload your first contract",
  "An advocate reviews and signs off",
];

/**
 * Organisation setup for a client with no organisation yet. The client portal sends a client with no
 * organisation here (PortalGate, via the MOCK getMe). This page is never checked, so it cannot loop. The form calls a MOCK (lib/api/organisation.ts) until the backend
 * endpoint exists.
 *
 * Two tiles on a wide screen (form about two thirds, what happens next one third), stacked on a
 * small one. On a tall screen the pair sits in the vertical middle of the page.
 */
export default function OrganisationSetupPage() {
  return (
    <div className="w-full md:flex md:min-h-[calc(100vh-3rem)] md:flex-col md:justify-center">
      <PageHeader
        title="Set up your organisation."
        description="Your documents belong to your organisation. Tell us its name and size to get started."
      />
      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <OrganisationSetupForm />
        </div>
        <aside
          aria-labelledby="org-next-heading"
          className="rounded-card border border-line bg-shell p-5 md:p-6"
        >
          <h2 id="org-next-heading" className="font-display text-h3 text-ink">
            What happens next
          </h2>
          <ol className="mt-4 space-y-3">
            {STEPS.map((step, i) => (
              <li key={step} className="flex items-start gap-3 text-body text-ink">
                <span
                  aria-hidden
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink font-mono text-notation text-paper"
                >
                  {i + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <p className="mt-5 border-t border-line pt-4 text-meta text-muted-fg">
            Company size and city help us set up your workspace. You can leave the optional fields blank.
          </p>
        </aside>
      </div>
    </div>
  );
}
