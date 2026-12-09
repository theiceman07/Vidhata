import { Icon, type IconName } from "@/components/shared/icon";
import { cn } from "@/lib/utils";
import { RawCopy } from "@/components/domain/draft-copy";
import {
  MARKER_LABEL,
  fieldOfLoc,
  plainNote,
  plainReport,
  segmentDraft,
  stampDutyView,
  type DraftOutcome,
  type DraftRefusal,
  type DraftResult,
  type MarkerKind,
  type StampStatus,
} from "@/lib/drafting";

/**
 * What the Drafting Agent returned, drawn as it was returned.
 *
 * Everything shown is a field of the response: the banner is `draft_label`, the saved line reads
 * `saved` and `version_no` (not the request's `preview`), the marker counts are `markers`, and a
 * refusal (HTTP 422 or 409) shows its message, issues or text and nothing else: never a partial draft.
 */
export function DraftingOutput({ outcome, action }: { outcome: DraftOutcome; action?: React.ReactNode }) {
  return outcome.ok ? <DraftSuccess result={outcome.result} action={action} /> : <DraftRefused refusal={outcome.refusal} />;
}

// ---------------------------------------------------------------------------- refusal

export function DraftRefused({ refusal }: { refusal: DraftRefusal }) {
  if (refusal.kind === "held") {
    return (
      <section role="status" data-testid="draft-held" className="w-full rounded-card bg-surface p-6">
        <h2 className="font-display text-h3 text-ink">{refusal.text}</h2>
      </section>
    );
  }
  return (
    <section aria-labelledby="draft-refused" className="w-full">
      <div role="alert" className="border-l-4 border-blocked bg-blocked-tint p-6">
        <p className="flex items-center gap-2 text-label font-medium text-muted">
          <Icon name="block" size={18} />
          No draft was produced
        </p>
        {refusal.kind === "text" || refusal.kind === "test_mode" ? (
          // `{ detail: "text" }`: contract type not available (422) or the state conflict (409), in its own
          // words. Or "test_mode": the backend is still the stub, and only that fact is said.
          <h2 id="draft-refused" data-refusal={refusal.kind}className="mt-2 font-display text-h3 text-ink">
            {refusal.text}
          </h2>
        ) : refusal.kind === "refused" ? (
          <>
            {/* Ours (`detail.message`): the response's own message, and its issues, in its own words. */}
            <h2 id="draft-refused" data-refusal="refused" className="mt-2 font-display text-h3 text-ink">
              {refusal.message}
            </h2>
            {refusal.issues.length > 0 && (
              <ul className="mt-4 list-disc space-y-1.5 pl-5 text-body text-ink">
                {refusal.issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <>
            {/* FastAPI's shape: no message of its own, so each error is shown with the field its loc names. */}
            <h2 id="draft-refused" data-refusal="validation" className="sr-only">
              Validation errors
            </h2>
            <ul className="mt-3 space-y-2 text-body text-ink">
              {refusal.detail.map((d, i) => {
                const field = fieldOfLoc(d.loc);
                return (
                  <li key={`${field}-${i}`} className="flex flex-wrap items-baseline gap-x-3">
                    {field && (
                      <span data-field={field} className="rounded-control bg-surface px-2 py-0.5 font-mono text-meta text-ink">
                        {field}
                      </span>
                    )}
                    <span>{d.msg}</span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------- success

const MARKER_ICON: Record<MarkerKind, IconName> = { to_be_confirmed: "flag", default: "info", advocate: "person" };

/**
 * The legend chips in the summary rail: outlined and tinted to match the inline marks, with the type said
 * by more than colour (a dashed, a plain and a heavier outline, an icon and a word each).
 */
const LEGEND_STYLE: Record<MarkerKind, string> = {
  to_be_confirmed: "border border-dashed border-ink/50 bg-move/20 text-ink",
  default: "border border-solid border-ink/30 bg-ink/[0.06] text-ink",
  advocate: "border-2 border-solid border-progress/60 bg-progress/15 text-ink",
};

/** In the run of text: a soft tint and a thin dotted underline, never a pill. */
const INLINE_STYLE: Record<MarkerKind, string> = {
  to_be_confirmed: "bg-move/25",
  default: "bg-ink/[0.07]",
  advocate: "bg-progress/15",
};

/** Said to a screen reader before the content, and in the hover or focus tip. */
const SPOKEN: Record<MarkerKind, string> = {
  to_be_confirmed: "To be confirmed:",
  default: "Default:",
  advocate: "Advocate to confirm:",
};

/**
 * A marker as it reads in the draft: only its content, in sentence case, wrapping with the sentence. The
 * brackets and the TO BE CONFIRMED / DEFAULT / ADVOCATE prefix are not shown; the kind is said in words
 * for a screen reader and in a tip on hover or focus, and the original marker is kept in `data-raw`
 * (a copy puts it back, see RawCopy). A marker with nothing after the colon shows its kind.
 */
export function MarkerMark({ marker, raw, detail }: { marker: MarkerKind; raw: string; detail?: string }) {
  const shown = (detail ?? "").trim() || MARKER_LABEL[marker];
  return (
    <mark
      data-marker={marker}
      data-raw={raw}
      data-tip={SPOKEN[marker].replace(/:$/, "")}
      tabIndex={0}
      className={cn(
        "group/marker relative rounded-sm border-b border-dotted border-ink/40 px-1 text-inherit [box-decoration-break:clone]",
        INLINE_STYLE[marker],
        "after:pointer-events-none after:absolute after:left-0 after:top-full after:z-10 after:mt-1 after:w-max after:max-w-[16rem] after:rounded-control after:bg-ink after:px-2 after:py-1 after:font-sans after:text-label after:font-medium after:leading-snug after:text-paper after:opacity-0 after:content-[attr(data-tip)]",
        "hover:after:opacity-100 focus-visible:after:opacity-100",
      )}
    >
      <span className="sr-only" data-copy-skip>{MARKER_LABEL[marker]} marker: {SPOKEN[marker]} </span>
      {shown}
    </mark>
  );
}

/** Draft text with each marker drawn as a mark; every other character is as returned. */
export function DraftText({ text }: { text: string }) {
  return (
    <>
      {segmentDraft(text).map((s, i) =>
        s.kind === "text" ? <span key={i}>{s.text}</span> : <MarkerMark key={i} marker={s.marker} raw={s.raw} detail={s.detail} />,
      )}
    </>
  );
}

/** A marker that is the whole paragraph: one tinted block with a tiny label, instead of highlight broken across lines. */
function MarkerBlock({ marker, raw, detail }: { marker: MarkerKind; raw: string; detail: string }) {
  return (
    <div data-marker={marker} data-raw={raw} className={cn("rounded-control border-l-4 border-ink/30 px-4 py-3", INLINE_STYLE[marker])}>
      <p className="font-sans text-label font-medium text-muted">{SPOKEN[marker].replace(/:$/, "")}</p>
      <p className="mt-1 font-clause text-body leading-relaxed text-ink">{detail || MARKER_LABEL[marker]}</p>
    </div>
  );
}

/** "1. Parties" then its lines, to the next numbered heading. Null when the text is not laid out that way. */
function clausesOf(text: string): Array<{ heading: string; body: string }> | null {
  const out: Array<{ heading: string; body: string[] }> = [];
  for (const line of text.split("\n")) {
    if (/^\d+\.\s+\S/.test(line)) out.push({ heading: line.trim(), body: [] });
    else if (out.length) out[out.length - 1].body.push(line);
    else if (line.trim()) return null;
  }
  return out.length ? out.map((c) => ({ heading: c.heading, body: c.body.join("\n").trim() })) : null;
}

/**
 * The text exactly as the agent returned it, laid out like a page: one tile (the clause tiles' radius, fill
 * and padding), a header row with the expand control, then each numbered clause with its paragraph at a
 * comfortable line length. Markers are drawn calmly (see MarkerMark); a copy still carries the original
 * [[...]] markers (RawCopy). Presentation only: the text is split for display and never changed.
 */
function FullText({ text }: { text: string }) {
  const clauses = clausesOf(text);
  return (
    <details className="group/full rounded-card bg-surface p-5 lg:p-8">
      <summary className="flex cursor-pointer list-none items-start justify-between gap-4 [&::-webkit-details-marker]:hidden">
        <span>
          <span className="block font-display text-h3 text-ink">Full text, as returned</span>
          <span className="mt-1 block text-meta text-muted-fg">Exactly as the drafting agent returned it</span>
        </span>
        <Icon name="expand_more" size={24} className="mt-1 shrink-0 text-muted transition-transform group-open/full:rotate-180 motion-reduce:transition-none" />
      </summary>
      <RawCopy className="mt-5 border-t border-line pt-6">
        {clauses ? (
          <div className="max-w-[70ch]">
            {clauses.map((c, i) => {
              const parts = segmentDraft(c.body);
              const whole = parts.length === 1 && parts[0].kind === "marker" ? parts[0] : null;
              return (
                <article key={`${i}-${c.heading}`} className={cn(i > 0 && "mt-6 border-t border-line pt-6")}>
                  <h3 className="font-display text-h4 font-medium text-ink">{c.heading}</h3>
                  {whole && whole.kind === "marker" ? (
                    <div className="mt-2">
                      <MarkerBlock marker={whole.marker} raw={whole.raw} detail={whole.detail} />
                    </div>
                  ) : (
                    <p className="mt-2 whitespace-pre-line font-clause text-body leading-relaxed text-ink">
                      <DraftText text={c.body} />
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <p className="max-w-[70ch] whitespace-pre-line font-clause text-body leading-relaxed text-ink">
            <DraftText text={text} />
          </p>
        )}
      </RawCopy>
    </details>
  );
}

/**
 * Two columns from lg: the clauses as tiles on the left (about two thirds), a sticky summary rail on the
 * right (about one third) with the status chips, marker counts, open questions, stamp duty and the action
 * (`action`, e.g. "Send for review"). Clauses left out, notes and the full text sit under the clauses.
 * One column below lg, the rail after the clauses.
 */
function DraftSuccess({ result, action }: { result: DraftResult; action?: React.ReactNode }) {
  const totalMarkers = result.markers.to_be_confirmed + result.markers.default + result.markers.advocate;
  return (
    <div className="w-full space-y-4">
      {/* The banner is the response's own words, and the first thing on the page: kept short and quiet.
          A label that does not say the draft is for settlement gets that line above it. */}
      <div role="note" aria-label="Draft status" className="rounded-control bg-ink px-4 py-2 text-paper">
        {!/draft for advocate settlement/i.test(result.draft_label) && (
          <p data-testid="draft-settlement-line" className="text-label font-medium leading-snug">
            Draft for Advocate Settlement
          </p>
        )}
        <p className="flex items-center gap-2.5 text-label font-medium leading-snug">
          <Icon name="flag" size={18} className="shrink-0" />
          <span data-testid="draft-banner" className="[text-wrap:balance]">{result.draft_label}</span>
        </p>
      </div>

      {/* Stamp duty first, above the draft: where the stamp paper sits on a signed contract. */}
      <StampDutyPanel result={result} />

      {/* Small screens: the action sits right under the banner, not after the whole draft. */}
      {action && <div className="flex justify-end lg:hidden">{action}</div>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,50rem)_24rem] lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-8">
          <section aria-labelledby="draft-clauses">
            <h2 id="draft-clauses" className="font-display text-h3 text-ink">
              The draft
            </h2>
            <RawCopy>
            <ol className="mt-4 space-y-4">
              {result.clauses.map((c) => (
                <li key={c.clause_no} className="rounded-card bg-surface p-5 lg:p-8">
                  <p className="flex flex-wrap items-baseline gap-x-3 text-meta text-muted-fg">
                    <span className="font-mono tabular-nums">Clause {c.clause_no}</span>
                    <span className="rounded-full border border-line px-2 py-0.5 text-label">{c.source_tier}</span>
                  </p>
                  <h3 className="mt-1 font-display text-h4 text-ink">{c.heading}</h3>
                  <p className="mt-2 whitespace-pre-line font-clause text-body leading-relaxed text-ink">
                    <DraftText text={c.text} />
                  </p>
                </li>
              ))}
            </ol>
            </RawCopy>
          </section>

          <section aria-labelledby="draft-skipped">
            <h2 id="draft-skipped" className="font-display text-h3 text-ink">
              Clauses left out
            </h2>
            {result.skipped.length === 0 ? (
              <p className="mt-2 text-meta text-muted-fg">No clause was left out.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line rounded-card bg-surface">
                {/* The backend sends a card id and a reason, no heading: the reason is the text. */}
                {result.skipped.map((s) => (
                  <li key={s.card_id} className="flex flex-wrap items-baseline gap-x-3 px-5 py-3 text-meta">
                    <span className="font-mono text-label text-muted-fg">{s.card_id}</span>
                    <span className="text-ink">{s.reason}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {(result.notes.length > 0 || result.report) && (
            <section aria-labelledby="draft-notes">
              <h2 id="draft-notes" className="font-display text-h3 text-ink">
                Notes
              </h2>
              {result.notes.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-meta text-ink">
                  {result.notes.map((n, i) => (
                    <li key={i}>{plainNote(n)}</li>
                  ))}
                </ul>
              )}
              {result.report && <p className="mt-3 text-meta text-muted-fg">{plainReport(result.report)}</p>}
            </section>
          )}

          <FullText text={result.text} />
        </div>

        <aside
          aria-label="Draft summary"
          className="min-w-0 space-y-6 rounded-card bg-sand p-5 lg:sticky lg:top-0 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto"
        >
          <div className="flex flex-wrap items-center gap-2">
            <SavedChip saved={result.saved} versionNo={result.version_no} />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-meta text-ink">
              <Icon name={result.complete ? "check_circle" : "error"} size={18} />
              {result.complete ? "Complete: no marker left" : "Not complete: markers to resolve"}
            </span>
          </div>

          <section aria-labelledby="draft-markers">
            <h2 id="draft-markers" className="text-label font-medium text-muted">
              Markers in this draft
            </h2>
            <ul className="mt-2 flex flex-wrap gap-2">
              {(["to_be_confirmed", "default", "advocate"] as const).map((kind) => (
                <li key={kind} data-marker-count={kind} className={cn("inline-flex items-center gap-2 rounded-control px-3 py-2 text-meta font-medium", LEGEND_STYLE[kind])}>
                  <Icon name={MARKER_ICON[kind]} size={18} />
                  <span>
                    {MARKER_LABEL[kind]}: {result.markers[kind]}
                  </span>
                </li>
              ))}
            </ul>
            {totalMarkers === 0 && <p className="mt-2 text-meta text-muted-fg">No marker is left in the text.</p>}
          </section>

          <section aria-labelledby="draft-questions">
            <h2 id="draft-questions" className="font-display text-h3 text-ink">
              Open questions
            </h2>
            {result.questions.length === 0 ? (
              <p className="mt-2 text-meta text-muted-fg">No open questions.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {result.questions.map((g) => (
                  <div key={g.topic} className="rounded-control bg-surface p-4">
                    <h3 className="text-meta font-medium text-ink">{g.topic}</h3>
                    <ul className="mt-2 space-y-2">
                      {g.questions.map((q) => (
                        <li key={q.slot} className="text-meta text-ink">
                          <span data-slot={q.slot}>{q.prompt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>


          {action && <div className="hidden justify-end border-t border-line pt-4 lg:flex">{action}</div>}
        </aside>
      </div>
    </div>
  );
}

function SavedChip({ saved, versionNo }: { saved: boolean; versionNo: number | null }) {
  if (!saved) {
    return (
      <span data-testid="saved-state" data-saved="false" className="inline-flex items-center gap-1.5 rounded-full border-2 border-dashed border-ink/60 px-3 py-1 text-meta font-medium text-ink">
        <Icon name="description" size={18} />
        Preview · nothing was saved
      </span>
    );
  }
  return (
    <span data-testid="saved-state" data-saved="true" className="inline-flex items-center gap-1.5 rounded-full bg-done-tint px-3 py-1 text-meta font-medium text-ink">
      <Icon name="check_circle" size={18} />
      {versionNo !== null ? `Saved as version ${versionNo}` : "Saved"}
    </span>
  );
}

const STAMP_TITLE: Record<StampStatus, string> = {
  verified: "Verified",
  check: "Provisional",
  to_be_confirmed: "To be confirmed",
  not_mapped: "Not mapped",
  no_state: "No State given",
  no_map: "No entry",
};

function StampDutyPanel({ result }: { result: DraftResult }) {
  const sd = result.stamp_duty;
  const view = stampDutyView(sd);
  return (
    <section aria-labelledby="draft-stamp" data-stamp-status={sd.status}>
      <h2 id="draft-stamp" className="font-display text-h3 text-ink">
        Stamp duty
      </h2>
      <div className="mt-3 rounded-control bg-surface p-4">
        <p className="flex flex-wrap items-center gap-3 text-meta text-ink">
          {sd.state && <span className="font-medium">{sd.state}</span>}
          <span className="rounded-full border border-line px-2.5 py-0.5 text-label">{STAMP_TITLE[sd.status]}</span>
        </p>
        {view.kind === "figures" ? (
          <dl className="mt-3 grid gap-x-6 gap-y-2 text-meta grid-cols-[6.5rem_1fr]">
            <dt className="text-muted-fg">Article</dt>
            <dd className="text-ink" data-stamp="article">{view.article}</dd>
            <dt className="text-muted-fg">Duty</dt>
            <dd className="text-ink" data-stamp="duty">{view.duty}</dd>
            {sd.e_stamping && (
              <>
                <dt className="text-muted-fg">E-stamping</dt>
                <dd className="text-ink" data-stamp="e_stamping">{sd.e_stamping}</dd>
              </>
            )}
            {sd.registration && (
              <>
                <dt className="text-muted-fg">Registration</dt>
                <dd className="text-ink" data-stamp="registration">{sd.registration}</dd>
              </>
            )}
            {view.source && (
              <>
                <dt className="text-muted-fg">Source</dt>
                <dd className="text-ink">{view.source}</dd>
              </>
            )}
          </dl>
        ) : (
          <p className="mt-3 max-w-prose text-meta text-ink" data-stamp="message">
            {view.message ?? "Not given"}
          </p>
        )}
        {view.kind === "figures" && view.advocateToConfirm && (
          <p className="mt-3 text-meta font-medium text-ink" data-stamp="confirm">
            Advocate to confirm.
          </p>
        )}
      </div>
    </section>
  );
}
