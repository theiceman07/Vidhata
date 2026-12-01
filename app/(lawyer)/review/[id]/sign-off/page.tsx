"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { Icon } from "@/components/shared/icon";
import { ErrorState } from "@/components/shared/error-state";
import { Seal } from "@/components/document/seal";
import { AuditTrail } from "@/components/document/audit-trail";
import { StateLabel } from "@/components/document/state-label";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { SettlementNoteView } from "@/components/document/settlement-note-view";
import { SettlementNotesPanel } from "@/components/domain/settlement-notes-panel";
import { getDocumentForReview, getDocumentVersions, signOffDocument } from "@/lib/api/documents";
import { backendDataEnabled } from "@/lib/api/source";
import { DocumentTitle } from "@/components/shared/document-title";
import { LockedAction } from "@/components/domain/locked-action";
import { reviewScope, type ReviewScope } from "@/lib/reviewScope";
import { listSettlementNotes } from "@/lib/api/settlement-notes";
import { notAvailableInBackend } from "@/lib/api/unavailable";
import { NotAvailable } from "@/components/shared/not-available";
import { signOffBlockers } from "@/lib/findings";
import { buildAuditTrail } from "@/lib/audit";
import { useAdvocate } from "@/lib/auth/identity";
import type { ContractDocument, DocumentVersion, SettlementNote } from "@/lib/types";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";

type LoadState = "loading" | "error" | "loaded";

/**
 * Sign-off.
 *
 * The product promise is not that the first pass is clever. It is that a
 * named advocate stood behind the result. So this screen states exactly
 * what is being signed: how many findings, how they were decided, which
 * sources the document rests on, what the client was asked. Anything
 * still in the way is listed with a link to where it is resolved.
 */
const CONFIRMATIONS = [
  {
    id: "reviewed",
    short: "Every finding reviewed",
    label:
      "I have personally reviewed every finding and the underlying clause text in this document.",
  },
  {
    id: "overrides",
    short: "Reasons recorded",
    label:
      "Every finding settled against the first pass is supported by a reason recorded on the finding.",
  },
  {
    // Generic until counsel confirms. This line used to cite a Bar Council of
    // India rule by number: the team assumed it, nobody has checked what that
    // rule says or that a sign-off amounts to a legal opinion under it, and an
    // advocate should not attest to a rule number nobody has verified. The
    // original wording and the question are on the counsel list in
    // docs/superpowers/plans/2026-10-03-money-and-privacy.md.
    id: "responsibility",
    short: "Professional responsibility",
    label:
      "I sign this off under my own professional responsibility as an advocate.",
  },
  {
    id: "audit",
    short: "Audit record",
    label:
      "I understand this sign-off creates a permanent audit record attributable to my Bar enrolment.",
  },
] as const;

/** Sign-off time is a legal fact, so it is always stated in IST. */
function ist(iso: string): string {
  const stamp = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
  return `${stamp} IST`;
}

/** What the signature covers, counted from the document itself. */
function recordOf(doc: ContractDocument) {
  const sources = new Set(
    doc.findings.map((f) => f.citation.trim()).filter(Boolean),
  );
  const requests = doc.findings.filter((f) => f.changeRequest);
  return {
    findings: doc.findings.length,
    settled: doc.findings.filter((f) => f.disposition !== "pending").length,
    withNote: doc.findings.filter((f) => f.overrideNote).length,
    sources: sources.size,
    requests: requests.length,
    answered: requests.filter((f) => f.changeRequest?.response).length,
  };
}

/** The tab: "Sign-off · Employment Agreement", from the document's name before its dot ("Employment Agreement · Senior Engineer"). */
function tabTitle(doc: ContractDocument): string {
  return `Sign-off · ${doc.title.split(" · ")[0]}`;
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

function RecordList({ doc, scope }: { doc: ContractDocument; scope?: ReviewScope | null }) {
  const r = recordOf(doc);
  // The review page counts the findings of the current round; this counts every round. Both are said.
  const thisRound = scope ? scope.inScope.length : r.findings;
  const rows: [string, string][] = [
    ["Draft", `Draft ${doc.version}`],
    [
      "Findings",
      r.findings === 0
        ? "The first pass raised none"
        : `${r.settled} of ${plural(r.findings, "finding", "findings")} settled (all rounds)${thisRound !== r.findings ? ` · ${thisRound} in this round` : ""}${r.withNote > 0 ? ` · ${r.withNote} with a recorded note` : ""}`,
    ],
    [
      "Sources",
      r.sources === 0
        ? "None cited"
        : `${plural(r.sources, "source", "sources")} cited`,
    ],
    [
      "Client",
      r.requests === 0
        ? "No changes requested"
        : `${plural(r.requests, "request", "requests")} · ${r.answered} answered`,
    ],
  ];

  return (
    <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-meta">
      {rows.map(([term, value]) => (
        <div key={term} className="contents">
          <dt className="text-muted-fg">{term}</dt>
          <dd className="text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function SignOffPage() {
  const advocate = useAdvocate();
  const params = useParams<{ id: string }>();
  const [doc, setDoc] = useState<ContractDocument | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [errorMessage, setErrorMessage] = useState("");
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [notes, setNotes] = useState<SettlementNote[]>([]);
  const [versions, setVersions] = useState<DocumentVersion[]>([]);

  const load = useCallback(async () => {
    setState("loading");
    try {
      const [result, own, drafts] = await Promise.all([
        getDocumentForReview(params.id),
        notAvailableInBackend()
          ? Promise.resolve([])
          : listSettlementNotes(advocate.id, params.id),
        notAvailableInBackend() ? Promise.resolve([]) : getDocumentVersions(params.id).catch(() => []),
      ]);
      if (!result) throw new Error("Document not found.");
      setDoc(result);
      setNotes(own);
      setVersions(drafts);
      setState("loaded");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not load this document.",
      );
      setState("error");
    }
  }, [params.id, advocate.id]);

  useEffect(() => {
    load();
  }, [load]);

  if (state === "loading") {
    return (
      <div className="w-full">
        {/* Named from the first render, before the document is read. */}
        <DocumentTitle key="loading" title="Sign-off" />
        <Skeleton className="h-4 w-40" />
        <Skeleton className="mt-4 h-9 w-2/3" />
        <Skeleton className="mt-10 h-40 w-full rounded-card" />
        <Skeleton className="mt-6 h-56 w-full rounded-card" />
      </div>
    );
  }

  if (state === "error" || !doc) {
    return (
      <>
        <DocumentTitle key="error" title="Sign-off" />
        <ErrorState message={errorMessage} onRetry={load} />
      </>
    );
  }

  // Signed off, whether just now or before: the record, with the seal.
  // This is the one place the mark appears inside the product.
  if (
    (doc.status === "settled" || doc.status === "executed") &&
    doc.advocate &&
    doc.settledAt
  ) {
    // What was released to the client, read back from the record, as written.
    const released = (doc.settlementNotes ?? []).filter(
      (n) => n.releasedAt !== null,
    );
    return (
      <div className="w-full">
        <PageHeader
          back={{ fallbackHref: "/queue", label: "Queue" }}
          title={doc.title}
          meta={[doc.clientName, doc.counterpartyName]}
          actions={<StateLabel state={doc.status} variant="solid" />}
        />
        <DocumentTitle key="signed" title={tabTitle(doc)} />

        <section className="mt-8 grid items-start gap-6 rounded-card border border-line bg-paper p-5 sm:grid-cols-[minmax(0,1fr)_auto] md:p-6">
          <div className="min-w-0">
            <p className="text-label font-medium text-muted-fg">
              Reviewed and signed by
            </p>
            <p className="mt-1 font-display text-h2 text-ink">
              {doc.advocate.name}
            </p>
            <p className="mt-1 text-meta text-muted-fg">
              Enrolment{" "}
              <span className="font-mono text-label text-ink">
                {doc.advocate.bar}
              </span>
              <span aria-hidden className="mx-1.5 text-muted-fg">
                ·
              </span>
              Empanelled advocate
            </p>
            <p className="mt-1 font-mono text-label text-ink">
              {ist(doc.settledAt)}
            </p>

            <div className="mt-5 border-t border-line pt-4">
              <RecordList doc={doc} />
            </div>
          </div>
          <Seal className="h-16 w-16 sm:h-20 sm:w-20" />
        </section>

        {released.length > 0 && (
          <section className="mt-8">
            <h2 className="text-body font-medium text-ink">
              Shared with the client at sign-off
            </h2>
            <ul className="mt-2 space-y-3">
              {released.map((n) => (
                <li key={n.id}>
                  <SettlementNoteView
                    label="Note to client"
                    clauseNumber={n.clauseNumber}
                    clauseHeading={
                      doc.clauses.find((c) => c.number === n.clauseNumber)
                        ?.heading
                    }
                    text={n.text}
                    releasedAt={n.releasedAt}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-8">
          <AuditTrail entries={buildAuditTrail(doc)} title="Activity" />
        </section>

        <div className="mt-8 flex flex-wrap gap-2">
          <Button asChild>
            <Link href="/queue">Back to the queue</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/review/${doc.id}`}>Read the settled document</Link>
          </Button>
        </div>
      </div>
    );
  }

  const blockers = signOffBlockers(doc, advocate.id);
  const scope = reviewScope(doc, versions);
  const sample = !backendDataEnabled();
  const confirmedCount = CONFIRMATIONS.filter((c) => checked[c.id]).length;
  const allChecked = confirmedCount === CONFIRMATIONS.length;
  const canSignOff = blockers.length === 0 && allChecked && !submitting;
  // What signing off will also hand to the client: the notes marked to share, and no draft.
  const sharing = notes.filter(
    (n) => n.shareWithClient && n.releasedAt === null,
  ).length;
  const openFindings = blockers.filter((b) => b.findingId).length;
  const lockReason =
    blockers.length > 0
      ? openFindings === blockers.length
        ? `${plural(openFindings, "finding", "findings")} open`
        : `${plural(blockers.length, "item", "items")} open before sign-off`
      : `${confirmedCount} of ${CONFIRMATIONS.length} confirmed`;

  async function submit() {
    if (!doc) return;
    setSubmitting(true);
    try {
      setDoc(await signOffDocument(doc.id, advocate.id));
      toast.success(
        "Signed off. The client can now read the settled document.",
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Could not sign off this document.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="w-full">
      <PageHeader
        back={{ fallbackHref: `/review/${doc.id}`, label: "the document" }}
        eyebrow="Sign-off"
        title={doc.title}
        meta={[doc.clientName, doc.counterpartyName]}
        status={
          sample ? (
            <span
              title="Sample data: nothing here is recorded outside this browser tab"
              className="inline-flex items-center rounded-full border border-dashed border-ink/60 bg-surface px-2.5 py-0.5 text-label font-medium text-ink"
            >
              Sample data
            </span>
          ) : undefined
        }
      />
      <DocumentTitle key="unsigned" title={tabTitle(doc)} />

      {sample && (
        <p className="mt-3 max-w-measure text-meta text-muted-fg">
          Preview. Signing off here records nothing outside this browser tab, and the audit record
          below is sample wording.
        </p>
      )}

      {/* The record and what stands in the way, side by side from lg; stacked below. */}
      <div className="mt-8 grid items-start gap-6 lg:grid-cols-2">
        <section className="rounded-card bg-sand p-5 md:p-6">
          <h2 className="mb-3 text-body font-medium text-ink">
            What you are signing
          </h2>
          <RecordList doc={doc} scope={scope} />
        </section>

        {blockers.length > 0 ? (
          // State the fact, then where it is resolved. No document reaches a
          // client without a recorded sign-off, and none is signed off over
          // an undecided finding. The blockers come from signOffBlockers().
          <section
            role="alert"
            aria-labelledby="blockers-title"
            className="rounded-card bg-blocked-tint p-5 md:p-6"
          >
            <div className="flex items-start gap-3">
              <Icon name="error" size={24} className="mt-0.5 shrink-0 text-ink" />
              <div className="min-w-0 flex-1">
                <h2 id="blockers-title" className="text-body font-medium text-ink">
                  {plural(blockers.length, "item stands", "items stand")} between
                  this document and sign-off
                </h2>
                <p className="mt-1 text-meta text-ink">
                  Resolve {blockers.length === 1 ? "it" : "each"} in the document,
                  then come back to sign.
                </p>
                <ul className="mt-4 space-y-2">
                  {blockers.map((b) => (
                    <li key={b.label}>
                      <Link
                        href={
                          b.findingId
                            ? `/review/${doc.id}?finding=${encodeURIComponent(b.findingId)}`
                            : `/review/${doc.id}`
                        }
                        className="flex items-center justify-between gap-3 rounded-control bg-paper px-4 py-3 text-meta text-ink transition-colors hover:bg-parchment focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        <span>{b.label}</span>
                        <Icon
                          name="arrow_forward"
                          size={18}
                          className="text-muted-fg"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        ) : (
          <section className="rounded-card bg-done-tint p-5 md:p-6">
            <p className="flex items-center gap-2 text-body font-medium text-ink">
              <Icon name="check_circle" size={20} />
              Nothing stands between this document and sign-off
            </p>
            <p className="mt-1 text-meta text-ink">Confirm each statement below to sign.</p>
          </section>
        )}
      </div>

      {/* Only the advocate who holds the document writes notes to its client. */}
      {notAvailableInBackend() ? (
        <NotAvailable what="Notes to the client are" />
      ) : (
        doc.advocate?.id === advocate.id && (
          <SettlementNotesPanel
            documentId={doc.id}
            advocateId={advocate.id}
            clauses={doc.clauses}
            notes={notes}
            onNotes={setNotes}
          />
        )
      )}

      <section aria-labelledby="confirmations-title" className="mt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="confirmations-title" className="text-body font-medium text-ink">
            Confirmations
          </h2>
          <p className="text-meta text-muted-fg" aria-live="polite">
            {confirmedCount} of {CONFIRMATIONS.length} confirmed
          </p>
        </div>
        <ul className="mt-3 grid gap-3 md:grid-cols-2">
          {CONFIRMATIONS.map((confirmation) => {
            const locked = blockers.length > 0;
            const on = !!checked[confirmation.id];
            return (
              <li key={confirmation.id}>
                {/* The whole row is the label: a click anywhere on it ticks the box. */}
                <label
                  htmlFor={confirmation.id}
                  className={cn(
                    "flex min-h-[4.5rem] items-start gap-3 rounded-card p-4 transition-colors",
                    on ? "bg-done-tint" : "bg-sand",
                    locked ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-parchment",
                  )}
                >
                  <Checkbox
                    id={confirmation.id}
                    className="mt-0.5 h-5 w-5 before:-inset-2"
                    checked={on}
                    disabled={locked}
                    aria-labelledby={`${confirmation.id}-title ${confirmation.id}-text`}
                    onCheckedChange={(value) =>
                      setChecked((prev) => ({
                        ...prev,
                        [confirmation.id]: value === true,
                      }))
                    }
                  />
                  <span className="min-w-0">
                    <span id={`${confirmation.id}-title`} className="block text-meta font-medium text-ink">
                      {confirmation.short}
                    </span>
                    <span id={`${confirmation.id}-text`} className="mt-0.5 block text-meta leading-relaxed text-ink">
                      {confirmation.label}
                    </span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        {sample && (
          <p className="mt-2 text-meta text-muted-fg">
            Sample data: in this preview the audit record is not kept anywhere beyond this tab.
          </p>
        )}
      </section>

      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
        <LockedAction
          locked={!canSignOff && !submitting}
          reason={lockReason}
          describedById="sign-off-reason"
          disabled={submitting}
          onClick={submit}
        >
          {submitting
            ? "Signing off"
            : sharing > 0
              ? `Sign off and share ${plural(sharing, "note", "notes")}`
              : "Sign off as advocate"}
        </LockedAction>
        {canSignOff && (
          <p className="text-meta text-muted-fg">
            {`Signed as ${advocate.name}${advocate.bar ? ` · enrolment ${advocate.bar}` : ""}`}
          </p>
        )}
      </div>
    </div>
  );
}
