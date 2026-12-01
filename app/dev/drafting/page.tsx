"use client";

import { useEffect, useRef, useState } from "react";
import { notFound } from "next/navigation";
import { DraftingOutput } from "@/components/domain/drafting-output";
import { DocumentTitle } from "@/components/shared/document-title";
import { Icon } from "@/components/shared/icon";
import { requestDraft } from "@/lib/api/drafting";
import { devPagesEnabled } from "@/lib/devOnly";
import type { DraftOutcome } from "@/lib/drafting";
import { DRAFT_CASES } from "@/lib/mock/drafting.mock";

/** The cases in three labelled rows, with plain names (the HTTP status in brackets for the errors). Display only: the ids and requests are the mock's own. */
const GROUPS: { label: string; cases: { id: string; name: string }[] }[] = [
  {
    label: "Success",
    cases: [
      { id: "preview-check", name: "Preview, markers, stamp duty to check" },
      { id: "saved", name: "Saved as a version" },
    ],
  },
  {
    label: "Stamp duty",
    cases: [
      { id: "verified", name: "Verified" },
      { id: "to-be-confirmed", name: "To be confirmed" },
      { id: "not-mapped", name: "Not mapped" },
      { id: "no-state", name: "No State given" },
      { id: "no-map", name: "No entry" },
    ],
  },
  {
    label: "Errors",
    cases: [
      { id: "validation", name: "Validation errors (422)" },
      { id: "deal-details", name: "Correct the deal details (422)" },
      { id: "not-released", name: "Could not be released (422)" },
      { id: "type-unavailable", name: "Contract type not available (422)" },
      { id: "conflict", name: "State conflict (409)" },
    ],
  },
];

const FIRST_CASE = DRAFT_CASES[0].id;

/** The cases whose answer shows in the Stamp duty box (the right rail), not at the top. */
const STAMP_IDS = new Set(GROUPS[1].cases.map((c) => c.id));
const ERROR_IDS = new Set(GROUPS[2].cases.map((c) => c.id));
const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

/** What the buttons changed, in a sentence for the live status line. */
function statusText(id: string): string {
  const name = GROUPS.flatMap((g) => g.cases).find((c) => c.id === id)?.name ?? id;
  if (STAMP_IDS.has(id)) return `Showing: Stamp duty: ${lowerFirst(name)}. The Stamp duty box below changed.`;
  if (ERROR_IDS.has(id)) return `Showing: ${name}. No draft was produced.`;
  return `Showing: ${name}. The draft below changed.`;
}

/** Classes for the brief outline. Whole strings so Tailwind sees them. */
const FLASH_ON = ["rounded-card", "outline", "outline-2", "outline-offset-4", "outline-brand"];


/**
 * Development-only: the Drafting output screen, drawn from the MOCK of POST /documents/{doc_id}/draft
 * (lib/api/drafting.ts). Each button sends a request through the same function the real call will
 * replace. Nothing is sent or saved. Not linked from the product: where this mounts is not decided.
 */
export default function DraftingOutputPage() {
  // Also checked here, not only in app/dev/layout.tsx: development only.
  if (!devPagesEnabled()) notFound();

  const [caseId, setCaseId] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<DraftOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  // Set by a click only, so the first load does not scroll.
  const scrollPending = useRef(false);
  const flashTimer = useRef<number | undefined>(undefined);

  async function run(id: string, writeUrl = true) {
    const c = DRAFT_CASES.find((x) => x.id === id);
    if (!c) return;
    setCaseId(id);
    scrollPending.current = writeUrl;
    // Kept in the address (?case=) so a case can be linked to or reloaded. No router: this page is static.
    if (writeUrl) try {
      const url = new URL(window.location.href);
      url.searchParams.set("case", id);
      window.history.replaceState(null, "", url);
    } catch {
      // The address is a convenience only.
    }
    setOutcome(null);
    setError(null);
    try {
      setOutcome(await requestDraft("doc-mock", c.request));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not prepare the draft.");
    }
  }

  // Opens on the case in the address, or the first one, so the page shows a real draft view.
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("case");
    // Not written back on load: changing the address makes Next restore the site title.
    void run(DRAFT_CASES.some((c) => c.id === wanted) && wanted ? wanted : FIRST_CASE, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // After a click: bring the changed part into view and outline it briefly. Reduced motion: a jump, no outline fade.
  useEffect(() => {
    if (!scrollPending.current || !caseId || (!outcome && !error)) return;
    scrollPending.current = false;
    const target =
      (STAMP_IDS.has(caseId) && outcome ? document.getElementById("draft-stamp")?.closest("section") : null) ?? resultRef.current;
    if (!target) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.style.scrollMarginTop = "1rem";
    target.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
    if (still) return;
    window.clearTimeout(flashTimer.current);
    const clear = () => {
      target.classList.remove(...FLASH_ON);
      target.style.transition = "";
      target.style.outlineColor = "";
    };
    clear();
    target.classList.add(...FLASH_ON);
    void target.offsetWidth;
    // Inline, so the 1.5s fade does not depend on a generated utility.
    target.style.transition = "outline-color 1500ms ease-out";
    target.style.outlineColor = "transparent";
    flashTimer.current = window.setTimeout(clear, 1700);
  }, [outcome, error, caseId]);

  const current = DRAFT_CASES.find((c) => c.id === caseId);
  return (
    <main className="w-full px-4 py-8 md:px-8">
      {/* Keyed by the case and its answer: Next restores the site title after a first load and after the address changes (?case=), so it is set again each time. */}
      <DocumentTitle key={`${caseId ?? "none"}-${outcome || error ? "shown" : "waiting"}`} title="Drafting test cases" />
      <div role="note" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-control border-2 border-dashed border-ink/60 bg-move-tint px-4 py-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-dashed border-ink/60 bg-surface px-3 py-0.5 text-meta font-medium text-ink">
          <Icon name="description" size={18} />
          Mock
        </span>
        <span className="min-w-0 flex-1 text-meta font-medium text-ink">
          Development only. Mock of POST /documents/&#123;doc_id&#125;/draft. Nothing is sent or saved.
        </span>
      </div>
      <h1 className="mt-4 font-display text-h2 text-ink">Drafting test cases</h1>
      <div className="mt-4 space-y-3" role="group" aria-label="Case">
        {GROUPS.map((g) => (
          <div key={g.label} role="group" aria-label={g.label} className="grid grid-cols-1 items-start gap-x-4 gap-y-2 sm:grid-cols-[7rem_minmax(0,1fr)]">
            <p className="flex min-h-9 items-center text-label font-medium text-muted">{g.label}</p>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {g.cases.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={caseId === c.id}
                  onClick={() => run(c.id)}
                  className="min-h-9 rounded-control border border-line px-3 py-1.5 text-meta text-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:font-medium aria-pressed:text-paper"
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>
        ))}
        {current && (
          <div className="grid grid-cols-1 items-start gap-x-4 gap-y-2 sm:grid-cols-[7rem_minmax(0,1fr)]">
            <p className="flex min-h-9 items-center text-label font-medium text-muted">Request</p>
            <code className="block min-w-0 rounded-control bg-sand px-3 py-2 font-mono text-label text-muted [overflow-wrap:anywhere]">
              request: {JSON.stringify({ ...current.request, mutual: current.request.mutual })}
            </code>
          </div>
        )}
      </div>
      <p aria-live="polite" className="mt-3 min-h-5 text-label text-muted sm:pl-[8rem]">
        {caseId && (outcome || error) ? statusText(caseId) : ""}
      </p>
      <div ref={resultRef} className="mt-8">
        {error && <p role="alert" className="text-body text-ink">{error}</p>}
        {!caseId && <p className="text-meta text-muted-fg">Choose a case.</p>}
        {caseId && !outcome && !error && <p role="status" className="text-meta text-muted-fg">Preparing the draft…</p>}
        {outcome && <DraftingOutput outcome={outcome} />}
      </div>
    </main>
  );
}
