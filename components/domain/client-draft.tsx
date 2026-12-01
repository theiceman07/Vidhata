"use client";

import { useEffect, useState } from "react";
import { DraftingOutput } from "@/components/domain/drafting-output";
import { Button } from "@/components/ui/button";
import { DocumentTitle } from "@/components/shared/document-title";
import { Icon } from "@/components/shared/icon";
import { requestDraft } from "@/lib/api/drafting";
import { backendDataEnabled, draftBackendEnabled } from "@/lib/api/source";
import { ClientDraftLive } from "@/components/domain/client-draft-live";
import type { DraftOutcome } from "@/lib/drafting";
import { DRAFT_CASES } from "@/lib/mock/drafting.mock";

/** The honest answer when the real backend is on: nothing here has run, so nothing is drawn. */
export const DRAFT_NOT_AVAILABLE = "The draft from your answers is not available yet.";

/** Said above every sample draft: it is the MOCK's fixed text, not made from this client's answers. */
export const MOCK_DRAFT_NOTICE =
  "Mock draft: sample text from a stand-in, not drafted from your answers. Nothing here was checked by an advocate.";

const SAMPLE_REQUEST = DRAFT_CASES[0].request;

/**
 * The client's own page for a document awaiting its draft. The lead's decision: the client may read the
 * draft body before sign-off, always under the Drafting Agent's own banner ("Draft for Advocate
 * Settlement"), which DraftingOutput draws from the response's `draft_label`.
 *
 * Mock mode: asks the MOCK of POST /documents/{id}/draft (lib/api/drafting.ts) for a preview and draws it.
 * Backend mode: draws no draft, because none ran; it says so.
 */
export function ClientDraft({ docId, onContinue, continuing }: { docId: string; onContinue?: () => void; continuing?: boolean }) {
  const backend = backendDataEnabled();
  const [outcome, setOutcome] = useState<DraftOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (backend) return;
    let live = true;
    requestDraft(docId, SAMPLE_REQUEST)
      .then((o) => live && setOutcome(o))
      .catch((e) => live && setError(e instanceof Error ? e.message : "We couldn't prepare the draft. Try again."));
    return () => {
      live = false;
    };
  }, [docId, backend]);

  if (backend && draftBackendEnabled()) return <ClientDraftLive docId={docId} />;

  if (backend) {
    return (
      <p data-draft-state="unavailable" className="max-w-prose rounded-card bg-parchment p-6 text-body text-ink">
        {DRAFT_NOT_AVAILABLE}
      </p>
    );
  }

  return (
    <section aria-label="Draft" data-draft-state="mock" className="w-full space-y-4">
      <DocumentTitle title="Draft" />
      {/* A level-1 heading for assistive technology only; lib/typeScale.test.ts keeps hand-written h1 elements out of portal pages. */}
      <div role="heading" aria-level={1} className="sr-only">
        Draft
      </div>
      <div role="note" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-control border-2 border-dashed border-ink/60 bg-move-tint px-4 py-3">
        {/* The same dashed outline as the "Preview · nothing was saved" chip. */}
        <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-dashed border-ink/60 bg-surface px-3 py-0.5 text-meta font-medium text-ink">
          <Icon name="description" size={18} />
          Mock
        </span>
        <span className="min-w-0 flex-1 text-meta font-medium text-ink">{MOCK_DRAFT_NOTICE}</span>
      </div>
      {error && <p role="alert" className="text-body text-ink">{error}</p>}
      {!outcome && !error && <p className="text-meta text-muted-fg">Preparing the draft…</p>}
      {outcome && (
        <DraftingOutput
          outcome={outcome}
          action={
            onContinue && outcome.ok ? (
              <Button variant="primary" onClick={onContinue} disabled={continuing}>
                Send for review
              </Button>
            ) : undefined
          }
        />
      )}
    </section>
  );
}
