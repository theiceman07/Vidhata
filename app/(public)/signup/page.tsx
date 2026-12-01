import type { Metadata } from "next";
import { RequestBand } from "@/components/marketing/access-forms";
import { PageOpening } from "@/components/marketing/page-opening";
import { SignupForm } from "@/components/marketing/signup-form";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";

export const metadata: Metadata = {
  title: "Create account",
  description: "Create a Vidhataa account for your startup or MSME and start your first contract.",
};

/** Client registration, on the same full-width band as the other public forms. */
export default function SignupPage() {
  return (
    <div>
      <SiteHeader />
      <main>
        <PageOpening
          title="Create your account."
          lead="For founders and teams whose contracts Vidhataa drafts. Register with your work email, confirm it, and sign in."
        />
        <RequestBand
          title="What happens next"
          steps={[
            "You create an account with your work email and a password.",
            "We email that address so you can confirm it.",
            "Sign in and start your first document.",
          ]}
        >
          <SignupForm />
        </RequestBand>
      </main>
      <SiteFooter />
    </div>
  );
}
