import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { UnverifiedRuleBadge } from "@/components/domain/unverified-rule-badge";
import { demoEnabled } from "@/lib/api/source";
import { NO_FINDINGS_RECORDED, NOT_RECORDED } from "@/lib/demo/copy";
import { listFrozen, readFrozen } from "@/lib/demo/frozenFiles";

export const metadata: Metadata = { title: "Saved demo output", robots: { index: false, follow: false } };

export const dynamicParams = false;
export function generateStaticParams() {
  return demoEnabled() ? listFrozen().map(({ slot }) => ({ slot })) : [];
}

export default async function FrozenPage({ params }: { params: Promise<{ slot: string }> }) {
  const found = readFrozen((await params).slot);
  if (!found) notFound();
  const { slot, output } = found;
  const back = (
    <Link href="/demo/frozen" className="link text-meta">
      All saved outputs
    </Link>
  );
  if (!output) {
    return (
      <>
        {back}
        <p role="alert" className="mt-4 text-body text-ink">
          The saved file {slot} could not be read, so none of it is shown.
        </p>
      </>
    );
  }
  const facts: [string, string][] = [
    ["File", output.file],
    ["Contract type", output.contractType],
    ["Source", output.sourceNote],
    ["Run mode", output.mode],
    ["Saved at", output.savedAt],
    ["Backend commit", output.commit],
    ["Triage tier (a routing indicator, not a legal assessment)", output.tier],
  ];
  return (
    <>
      <PageHeader back={{ fallbackHref: "/demo/frozen", label: "Saved outputs" }} title={slot} />
      <dl className="mt-4 grid gap-x-4 gap-y-1 text-meta sm:grid-cols-[16rem_minmax(0,1fr)]">
        {facts.map(([term, value]) => (
          <div key={term} className="contents">
            <dt className="text-muted-fg">{term}</dt>
            <dd className="break-words text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      <h2 className="mt-8 font-display text-h3 text-ink">Findings, for advocate review</h2>
      {!output.findings ? (
        <p className="mt-2 text-body text-ink">{NOT_RECORDED}</p>
      ) : output.findings.length === 0 ? (
        <p className="mt-2 text-body text-ink">{NO_FINDINGS_RECORDED}</p>
      ) : (
        <ol className="mt-3 space-y-3">
          {output.findings.map((f, i) => (
            <li key={i} className="rounded-card bg-surface p-4">
              <p className="flex flex-wrap items-center gap-2 text-meta text-muted-fg">
                <span>{f.clause}</span>
                <span>Severity: {f.severity}</span>
                <UnverifiedRuleBadge finding={{ source: "pipeline", ruleVerified: f.ruleVerified }} />
              </p>
              <p className="mt-2 text-body text-ink">{f.description}</p>
              <p className="mt-2 text-meta text-ink">Suggested remedy: {f.remedy}</p>
              <p className="mt-1 text-meta text-muted-fg">
                Rule: {f.rule} · Source: {f.citation}
              </p>
            </li>
          ))}
        </ol>
      )}

      <h2 className="mt-8 font-display text-h3 text-ink">Not assessed</h2>
      {!output.notAssessed ? (
        <p className="mt-2 text-body text-ink">{NOT_RECORDED}</p>
      ) : output.notAssessed.length === 0 ? (
        <p className="mt-2 text-body text-ink">No not-assessed items are listed. This does not mean everything was checked.</p>
      ) : (
        <ul className="mt-3 space-y-1 text-meta text-ink">
          {output.notAssessed.map((n, i) => (
            <li key={i}>
              {n.layer} · {n.id}: {n.reason}
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-8 font-display text-h3 text-ink">Withheld by the citation gate</h2>
      {!output.blocked ? (
        <p className="mt-2 text-body text-ink">{NOT_RECORDED}</p>
      ) : output.blocked.length === 0 ? (
        <p className="mt-2 text-body text-ink">None listed.</p>
      ) : (
        <ul className="mt-3 space-y-1 text-meta text-ink">
          {output.blocked.map((b, i) => (
            <li key={i}>
              {b.rule}: {b.reason}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
