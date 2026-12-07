import { AuroraBackdrop } from "./aurora-backdrop";
import { PublicEntry } from "./public-entry";

/**
 * The hero: one line, and the way in.
 *
 * The primary action is the prompt itself: describe the deal and intake
 * starts from what you wrote. Where there is no sign-in to send anyone to,
 * it is a sample document instead (PublicEntry). Everything else the page
 * has to say is told as the visitor scrolls.
 */
export function Hero() {
  return (
    <AuroraBackdrop>
    <section className="site-wrap">
      <div className="flex min-h-[calc(100svh-4rem)] flex-col items-center justify-center py-20 text-center">
        <h1 className="max-w-4xl font-display text-display-hero text-ink">
          AI drafts. <em className="italic">Legal experts</em> decide.
        </h1>
        <p className="mt-5 max-w-2xl text-balance text-lead text-ink/70">
          Contracts for early-stage startups and MSMEs. Describe the deal and Vidhataa drafts it. On paid plans, your draft is vetted by a legal expert.
        </p>
        <PublicEntry className="mt-10" />
      </div>
    </section>
    </AuroraBackdrop>
  );
}
