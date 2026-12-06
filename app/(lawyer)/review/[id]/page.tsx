"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Tick } from "@/components/shared/tick";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { DocumentWorkspace } from "@/components/document/workspace";
import { ReviewAgent } from "@/components/document/review-agent";
import type { PaletteCommand } from "@/components/shared/command-palette";
import { AddFindingDialog } from "@/components/domain/add-finding-dialog";
import { ClaimDialog } from "@/components/domain/claim-dialog";
import { ReviewSummaryPanel } from "@/components/domain/review-summary-panel";
import { Icon } from "@/components/shared/icon";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  addFinding,
  claimDocument,
  getReviewAccess,
  getDocumentVersions,
  requestChange,
  updateFinding,
} from "@/lib/api/documents";
import { getAdvocateProfile } from "@/lib/api/advocate";
import { getReviewSummary } from "@/lib/api/reviewSummary";
import type { ReviewSummary } from "@/lib/reviewSummary";
import { addNote, deleteNote, listNotes, updateNote } from "@/lib/api/notes";
import { backendDataEnabled, demoEnabled } from "@/lib/api/source";
import { getReportSource, type ReportSource } from "@/lib/api/report";
import { buildReport } from "@/lib/demo/report";
import { showUnverifiedRuleBadge } from "@/lib/demo/rules";
import { ReportSections } from "@/components/domain/report-sections";
import { canWriteNotes } from "@/lib/noteAccess";
import { notAvailableInBackend } from "@/lib/api/unavailable";
import { buildAuditTrail } from "@/lib/audit";
import { findingNumbers, signOffBlockers } from "@/lib/findings";
import { hasSampleFindings } from "@/lib/sampleFindings";
import { SampleReviewBanner } from "@/components/domain/sample-review-banner";
import { useAdvocate } from "@/lib/auth/identity";
import { reviewScope } from "@/lib/reviewScope";
import { revisionCycle } from "@/lib/revisions";
import type {
  AdvocateNote,
  ContractDocument,
  DocumentVersion,
  MarginNotes,
} from "@/lib/types";

type LoadState = "loading" | "error" | "loaded";

const NOTES_NOT_AVAILABLE = "Notes are not available yet";

export default function ReviewPage() {
  const advocate = useAdvocate();
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialFindingId = searchParams.get("finding");
  // Mock mode only (getReviewSummary ignores it with the real backend): picks a review summary fixture.
  const layersVariant = searchParams.get("layers");
  const [doc, setDoc] = useState<ContractDocument | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [errorMessage, setErrorMessage] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimOpen, setClaimOpen] = useState(false);
  const [declaredConflicts, setDeclaredConflicts] = useState<string[]>([]);
  const [available, setAvailable] = useState(true);
  const [notes, setNotes] = useState<AdvocateNote[]>([]);
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  // In the queue and unclaimed: the backend shows an advocate nothing of it until they claim it.
  const [claimFirst, setClaimFirst] = useState<ContractDocument | null>(null);
  // The review summary recorded for this draft, or null (none recorded, or it could not be read: then nothing is claimed).
  const [summary, setSummary] = useState<ReviewSummary | null>(null);

  // Demo only: what the report sections are built from.
  const [report, setReport] = useState<ReportSource>({ raw: null, unreadable: false });

  const load = useCallback(async () => {
    setState("loading");
    setClaimFirst(null);
    try {
      const [access, profile, ownNotes, drafts, recorded, reportSource] = await Promise.all([
        getReviewAccess(params.id),
        notAvailableInBackend()
          ? Promise.resolve({
              available: true,
              declaredConflicts: [] as string[],
            })
          : getAdvocateProfile(),
        notAvailableInBackend()
          ? Promise.resolve([])
          : listNotes(params.id, advocate.id),
        notAvailableInBackend()
          ? Promise.resolve([])
          : getDocumentVersions(params.id),
        getReviewSummary(params.id, layersVariant).catch(() => null),
        getReportSource(params.id, layersVariant),
      ]);
      if (access.kind === "unavailable") {
        throw new Error(
          "This document isn't open to you. It may be held by another advocate, may have left your queue, or may not exist.",
        );
      }
      setAvailable(profile.available);
      setDeclaredConflicts(profile.declaredConflicts);
      setSummary(recorded);
      setReport(reportSource);
      if (access.kind === "claim_first") {
        setDoc(null);
        setClaimFirst(access.doc);
      } else {
        setDoc(access.doc);
        setNotes(ownNotes);
        setVersions(drafts);
      }
      setState("loaded");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not load this document.",
      );
      setState("error");
    }
  }, [params.id, advocate.id, layersVariant]);

  useEffect(() => {
    load();
  }, [load]);

  // The advocate's own margin notes. Working paper: no busy state, no
  // record, and nothing here reaches the client.
  const marginNotes = useMemo<MarginNotes>(
    () =>
      notAvailableInBackend()
        ? {
            items: [],
            access: {
              add: { allowed: false, reason: NOTES_NOT_AVAILABLE },
              change: { allowed: false, reason: NOTES_NOT_AVAILABLE },
            },
            onAdd: async () => false,
            onUpdate: async () => false,
            onDelete: async () => {},
          }
        : {
            items: notes,
            access: doc ? canWriteNotes(doc, advocate.id) : undefined,
            // A refusal is stated and returns false, so the composer stays open with the text.
            onAdd: async (clauseId, text) => {
              try {
                const note = await addNote({
                  documentId: params.id,
                  clauseId,
                  advocateId: advocate.id,
                  text,
                });
                setNotes((prev) => [...prev, note]);
                return true;
              } catch (err) {
                toast.error(
                  err instanceof Error
                    ? err.message
                    : "Could not keep this note.",
                );
                return false;
              }
            },
            onUpdate: async (noteId, text) => {
              try {
                const note = await updateNote(noteId, advocate.id, text);
                setNotes((prev) =>
                  prev.map((n) => (n.id === noteId ? note : n)),
                );
                return true;
              } catch (err) {
                toast.error(
                  err instanceof Error
                    ? err.message
                    : "Could not save this note.",
                );
                return false;
              }
            },
            onDelete: async (noteId) => {
              const removed = notes.find((n) => n.id === noteId);
              try {
                await deleteNote(noteId, advocate.id);
              } catch (err) {
                toast.error(
                  err instanceof Error
                    ? err.message
                    : "Could not remove this note.",
                );
                return;
              }
              setNotes((prev) => prev.filter((n) => n.id !== noteId));
              if (removed) {
                toast("Note removed", {
                  action: {
                    label: "Undo",
                    onClick: async () => {
                      try {
                        const restored = await addNote({
                          documentId: removed.documentId,
                          clauseId: removed.clauseId,
                          advocateId: removed.advocateId,
                          text: removed.text,
                        });
                        setNotes((prev) => [...prev, restored]);
                      } catch (err) {
                        toast.error(
                          err instanceof Error
                            ? err.message
                            : "Could not keep this note.",
                        );
                      }
                    },
                  },
                });
              }
            },
          },
    [notes, params.id, doc, advocate.id],
  );

  /** Every mutation goes through here: busy while it runs, errors stated. */
  const run = useCallback(
    async (action: () => Promise<ContractDocument>, failure: string) => {
      setBusy(true);
      try {
        const updated = await action();
        setDoc(updated);
        return updated;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : failure);
        return null;
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  /**
   * Settling is a decision on the record, so it is always undoable from
   * the toast, including the single-keystroke C path, where a
   * confirmation dialog would only slow down legitimate adjudication.
   */
  const handleSettle = useCallback(
    async (findingId: string, note: string | null) => {
      if (!doc) return;
      const updated = await run(
        () =>
          updateFinding(
            doc.id,
            findingId,
            {
              disposition: note ? "overridden" : "confirmed",
              overrideNote: note,
            },
            advocate.id,
          ),
        "Could not settle this finding.",
      );
      if (!updated) return;
      const n = findingNumbers(updated)[findingId];
      toast.success(`Finding ${n} settled`, {
        // The real backend records a decision and has no way to take it back yet, so no Undo is offered there.
        action: backendDataEnabled()
          ? undefined
          : {
              label: "Undo",
              onClick: async () => {
                const reverted = await updateFinding(
                  doc.id,
                  findingId,
                  { disposition: "pending", overrideNote: null },
                  advocate.id,
                );
                setDoc(reverted);
              },
            },
      });
    },
    [doc, run, advocate.id],
  );

  const handleReopen = useCallback(
    async (findingId: string) => {
      if (!doc) return;
      await run(
        () =>
          updateFinding(
            doc.id,
            findingId,
            { disposition: "pending", overrideNote: null },
            advocate.id,
          ),
        "Could not reopen this finding.",
      );
    },
    [doc, run, advocate.id],
  );

  const handleRequestChange = useCallback(
    async (findingId: string, request: string) => {
      if (!doc) return;
      const updated = await run(
        () => requestChange(doc.id, findingId, request, advocate),
        "Could not send this request.",
      );
      if (updated) toast.success("Request sent to the client");
    },
    [doc, run, advocate],
  );

  // Every Claim on this page asks for the conflict declaration first.
  const handleClaim = useCallback(() => setClaimOpen(true), []);

  const confirmClaim = useCallback(async () => {
    const target = doc ?? claimFirst;
    if (!target) return;
    setClaiming(true);
    try {
      const updated = await claimDocument(target.id, advocate, {
        noConflictWithEitherParty: true,
      });
      setDoc(updated);
      setClaimFirst(null);
      setClaimOpen(false);
      toast.success("Claimed. The document is yours to review.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not claim this document.",
      );
    } finally {
      setClaiming(false);
    }
  }, [doc, claimFirst, advocate]);

  const blockers = useMemo(
    () => (doc ? signOffBlockers(doc, advocate.id) : []),
    [doc, advocate.id],
  );

  // A re-review is scoped to what the last round changed. A first review has
  // no earlier draft, and a signed-off document has nothing left to decide.
  const scope = useMemo(() => {
    if (!doc || doc.status === "settled" || doc.status === "executed")
      return null;
    return reviewScope(doc, versions);
  }, [doc, versions]);

  const commands = useMemo<PaletteCommand[]>(() => {
    if (!doc) return [];
    const list: PaletteCommand[] = [];
    const mine = doc.advocate?.id === advocate.id;
    if (!doc.advocate && available) {
      list.push({
        id: "claim",
        group: "Document",
        label: "Claim this document",
        icon: "person",
        onSelect: handleClaim,
      });
    }
    if (
      mine &&
      blockers.length === 0 &&
      doc.status !== "settled" &&
      doc.status !== "executed"
    ) {
      list.push({
        id: "sign-off",
        group: "Document",
        label: "Sign off",
        icon: "check_circle",
        onSelect: () => router.push(`/review/${doc.id}/sign-off`),
      });
    }
    return list;
  }, [doc, available, blockers.length, handleClaim, router, advocate.id]);

  if (state === "loading") {
    return (
      <div className="flex h-full flex-col">
        <div className="space-y-2 border-b border-line px-5 py-3">
          <Skeleton className="h-5 w-72" />
          <Skeleton className="h-3 w-96" />
        </div>
        <div className="grid flex-1 gap-px lg:grid-cols-[240px_1fr]">
          <Skeleton className="hidden h-full rounded-none lg:block" />
          <div className="space-y-3 p-10">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
      </div>
    );
  }

  if (state === "loaded" && !doc && claimFirst) {
    return (
      <div className="w-full">
        <PageHeader
          back={{ fallbackHref: "/queue", label: "Queue" }}
          eyebrow="In your queue · unclaimed"
          title={claimFirst.title}
        />
        <p role="status" className="mt-4 max-w-prose text-body text-ink">
          The text and findings open once you claim this document. Until then the service shows
          you only what the queue lists.
        </p>
        <div className="mt-6 flex gap-3">
          <Button onClick={handleClaim} disabled={claiming || !available}>
            {claiming ? "Claiming" : "Claim to read"}
          </Button>
          <Button variant="outline" onClick={() => router.push("/queue")}>
            Back to the queue
          </Button>
        </div>
        {!available && (
          <p className="mt-3 text-meta text-muted-fg">
            You are marked unavailable for new claims. Change this in your profile.
          </p>
        )}
        <ClaimDialog
          doc={claimFirst}
          declaredConflicts={declaredConflicts}
          open={claimOpen}
          onOpenChange={setClaimOpen}
          onConfirm={confirmClaim}
          claiming={claiming}
        />
      </div>
    );
  }

  if (state === "error" || !doc) {
    return <ErrorState message={errorMessage} onRetry={load} />;
  }

  const settled = doc.status === "settled" || doc.status === "executed";
  const mine = doc.advocate?.id === advocate.id;
  const canAdjudicate = mine && !settled;
  const unclaimed = !doc.advocate;
  const owner = unclaimed
    ? "Unclaimed"
    : mine
      ? "Claimed by you"
      : `Held by ${doc.advocate?.name}`;

  return (
    <>
      {hasSampleFindings(doc.findings) && <SampleReviewBanner />}
      <DocumentWorkspace
        doc={doc}
        role="advocate"
        numbering={findingNumbers(doc)}
        trail={buildAuditTrail(doc)}
        back={{ href: "/queue", label: "Queue" }}
        owner={owner}
        canAdjudicate={canAdjudicate}
        claim={
          unclaimed
            ? {
                onClaim: handleClaim,
                claiming,
                disabledReason: available
                  ? null
                  : "You are marked unavailable for new claims. Change this in your profile.",
              }
            : undefined
        }
        blockers={settled ? undefined : blockers}
        aside={
          settled && doc.settledAt ? (
            <span className="inline-flex items-center gap-1 text-label text-ink">
              <Tick state="done" size="sm" />
              Signed off by {doc.advocate?.name}
            </span>
          ) : undefined
        }
        layers={
          demoEnabled() ? (
            <ReportSections
              sections={buildReport(report.raw, {
                findings: doc.findings.length,
                unverified: doc.findings.filter(showUnverifiedRuleBadge).length,
              })}
              draft={doc.version}
              unreadable={report.unreadable}
            />
          ) : (
            <ReviewSummaryPanel
              summary={summary}
              clauseCount={doc.clauses.length}
              draft={doc.version}
            />
          )
        }
        commands={commands}
        initialFindingId={initialFindingId}
        notes={marginNotes}
        scope={scope}
        revisions={revisionCycle(doc)}
        companion={({ goToClause, openFinding }) => (
          <ReviewAgent
            doc={doc}
            advocateId={advocate.id}
            onCite={goToClause}
            onOpenFinding={openFinding}
          />
        )}
        actions={
          unclaimed ? (
            <Button
              size="sm"
              onClick={handleClaim}
              disabled={claiming || !available}
            >
              {claiming ? "Claiming" : "Claim document"}
            </Button>
          ) : canAdjudicate ? (
            <>
              <AddFindingDialog
                clauses={doc.clauses}
                open={dialogOpen}
                onOpenChange={setDialogOpen}
                onAdd={async (finding) => {
                  const updated = await run(
                    () => addFinding(doc.id, finding, advocate.id),
                    "Could not add this finding.",
                  );
                  if (updated) setDialogOpen(false);
                }}
              />
              <SignOffButton
                blockers={blockers}
                onClick={() => router.push(`/review/${doc.id}/sign-off`)}
              />
            </>
          ) : null
        }
        onSettle={handleSettle}
        onReopen={backendDataEnabled() ? undefined : handleReopen}
        onRequestChange={handleRequestChange}
        busy={busy}
      />
      <ClaimDialog
        doc={doc}
        declaredConflicts={declaredConflicts}
        open={claimOpen}
        onOpenChange={setClaimOpen}
        onConfirm={confirmClaim}
        claiming={claiming}
      />
    </>
  );
}

/**
 * Sign off, locked while anything stands in the way. A disabled button gets no hover, so the reason
 * sits on the wrapper (a tooltip) and in text a screen reader is pointed at, with a small lock so it
 * reads as locked and not broken.
 */
function SignOffButton({ blockers, onClick }: { blockers: { findingId?: string | null }[]; onClick: () => void }) {
  if (blockers.length === 0) {
    return (
      <Button size="sm" onClick={onClick}>
        Sign off
      </Button>
    );
  }
  const open = blockers.filter((b) => b.findingId).length;
  const reason =
    open === blockers.length
      ? `${open} ${open === 1 ? "finding" : "findings"} open`
      : `${blockers.length} ${blockers.length === 1 ? "item" : "items"} open before sign-off`;
  return (
    <span title={reason} className="inline-flex">
      <Button size="sm" disabled aria-describedby="sign-off-locked" className="gap-1 max-sm:px-3">
        <Icon name="lock" size={16} />
        Sign off
      </Button>
      <span id="sign-off-locked" className="sr-only">
        {reason}
      </span>
    </span>
  );
}
