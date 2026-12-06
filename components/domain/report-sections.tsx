import Link from "next/link";
import { Icon } from "@/components/shared/icon";
import type { ReportSection } from "@/lib/demo/report";

/**
 * The demo's report on a draft, folded under the status strip in place of the review summary.
 * Words and counts only: no marks of success, no score.
 */
export function ReportSections({
  sections,
  draft,
  unreadable,
}: {
  sections: ReportSection[];
  draft: number;
  /** The review summary was asked for and could not be read. */
  unreadable: boolean;
}) {
  return (
    <details className="group border-t border-line bg-paper px-5 py-2 md:px-8" data-testid="report-sections">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 rounded-control text-meta text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent [&::-webkit-details-marker]:hidden">
        <Icon name="expand_more" size={18} className="transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        <span className="font-medium">Report · Draft {draft}</span>
        <span className="text-muted-fg">Findings are for advocate review.</span>
      </summary>
      <div className="max-h-[45vh] overflow-y-auto pb-3 pt-3" tabIndex={0} role="region" aria-label="Report sections">
        {unreadable && (
          <p role="status" className="mb-3 text-meta text-ink">
            The review summary could not be read.{" "}
            <Link href="/demo/frozen" className="link">
              Open the saved outputs
            </Link>
          </p>
        )}
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {sections.map((s) => (
            <section key={s.id} data-section={s.id} className="rounded-control border border-line bg-surface p-3">
              <h2 className="text-meta font-semibold text-ink">{s.title}</h2>
              <dl className="mt-2 space-y-1 text-meta">
                {s.rows.map((r) => (
                  <div key={r.label}>
                    <dt className="text-label text-muted-fg">{r.label}</dt>
                    <dd className="text-ink">{r.value}</dd>
                  </div>
                ))}
              </dl>
              {s.items && (
                <ul className="mt-2 space-y-1 text-meta text-ink">
                  {s.items.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </div>
    </details>
  );
}
