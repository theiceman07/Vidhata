"use client";

import { useState } from "react";
import { DraftingOutput } from "@/components/domain/drafting-output";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { HELD_DRAFT_TEXT, requestDraft } from "@/lib/api/drafting";
import {
  partyRolesFor,
  asksMutual,
  asksSupplierCategory,
  asksMobilisationDate,
  asksNotice,
  asksPaymentTimeOfEssence,
  usesPartiesList,
  partiesLimits,
  emptyPartiesForm,
  emptyListParty,
  type ListParty,
  isValidEmail,
  NOTICE_HELP,
  partiesNote,
  timeOfEssenceHelp,
  SUPPLIER_CATEGORIES,
  buildDraftRequest,
  draftFormReady,
  answerLabel,
  draftFormWithPrefill,
  questionsToAsk,
  type DraftForm,
  type PartiesForm,
  type PartyFields,
  type PartyType,
} from "@/lib/draftForm";
import type { DraftOutcome, DraftQuestion } from "@/lib/drafting";
import type { ModelledContractType } from "@/lib/types";
import { cn } from "@/lib/utils";

// The wizard's own panel (components/domain/intake-wizard.tsx), so this page reads as the same family.
const PANEL = "rounded-card border border-line bg-parchment p-5 sm:p-7 lg:p-8";
const FIELD = "h-11 w-full rounded-control border border-line bg-surface px-3 text-body text-ink";

/**
 * The client's draft page when the real Drafting Agent is on (both NEXT_PUBLIC_VIDHATA_DATA=backend
 * and NEXT_PUBLIC_VIDHATA_DRAFT=1). Step one asks the deal facts and both parties (named for this
 * contract, e.g. Buyer and Supplier); the server drafts a preview and returns the questions still
 * open, grouped by topic. The client answers them and updates the preview as often as they like.
 * Every call is a preview: nothing is saved. Everything shown comes from the server's reply.
 */
export function ClientDraftLive({ docId, type = "other", code }: { docId: string; type?: ModelledContractType | "other"; code?: string }) {
  const roles = partyRolesFor(code, type);
  const [form, setForm] = useState<DraftForm>(() => {
    const f = draftFormWithPrefill(docId);
    if (usesPartiesList(code)) {
      f.list = emptyPartiesForm(code);
      // The wizard's first party is the company on a SHA, Pre-SHA or Founders' Agreement.
      if (f.first.name) f.list.company.name = f.first.name;
    }
    return f;
  });
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<DraftOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ready = draftFormReady(form, code, answers);
  const open = outcome?.ok ? outcome.result.questions : outcome?.refusal.kind === "held" ? outcome.refusal.questions : null;
  const questions = open ? questionsToAsk(open, code) : [];

  async function preview(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      setOutcome(await requestDraft(docId, buildDraftRequest(form, type, answers, code)));
    } catch (err) {
      setOutcome(null);
      setError(err instanceof Error ? err.message : "We couldn't prepare the draft. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const setParty = (which: "first" | "second", patch: Partial<PartyFields>) =>
    setForm((f) => ({ ...f, [which]: { ...f[which], ...patch } }));
  const setField = (k: "effective_date" | "term_months" | "seat") => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <section aria-label="Draft" data-draft-state="live" className="flex w-full flex-col">
      <PageHeader
        back={{ fallbackHref: "/documents", label: "Documents" }}
        title="Draft"
        description="Tell us who the parties are and the deal facts. We prepare a preview of the draft and list what is still open. Nothing is saved, and an advocate settles the final text."
      />

      <form onSubmit={preview} className="w-full space-y-6 pb-8">
        {partiesNote(code) && (
          <p className="rounded-control border border-line bg-surface p-3 text-body text-ink" data-testid="parties-note">
            {partiesNote(code)}
          </p>
        )}
        {usesPartiesList(code) ? (
          <PartiesListForm code={code} list={form.list} onChange={(list) => setForm((f) => ({ ...f, list }))} />
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className={PANEL}>
              <PartyFieldset id="first" legend={roles.first} notice={asksNotice(code)} party={form.first} onChange={(p) => setParty("first", p)} />
            </div>
            <div className={PANEL}>
              <PartyFieldset id="second" legend={roles.second} notice={asksNotice(code)} party={form.second} onChange={(p) => setParty("second", p)} />
            </div>
          </div>
        )}

        <div className={cn(PANEL, "space-y-5")}>
          <p className="font-display text-h4 text-ink">The deal</p>
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="effective_date">Effective date</Label>
              <Input id="effective_date" className="h-12" type="date" value={form.effective_date} onChange={setField("effective_date")} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="term_months">Term (months)</Label>
              <Input id="term_months" className="h-12" type="number" min={1} max={120} value={form.term_months} onChange={setField("term_months")} required />
            </div>
            <div className="space-y-1 md:col-span-2 xl:col-span-1">
              <Label htmlFor="seat">City where it will be signed</Label>
              <Input id="seat" className="h-12" value={form.seat} onChange={setField("seat")} placeholder="For example, Mumbai" required />
              <p className="text-meta text-muted-fg">This sets the courts, the arbitration seat and the State for stamp duty.</p>
            </div>
          </div>
          {asksSupplierCategory(code) && (
            <div className="space-y-1 md:max-w-md">
              <Label htmlFor="supplier_category">Is the supplier a micro, small or medium enterprise?</Label>
              <select
                id="supplier_category"
                className={FIELD}
                value={answers.supplier_category ?? ""}
                onChange={(e) => setAnswers((a) => ({ ...a, supplier_category: e.target.value }))}
              >
                <option value="">Not answered yet</option>
                {SUPPLIER_CATEGORIES.map((o) => (
                  <option key={o} value={o}>
                    {answerLabel(o)}
                  </option>
                ))}
              </select>
              <p className="text-label text-muted-fg">
                If you leave this blank, one clause that depends on it is left out of the draft and listed as skipped.
              </p>
            </div>
          )}
          {timeOfEssenceHelp(code) && (
            <p className="rounded-control border border-line bg-surface p-3 text-meta text-ink" data-testid="time-of-essence-help">
              {timeOfEssenceHelp(code)}
            </p>
          )}
          {asksMobilisationDate(code) && (
            <div className="space-y-1 md:max-w-xs">
              <Label htmlFor="mobilisation_date">Mobilisation date</Label>
              <Input
                id="mobilisation_date"
                className="h-12"
                type="date"
                value={answers.mobilisation_date ?? ""}
                onChange={(e) => setAnswers((a) => ({ ...a, mobilisation_date: e.target.value }))}
                required
              />
              <p className="text-label text-muted-fg">The date the supplier starts. If it is left blank, the draft is missing that date.</p>
            </div>
          )}
          {asksPaymentTimeOfEssence(code) && (
            <div className="space-y-1" data-testid="payment-time-of-essence">
              <p className="text-body text-ink" id="payment_toe_label">Should payment dates also be of the essence?</p>
              <div className="flex gap-4 text-body text-ink" role="radiogroup" aria-labelledby="payment_toe_label">
                {[
                  ["true", "Yes"],
                  ["false", "No"],
                ].map(([v, label]) => (
                  <label key={v} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="payment_time_of_essence"
                      value={v}
                      checked={(answers.payment_time_of_essence ?? "false") === v}
                      onChange={() => setAnswers((a) => ({ ...a, payment_time_of_essence: v }))}
                    />
                    {label}
                  </label>
                ))}
              </div>
              <p className="text-label text-muted-fg">Left alone, the answer is No.</p>
            </div>
          )}
          {asksMutual(type) && (
            <label className="flex items-center gap-2 text-body text-ink">
              <input type="checkbox" checked={form.mutual} onChange={(e) => setForm((f) => ({ ...f, mutual: e.target.checked }))} />
              Both parties share confidential information (mutual)
            </label>
          )}
        </div>

        {questions.length > 0 && (
          <div className={cn(PANEL, "space-y-5")} data-testid="draft-questions-form">
            <div>
              <p className="font-display text-h4 text-ink">Questions for this contract</p>
              <p className="mt-1 text-meta text-muted-fg">
                Answer what you can and update the preview. Anything left blank stays marked in the draft for you or the
                advocate to fill in.
              </p>
            </div>
            <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
              {questions.map((g) => (
                <fieldset key={g.topic} className="space-y-3 rounded-control bg-surface p-4">
                  <legend className="px-1 text-meta font-medium text-ink">{g.topic}</legend>
                  {g.questions.map((q) => (
                    <QuestionField
                      key={q.slot}
                      q={q}
                      value={answers[q.slot] ?? ""}
                      onChange={(v) => setAnswers((a) => ({ ...a, [q.slot]: v }))}
                    />
                  ))}
                </fieldset>
              ))}
            </div>
          </div>
        )}

        <Button type="submit" variant="primary" disabled={!ready || busy}>
          {busy ? "Preparing the draft…" : outcome ? "Update the preview" : "Preview the draft"}
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-body text-ink">
          {error}
        </p>
      )}
      {outcome && (outcome.ok ? <DraftHeld /> : <DraftingOutput outcome={outcome} />)}
    </section>
  );
}

/** A client reads no draft text, clause, note or report before an advocate signs off. */
export function DraftHeld() {
  return (
    <section role="status" data-testid="draft-held" className="w-full rounded-card bg-surface p-6">
      <h2 className="font-display text-h3 text-ink">{HELD_DRAFT_TEXT}</h2>
    </section>
  );
}

function PartyFieldset({
  id,
  legend,
  party,
  notice,
  onChange,
}: {
  id: string;
  legend: string;
  party: PartyFields;
  notice: boolean;
  onChange: (patch: Partial<PartyFields>) => void;
}) {
  const addressLabel = party.type === "company" ? "Registered office address" : "Residential address";
  return (
    <fieldset className="space-y-3" data-party={id}>
      <legend className="font-display text-h4 text-ink">{legend}</legend>
      <div className="flex gap-4 text-body text-ink" role="radiogroup" aria-label={`${legend}: company or individual`}>
        {(["company", "individual"] as PartyType[]).map((t) => (
          <label key={t} className="flex items-center gap-2">
            <input type="radio" name={`${id}_type`} value={t} checked={party.type === t} onChange={() => onChange({ type: t })} />
            {t === "company" ? "A company" : "An individual"}
          </label>
        ))}
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${id}_name`}>{party.type === "company" ? "Full legal name of the company" : "Full name"}</Label>
        <Input id={`${id}_name`} className="h-12" value={party.name} onChange={(e) => onChange({ name: e.target.value })} required />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${id}_address`}>{addressLabel}</Label>
        <Input id={`${id}_address`} className="h-12" value={party.address} onChange={(e) => onChange({ address: e.target.value })} />
      </div>
      {notice && <NoticeFields id={id} party={party} onChange={onChange} />}
    </fieldset>
  );
}

function QuestionField({ q, value, onChange }: { q: DraftQuestion; value: string; onChange: (v: string) => void }) {
  const id = `q_${q.slot}`;
  const hint =
    q.status === "default" && q.default ? `Left blank, the draft uses: ${answerLabel(q.default)}` : null;
  if (q.kind === "yes_no") {
    return (
      <div className="space-y-1">
        <p className="text-meta text-ink" id={`${id}_label`}>{q.prompt}</p>
        <div className="flex gap-4 text-meta text-ink" role="radiogroup" aria-labelledby={`${id}_label`}>
          {["Yes", "No"].map((v) => (
            <label key={v} className="flex items-center gap-2">
              <input type="radio" name={id} value={v.toLowerCase()} checked={value === v.toLowerCase()} onChange={() => onChange(v.toLowerCase())} />
              {v}
            </label>
          ))}
        </div>
        {hint && <p className="text-label text-muted-fg">{hint}</p>}
      </div>
    );
  }
  if (q.kind === "choice" && q.options && q.options.length > 0) {
    return (
      <div className="space-y-1">
        <Label htmlFor={id}>{q.prompt}</Label>
        <select id={id} className={FIELD} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Not answered yet</option>
          {q.options.map((o) => (
            <option key={o} value={o}>
              {answerLabel(o)}
            </option>
          ))}
        </select>
        {hint && <p className="text-label text-muted-fg">{hint}</p>}
      </div>
    );
  }
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{q.prompt}</Label>
      <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} />
      {hint && <p className="text-label text-muted-fg">{hint}</p>}
    </div>
  );
}

type NoticeValues = Pick<PartyFields, "noticeAddress" | "noticeEmail" | "noticeContact">;

/** Address, email and contact person for notices, with the help line under them. Same on every party. */
function NoticeFields({ id, party, onChange }: { id: string; party: NoticeValues; onChange: (patch: Partial<NoticeValues>) => void }) {
  return (
    <div className="space-y-3 border-t border-line pt-3" data-testid={`${id}-notice`}>
      <div className="space-y-1">
        <Label htmlFor={`${id}_notice_address`}>Address for notices</Label>
        <Input id={`${id}_notice_address`} className="h-12" value={party.noticeAddress} onChange={(e) => onChange({ noticeAddress: e.target.value })} required />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${id}_notice_email`}>Email for notices</Label>
        <Input
          id={`${id}_notice_email`}
          className="h-12"
          type="email"
          value={party.noticeEmail}
          onChange={(e) => onChange({ noticeEmail: e.target.value })}
          aria-invalid={party.noticeEmail.trim() !== "" && !isValidEmail(party.noticeEmail)}
          required
        />
        {party.noticeEmail.trim() !== "" && !isValidEmail(party.noticeEmail) && (
          <p role="alert" className="text-label text-ink">Enter a valid email address.</p>
        )}
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${id}_notice_contact`}>Contact person for notices (optional)</Label>
        <Input id={`${id}_notice_contact`} className="h-12" value={party.noticeContact} onChange={(e) => onChange({ noticeContact: e.target.value })} />
      </div>
      <p className="text-meta text-muted-fg" data-testid={`${id}-notice-help`}>{NOTICE_HELP}</p>
    </div>
  );
}

/**
 * Founders', SHA and Pre-SHA: the parties are a list (backend #74), not a pair. The company, 1 to 4
 * founders and, for a SHA or Pre-SHA, 1 to 3 investors. Each one has the same three notice fields.
 */
function PartiesListForm({ code, list, onChange }: { code?: string; list: PartiesForm; onChange: (l: PartiesForm) => void }) {
  const lim = partiesLimits(code);
  if (!lim) return null;
  const set = (key: "founders" | "investors", i: number, patch: Partial<ListParty>) =>
    onChange({ ...list, [key]: list[key].map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const add = (key: "founders" | "investors") => onChange({ ...list, [key]: [...list[key], emptyListParty()] });
  const remove = (key: "founders" | "investors", i: number) => onChange({ ...list, [key]: list[key].filter((_, j) => j !== i) });

  const group = (key: "founders" | "investors", title: string, one: string, range: { min: number; max: number }, withDescription: boolean) => (
    <div className={cn(PANEL, "space-y-5")} data-testid={`parties-${key}`}>
      <div>
        <p className="font-display text-h4 text-ink">{title}</p>
        <p className="mt-1 text-meta text-muted-fg">
          {range.min === range.max ? `${range.min}` : `${range.min} to ${range.max}`}. List each person or company once.
        </p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        {list[key].map((p, i) => (
          <fieldset key={i} className="space-y-3 rounded-control bg-surface p-4" data-party={`${key}-${i}`}>
            <legend className="px-1 text-meta font-medium text-ink">{`${one} ${i + 1}`}</legend>
            <ListedPartyFields id={`${key}_${i}`} party={p} withDescription={withDescription} onChange={(patch) => set(key, i, patch)} />
            {list[key].length > range.min && (
              <Button type="button" variant="ghost" onClick={() => remove(key, i)}>
                {`Remove ${one.toLowerCase()} ${i + 1}`}
              </Button>
            )}
          </fieldset>
        ))}
      </div>
      {list[key].length < range.max && (
        <Button type="button" variant="secondary" onClick={() => add(key)}>
          {`Add a ${one.toLowerCase()}`}
        </Button>
      )}
    </div>
  );

  return (
    <div className="space-y-6" data-testid="parties-list">
      <div className={PANEL}>
        <fieldset className="space-y-3" data-party="company">
          <legend className="font-display text-h4 text-ink">{lim.company === "required" ? "The company" : "The company (optional)"}</legend>
          <ListedPartyFields id="company" party={list.company} withDescription onChange={(patch) => onChange({ ...list, company: { ...list.company, ...patch } })} />
        </fieldset>
      </div>
      {group("founders", "The founders", "Founder", lim.founders, false)}
      {lim.investors && group("investors", "The investors", "Investor", lim.investors, true)}
    </div>
  );
}

function ListedPartyFields({
  id,
  party,
  withDescription,
  onChange,
}: {
  id: string;
  party: ListParty;
  withDescription: boolean;
  onChange: (patch: Partial<ListParty>) => void;
}) {
  return (
    <>
      <div className="space-y-1">
        <Label htmlFor={`${id}_name`}>Full legal name</Label>
        <Input id={`${id}_name`} className="h-12" value={party.name} onChange={(e) => onChange({ name: e.target.value })} maxLength={200} />
      </div>
      {withDescription && (
        <div className="space-y-1">
          <Label htmlFor={`${id}_description`}>Description (optional)</Label>
          <Input id={`${id}_description`} className="h-12" value={party.description} onChange={(e) => onChange({ description: e.target.value })} />
        </div>
      )}
      <NoticeFields id={id} party={party} onChange={onChange} />
    </>
  );
}
