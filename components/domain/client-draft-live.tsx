"use client";

import { useState } from "react";
import { DraftingOutput } from "@/components/domain/drafting-output";
import { DocumentTitle } from "@/components/shared/document-title";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requestDraft } from "@/lib/api/drafting";
import type { DraftOutcome, DraftRequest } from "@/lib/drafting";

/**
 * The client's draft page when the real Drafting Agent is on (both NEXT_PUBLIC_VIDHATA_DATA=backend
 * and NEXT_PUBLIC_VIDHATA_DRAFT=1). The client gives the deal facts and asks for a preview; the
 * server drafts it and saves nothing. Everything shown comes from the server's reply.
 */
export function ClientDraftLive({ docId }: { docId: string }) {
  const [form, setForm] = useState({
    disclosing_party: "",
    receiving_party: "",
    effective_date: "",
    term_months: "12",
    seat: "",
    mutual: true,
  });
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<DraftOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);

  const term = Number(form.term_months);
  const ready =
    form.disclosing_party.trim() !== "" &&
    form.receiving_party.trim() !== "" &&
    /^\d{4}-\d{2}-\d{2}$/.test(form.effective_date) &&
    Number.isInteger(term) &&
    term >= 1 &&
    term <= 120 &&
    form.seat.trim() !== "";

  async function preview(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    const request: DraftRequest = {
      disclosing_party: form.disclosing_party.trim(),
      receiving_party: form.receiving_party.trim(),
      effective_date: form.effective_date,
      term_months: term,
      seat: form.seat.trim(),
      mutual: form.mutual,
      preview: true,
    };
    try {
      setOutcome(await requestDraft(docId, request));
    } catch (err) {
      setOutcome(null);
      setError(err instanceof Error ? err.message : "We couldn't prepare the draft. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: k === "mutual" ? e.target.checked : e.target.value }));

  return (
    <section aria-label="Draft" data-draft-state="live" className="w-full space-y-6">
      <DocumentTitle title="Draft" />
      <div role="heading" aria-level={1} className="sr-only">
        Draft
      </div>
      <form onSubmit={preview} className="max-w-prose space-y-4 rounded-card bg-parchment p-6">
        <p className="text-body text-ink">
          Tell us the deal facts and we will prepare a preview of the draft. Nothing is saved, and an advocate settles the
          final text.
        </p>
        <div className="space-y-1">
          <Label htmlFor="disclosing_party">Disclosing party</Label>
          <Input id="disclosing_party" value={form.disclosing_party} onChange={set("disclosing_party")} required />
        </div>
        <div className="space-y-1">
          <Label htmlFor="receiving_party">Receiving party</Label>
          <Input id="receiving_party" value={form.receiving_party} onChange={set("receiving_party")} required />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="effective_date">Effective date</Label>
            <Input id="effective_date" type="date" value={form.effective_date} onChange={set("effective_date")} required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="term_months">Term (months)</Label>
            <Input id="term_months" type="number" min={1} max={120} value={form.term_months} onChange={set("term_months")} required />
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="seat">City where it will be signed</Label>
          <Input id="seat" value={form.seat} onChange={set("seat")} placeholder="For example, Mumbai" required />
        </div>
        <label className="flex items-center gap-2 text-body text-ink">
          <input type="checkbox" checked={form.mutual} onChange={set("mutual")} />
          Both parties share confidential information (mutual)
        </label>
        <Button type="submit" variant="primary" disabled={!ready || busy}>
          {busy ? "Preparing the draft…" : "Preview the draft"}
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-body text-ink">
          {error}
        </p>
      )}
      {outcome && <DraftingOutput outcome={outcome} />}
    </section>
  );
}
