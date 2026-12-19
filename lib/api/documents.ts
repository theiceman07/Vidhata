import type {
  Clause,
  ContractDocument,
  DocumentVersion,
  ExecutionStep,
  Finding,
  NewFinding,
  PlanId,
  VersionCreatedBy,
} from "@/lib/types";
import { PIPELINE_DURATION_MS, clauseNumberFromReference } from "@/lib/types";
import { mockDocuments } from "@/lib/mock/documents.mock";
import { MOCK_CLIENT_ORG } from "@/lib/mock/client.mock";
import { partitionForRelease, releaseMarked } from "@/lib/settlementNotes";
import { declaredConflictWith } from "@/lib/conflicts";
import { esignatureStep } from "@/lib/config/esign";
import { FREEMIUM_MONTHLY_LIMIT, PLAN_BY_ID, PLAN_QUEUE_PRIORITY, planCovers } from "@/lib/config/plans";
import { SHOW_ADVOCATE_ADDED_AFTER_SIGN_OFF } from "@/lib/config/visibility";
import { nextNumber } from "@/lib/numbering";
import { revisionBlockedReason, revisionCycle } from "@/lib/revisions";
import { declaredConflictNames } from "./advocate";
import { MockApiError, randomDelay, shouldSimulateFailure } from "./delay";
import { register, restored } from "./state";
import { backendDataEnabled } from "./source";
import { ApiError } from "./backend";
import { getBackendDocument, listBackendDocuments } from "./backend-documents";
import {
  addBackendFinding,
  adjudicateBackendFinding,
  listBackendClientFindings,
  listBackendFindings,
  signOffBackendDocument,
} from "./backend-findings";
import { claimBackendDocument, listBackendQueue } from "./backend-queue";
import { refuseInBackendMode } from "./unavailable";

/**
 * Whether a document has been released to the advocate side: screened and
 * paid for. Everything an advocate can read (the queue, a link to a review,
 * a claim) goes through this, so an unpaid or unscreened document is not
 * there for them, and is no part of any count built from the queue.
 */
export function isReleased(doc: Pick<ContractDocument, "status">): boolean {
  return (
    doc.status !== "draft" &&
    doc.status !== "analysing" &&
    doc.status !== "awaiting_payment" &&
    // A Freemium document goes to the client as an AI draft and never to an advocate.
    doc.status !== "ai_draft"
  );
}

// The queue offers the dearest plans first (lib/config/plans.ts).
export function getQueuePriority(doc: Pick<ContractDocument, "plan">): number {
  return PLAN_QUEUE_PRIORITY[doc.plan];
}

// The checklist of a generated document carries no figure and no rule. Stamp
// duty varies by state and instrument, and registration turns on rules that
// have not been built from an audited schedule, so neither is stated here: the
// advocate confirms both. The e-signature step is the same for a generated
// document and a fixture, and it is built in one place (lib/config/esign.ts).
// A figure appears only on a fixture an advocate has confirmed.
function buildExecutionSteps(doc: ContractDocument): ExecutionStep[] {
  return [
    {
      kind: "stamping",
      applicable: true,
      headline: "Stamp duty: to be confirmed by a legal expert",
      detail:
        "Stamp duty depends on the state of execution and the instrument. A legal expert should confirm the amount before you sign.",
      reason: `Stamp duty depends on the state of execution (${doc.stateOfExecution}) and the instrument.`,
      instructions: [
        "A legal expert should confirm the amount before you sign.",
        "Pay it as your advocate confirms, and attach the certificate here as proof.",
        "Have both signatories sign the settled document.",
      ],
      complete: false,
      completedAt: null,
      completedBy: null,
      evidence: null,
    },
    {
      kind: "registration",
      applicable: true,
      headline: "Registration: to be confirmed by a legal expert",
      detail: "A legal expert should confirm whether registration applies.",
      reason: "Whether registration applies is to be confirmed by a legal expert.",
      instructions: [
        "A legal expert should confirm whether registration applies.",
        "If it does, complete it as your advocate directs and attach the receipt here.",
        "Mark this step complete when your advocate has confirmed it and, if it applies, it is done.",
      ],
      complete: false,
      completedAt: null,
      completedBy: null,
      evidence: null,
    },
    esignatureStep(doc.type),
  ];
}

// In-memory mutable store so adjudication/claim/sign-off actions persist
// for the duration of the tab. Resets on reload — there is no backend yet.
let store: ContractDocument[] = restored("documents");
register("documents", () => store, (value) => void (store = value));

// Snapshots of drafts as they were handed on. They are written at hand-off
// points only (see DocumentVersion), never on every edit, and kept apart from
// the documents so list and queue reads stay light. Documents seeded before
// snapshots existed have none.
const versionStore: DocumentVersion[] = restored("versions");
register("versions", () => versionStore, (value) => void versionStore.splice(0, versionStore.length, ...value));

// Every number a document has ever given a finding, in any draft. A finding
// that has gone from the head still holds its number in a snapshot, so the next
// one is worked out from both and a number is never given twice.
function numbersUsed(doc: ContractDocument): string[] {
  const inSnapshots = versionStore
    .filter((v) => v.documentId === doc.id)
    .flatMap((v) => v.findings.map((f) => f.number));
  return [...doc.findings.map((f) => f.number), ...inSnapshots];
}

// The same for the numbers a client has been shown.
function clientNumbersUsed(doc: ContractDocument): string[] {
  const inSnapshots = versionStore
    .filter((v) => v.documentId === doc.id)
    .flatMap((v) => v.findings.map((f) => f.clientNumber));
  return [...doc.findings.map((f) => f.clientNumber), ...inSnapshots].filter(
    (n): n is string => n !== null,
  );
}

// A client is shown a finding by its client number, given the first time they
// may know of it and never changed. Giving it only ever takes the next number,
// so what a client has been shown is one run with no gap in it.
function showToClient(doc: ContractDocument, finding: Finding): void {
  if (finding.clientNumber === null) {
    finding.clientNumber = nextNumber(clientNumbersUsed(doc));
  }
}

function recordVersion(doc: ContractDocument, createdBy: VersionCreatedBy): void {
  if (versionStore.some((v) => v.documentId === doc.id && v.number === doc.version)) {
    return;
  }
  const now = new Date().toISOString();
  versionStore.push({
    documentId: doc.id,
    number: doc.version,
    createdAt: now,
    createdBy,
    pipelineRunAt: now,
    clauses: structuredClone(doc.clauses),
    findings: structuredClone(doc.findings),
  });
}

// QA 4.5: analysis used to complete via a setTimeout owned by the document
// detail page component, cleared on unmount — a document left "analysing"
// stayed that way forever if the user navigated away before the timer
// fired. Reconciling against a stored analysisCompletesAt on every read
// makes the state durable regardless of what's mounted, the same shape a
// real background job would have.
function reconcileAnalysis(doc: ContractDocument): void {
  if (doc.status !== "analysing" || !doc.analysisCompletesAt) return;
  if (Date.now() < new Date(doc.analysisCompletesAt).getTime()) return;

  // Screening is done. On a paid plan the client now pays the plan's fee, and only a paid
  // document is released to the advocate queue. A Freemium document has no advocate: it goes
  // straight back to the client as an AI draft, with the first pass's findings.
  doc.status = PLAN_BY_ID[doc.plan].advocateReview ? "awaiting_payment" : "ai_draft";
  doc.analysisCompletesAt = null;
  // Demo-only: the pipeline has no real drafting/screening logic to run,
  // so a freshly analysed document is seeded with the same representative
  // finding set used in the pending_review fixture (high non-compete,
  // medium MSMED, low foreign-seat) rather than staying empty.
  doc.findings = structuredClone(
    mockDocuments.find((d) => d.id === "doc-msa-pending")?.findings ?? [],
  ).map((f, i) => ({ ...f, findingId: `${doc.id}-finding-${i}` }));

  // A finding is a note in the margin of a clause, so the join has to hold
  // in both directions. buildClauses drafts the three clauses these
  // findings quote; attach each finding to its clause, and drop any
  // finding whose clause is not in this document rather than leaving it
  // pointing at nothing.
  const byNumber = new Map(doc.clauses.map((c) => [c.number, c]));
  doc.clauses.forEach((c) => {
    c.findingIds = [];
  });
  doc.findings = doc.findings.filter((f) => {
    const clause = byNumber.get(clauseNumberFromReference(f.clauseReference));
    if (!clause) return false;
    clause.findingIds.push(f.findingId);
    return true;
  });
  // The first pass raised these, in this order, and the client may know of all
  // of them. They are numbered after the filter, so a finding dropped above
  // leaves no gap, and the two numbers are given here and kept.
  doc.findings = doc.findings.map((f) => ({ ...f, number: "", clientNumber: null }));
  doc.findings.forEach((f) => {
    f.number = nextNumber(doc.findings.map((g) => g.number));
    showToClient(doc, f);
  });

  // The first pass is handed to the advocate queue: that is a hand-off.
  recordVersion(doc, "first_pass");
}

function reconcileAll(): void {
  store.forEach(reconcileAnalysis);
}

/**
 * @param orgId When provided, scopes the result to that org only (QA 3.5 —
 *   every client used to see every tenant's documents on one dashboard), and
 *   returns every document the client has, whatever its state.
 *   Omitted for the advocate queue, which is intentionally cross-org: an
 *   advocate must see documents from every client company, and only the ones
 *   released to the queue. A document still awaiting payment is not in any
 *   advocate-facing read, so it is in no count or metric built from one.
 */
export async function listDocuments(
  orgId?: string,
): Promise<ContractDocument[]> {
  // Real backend: a client's list is scoped by the server from the token; the advocate list is the queue.
  if (backendDataEnabled()) return orgId ? listBackendDocuments() : listBackendQueue();
  await randomDelay();
  if (shouldSimulateFailure()) {
    throw new MockApiError("Could not load your documents.");
  }
  reconcileAll();
  const scoped = orgId
    ? store.filter((d) => d.orgId === orgId)
    : store.filter(isReleased);
  return structuredClone(scoped);
}

/**
 * Real backend, client side: once the advocate has signed off, the client reads the findings they may
 * see. Before that the backend refuses the route (409), so it is not asked. A caller that is not a
 * client (403) gets the document without findings. Any other failure is an error, never an empty list.
 */
async function withClientFindings(doc: ContractDocument | null): Promise<ContractDocument | null> {
  // Settled: what the advocate confirmed or added. A Freemium AI draft: the first pass's findings,
  // marked unreviewed by the backend, readable with no sign-off.
  if (!doc || (doc.status !== "settled" && doc.status !== "ai_draft")) return doc;
  try {
    return { ...doc, findings: await listBackendClientFindings(doc.id) };
  } catch (err) {
    if (err instanceof ApiError && err.code === "forbidden") return doc;
    throw err;
  }
}

/** Real backend, advocate side: the document with its merged findings, as the signed-in advocate holds it. */
async function reviewDocument(id: string): Promise<ContractDocument | null> {
  const doc = await getBackendDocument(id);
  if (!doc) return null;
  const findings = await listBackendFindings(id);
  return { ...doc, findings };
}

export async function getDocument(
  id: string,
): Promise<ContractDocument | null> {
  if (backendDataEnabled()) return withClientFindings(await getBackendDocument(id));
  await randomDelay();
  if (shouldSimulateFailure()) {
    throw new MockApiError("Could not load this document.");
  }
  const doc = store.find((d) => d.id === id);
  if (!doc) return null;
  reconcileAnalysis(doc);
  return structuredClone(doc);
}

/**
 * A document as an advocate may read it. One that is missing and one that has
 * not been released to the queue both come back as null, so an advocate who
 * follows a link to an unpaid document cannot tell it exists.
 */
export async function getDocumentForReview(
  id: string,
): Promise<ContractDocument | null> {
  if (backendDataEnabled()) return reviewDocument(id);
  await randomDelay();
  if (shouldSimulateFailure()) {
    throw new MockApiError("Could not load this document.");
  }
  const doc = store.find((d) => d.id === id);
  if (!doc) return null;
  reconcileAnalysis(doc);
  return isReleased(doc) ? structuredClone(doc) : null;
}

/**
 * What an advocate can do with a document id they followed from the queue.
 *
 * - open: they may read it.
 * - claim_first: it is in the queue and unclaimed. The backend lets an advocate read a document
 *   only once it is assigned to them (backend/app/documents/service.py, _can_view), so GET
 *   /documents/{id} answers 404 for it. The queue row (type, plan, client) is all that can be shown
 *   until they claim it.
 * - unavailable: it is not theirs and not in their queue: held by another advocate, no longer
 *   queued, hidden by a declared conflict, or not there. The backend answers all of these with the
 *   same 404, so the screen must not say "not found".
 */
export type ReviewAccess =
  | { kind: "open"; doc: ContractDocument }
  | { kind: "claim_first"; doc: ContractDocument }
  | { kind: "unavailable" };

export async function getReviewAccess(id: string): Promise<ReviewAccess> {
  const doc = await getDocumentForReview(id);
  if (doc) return { kind: "open", doc };
  if (!backendDataEnabled()) return { kind: "unavailable" };
  const queued = (await listBackendQueue()).find((q) => q.id === id);
  return queued ? { kind: "claim_first", doc: queued } : { kind: "unavailable" };
}

/**
 * The drafts of one document as they were handed on, oldest first. This is a
 * detail-page read: the head is the working copy and may be ahead of the
 * last snapshot.
 */
export async function getDocumentVersions(
  id: string,
): Promise<DocumentVersion[]> {
  refuseInBackendMode();
  await randomDelay();
  if (shouldSimulateFailure()) {
    throw new MockApiError("Could not load the version history.");
  }
  return structuredClone(
    versionStore
      .filter((v) => v.documentId === id)
      .sort((a, b) => a.number - b.number),
  );
}

export interface IntakeInput {
  title: string;
  type: ContractDocument["type"];
  /** The backend contract code, for a type the screens do not model. */
  typeCode?: string;
  clientName: string;
  counterpartyName: string;
  stateOfExecution: string;
  /** Absent when the client left the box blank. */
  transactionValue?: number;
  counterpartyIsMsme: boolean;
  durationMonths: number;
  governingLaw: string;
  keyTerms: string;
  /** The plan the client chose. It must cover the type. */
  plan: PlanId;
}

/** The Freemium documents an organisation has started this calendar month. */
export function freemiumUsedThisMonth(orgId: string, now = new Date()): number {
  return store.filter((d) => {
    if (d.orgId !== orgId || d.plan !== "freemium") return false;
    const at = new Date(d.createdAt);
    return at.getFullYear() === now.getFullYear() && at.getMonth() === now.getMonth();
  }).length;
}

// A drafted document needs a body, or the workspace has nothing to
// annotate. The pipeline's clause drafting layer (layer 1) would assemble
// these from the curated corpus; here they are a standard skeleton with
// the intake facts interpolated. Contract language only, never statute.
function buildClauses(input: IntakeInput): Clause[] {
  const counterparty = input.counterpartyName || "the Counterparty";
  const term = input.durationMonths
    ? `continues for ${input.durationMonths} months`
    : "continues until terminated in accordance with this Agreement";

  return [
    {
      id: "cl-1",
      number: "1.1",
      heading: "Parties",
      body: `This Agreement is made between ${input.clientName} and ${counterparty}, and is executed in ${input.stateOfExecution}.`,
      findingIds: [],
      revisedAt: null,
    },
    {
      id: "cl-2",
      number: "2.1",
      heading: "Scope",
      body:
        input.keyTerms.trim() ||
        "The scope of this Agreement is as described in the Schedule, which forms part of this Agreement.",
      findingIds: [],
      revisedAt: null,
    },
    {
      id: "cl-3",
      number: "3.1",
      heading: "Consideration",
      body: input.transactionValue
        ? `The total consideration payable under this Agreement is Rs ${input.transactionValue.toLocaleString("en-IN")}, payable in accordance with Clause 4.1.`
        : "No monetary consideration is payable under this Agreement; the mutual covenants set out below constitute sufficient consideration.",
      findingIds: [],
      revisedAt: null,
    },
    {
      id: "cl-4",
      number: "4.1",
      heading: "Payment terms",
      body: "Payment shall be made within sixty (60) days of receipt of a valid invoice.",
      findingIds: [],
      revisedAt: null,
    },
    {
      id: "cl-5",
      number: "5.1",
      heading: "Confidentiality",
      body: "Each party shall keep confidential all information of the other party that is designated as confidential or that ought reasonably to be regarded as confidential, and shall not use it other than for the performance of this Agreement.",
      findingIds: [],
      revisedAt: null,
    },
    {
      id: "cl-6",
      number: "6.1",
      heading: "Term",
      body: `This Agreement commences on the date of last signature and ${term}.`,
      findingIds: [],
      revisedAt: null,
    },
    {
      id: "cl-7",
      number: "6.2",
      heading: "Termination",
      body: "Either party may terminate this Agreement on thirty (30) days written notice, or immediately on written notice if the other party commits a material breach that it fails to remedy within thirty (30) days of being required to do so.",
      findingIds: [],
      revisedAt: null,
    },
    {
      id: "cl-8",
      number: "7.2",
      heading: "Non-compete",
      body: "The Service Provider shall not, for a period of three (3) years following termination, engage in any business activity within India that competes with the Client.",
      findingIds: [],
      revisedAt: null,
    },
    {
      id: "cl-9",
      number: "11.1",
      heading: "Governing law",
      body: `This Agreement is governed by the ${input.governingLaw}.`,
      findingIds: [],
      revisedAt: null,
    },
    {
      id: "cl-10",
      number: "11.4",
      heading: "Dispute resolution",
      body: "Any dispute arising under this Agreement shall be resolved by arbitration seated in Singapore.",
      findingIds: [],
      revisedAt: null,
    },
  ];
}

export async function createDraftDocument(
  input: IntakeInput,
  orgId: string = MOCK_CLIENT_ORG.id,
): Promise<ContractDocument> {
  refuseInBackendMode();
  await randomDelay();
  if (!planCovers(input.plan, input.type, input.typeCode)) {
    throw new MockApiError("That plan doesn't cover this agreement type. Choose another plan.");
  }
  if (input.plan === "freemium" && freemiumUsedThisMonth(orgId) >= FREEMIUM_MONTHLY_LIMIT) {
    throw new MockApiError("Freemium covers one contract a month, and this month's is used. Choose Standard for this one.");
  }
  if (shouldSimulateFailure()) {
    throw new MockApiError("Could not create the draft.");
  }
  // Two documents made in the same millisecond must not share an id: the
  // second would be unreachable behind the first, and a read of either would
  // answer with the wrong one.
  let id = `doc-${Date.now()}`;
  for (let n = 2; store.some((d) => d.id === id); n += 1) id = `doc-${Date.now()}-${n}`;
  const doc: ContractDocument = {
    id,
    title: input.title,
    type: input.type,
    typeCode: input.typeCode,
    status: "draft",
    plan: input.plan,
    // The organisation is the caller's, never read from the "your company
    // name" text entered in the wizard (that field is display text on the
    // contract, not a tenant selector). The preview's one client identity is
    // the default.
    orgId,
    clientName: input.clientName,
    counterpartyName: input.counterpartyName,
    stateOfExecution: input.stateOfExecution,
    transactionValue: input.transactionValue ?? 0,
    counterpartyIsMsme: input.counterpartyIsMsme,
    durationMonths: input.durationMonths,
    governingLaw: input.governingLaw,
    keyTerms: input.keyTerms.trim() ? input.keyTerms.trim() : null,
    createdAt: new Date().toISOString(),
    version: 1,
    revisionCount: 0,
    claimedAt: null,
    settledAt: null,
    analysisCompletesAt: null,
    advocate: null,
    clauses: buildClauses(input),
    findings: [],
    executionSteps: [],
  };
  store = [doc, ...store];
  return structuredClone(doc);
}

export async function startAnalysis(id: string): Promise<ContractDocument> {
  refuseInBackendMode();
  await randomDelay(200, 400);
  const doc = store.find((d) => d.id === id);
  if (!doc) throw new MockApiError("Document not found.");
  // Only a draft starts. One already being analysed comes back as it is, so a
  // repeat press does not move the time; anything past that is refused, not
  // returned as if it had been started.
  if (doc.status === "analysing") return structuredClone(doc);
  if (doc.status !== "draft") {
    throw new MockApiError("This document has already been screened, so analysis cannot be started again.");
  }
  doc.status = "analysing";
  doc.analysisCompletesAt = new Date(Date.now() + PIPELINE_DURATION_MS).toISOString();
  return structuredClone(doc);
}

/**
 * The client pays the fixed fee, and the document is released to the advocate
 * queue. The fee is the price of the plan the client chose, per contract, and
 * it covers every revision round. Freemium has no fee and is never paid for.
 *
 * Paying twice is not possible: a document that has been paid for comes back
 * as it is, so a double click makes one payment. A failure leaves the
 * document awaiting payment, nothing recorded, and the client can try again.
 */
export async function payFee(id: string): Promise<ContractDocument> {
  refuseInBackendMode();
  await randomDelay(400, 800);
  const doc = store.find((d) => d.id === id);
  if (!doc) throw new MockApiError("Document not found.");
  if (doc.payment) return structuredClone(doc);
  if (doc.status !== "awaiting_payment" || !PLAN_BY_ID[doc.plan].advocateReview) {
    throw new MockApiError("This document is not awaiting payment.");
  }
  if (shouldSimulateFailure()) {
    throw new MockApiError("The payment did not go through. Nothing was charged. Try again.");
  }
  doc.payment = {
    amount: PLAN_BY_ID[doc.plan].amount,
    paidAt: new Date().toISOString(),
  };
  doc.status = "pending_review";
  return structuredClone(doc);
}

/**
 * What an advocate affirms when they claim: no conflict of interest with
 * either party. A claim is refused without it, whatever the screen did.
 */
export interface ConflictDeclaration {
  noConflictWithEitherParty: true;
}

export async function claimDocument(
  id: string,
  advocate: { id: string; name: string; bar: string },
  declaration: ConflictDeclaration,
): Promise<ContractDocument> {
  if (backendDataEnabled()) {
    if (!declaration?.noConflictWithEitherParty) {
      throw new MockApiError("Declare that you have no conflict of interest with either party before you claim.");
    }
    await claimBackendDocument(id);
    // The claim answers with the bare row; the review screen needs the findings too.
    const claimed = await reviewDocument(id);
    if (!claimed) throw new MockApiError("Document not found.");
    return claimed;
  }
  await randomDelay();
  if (shouldSimulateFailure()) {
    throw new MockApiError("Could not claim this document.");
  }
  const doc = store.find((d) => d.id === id);
  if (!doc) throw new MockApiError("Document not found.");
  // Claiming is exclusive. A second advocate cannot take a document out
  // of the hands of the one already reviewing it.
  if (doc.advocate && doc.advocate.id !== advocate.id) {
    throw new MockApiError(
      `${doc.advocate.name} has already claimed this document.`,
    );
  }
  // Already theirs: nothing to claim, and nothing to reset.
  if (doc.advocate?.id === advocate.id) return structuredClone(doc);

  // Only a released document can be claimed. An unpaid one is refused as if
  // it were not there, so a claim cannot show that it exists.
  if (!isReleased(doc)) throw new MockApiError("Document not found.");

  if (!declaration?.noConflictWithEitherParty) {
    throw new MockApiError(
      "Declare that you have no conflict of interest with either party before you claim.",
    );
  }
  // A name the advocate has declared a conflict with is one they cannot
  // then declare clear of. The declaration is theirs to correct on their
  // profile, not to override here.
  const conflict = declaredConflictWith(
    [doc.clientName, doc.counterpartyName],
    declaredConflictNames(),
  );
  if (conflict) {
    throw new MockApiError(
      `Your profile lists ${conflict.declared} as a declared conflict, which matches ${conflict.party}. You cannot claim this document.`,
    );
  }
  const now = new Date().toISOString();
  doc.status = "under_review";
  doc.advocate = advocate;
  doc.claimedAt = now;
  doc.conflictDeclaredAt = now;
  return structuredClone(doc);
}

/**
 * The one gate every advocate write goes through.
 *
 * An unreleased document is refused exactly as a missing one is, so a write
 * cannot show that it exists. Then the caller must be the advocate who holds
 * the claim: the screen shows decision controls only to the holder, and that
 * is not a guard, so it is held here as well.
 */
export function heldDocument(docId: string, advocateId: string): ContractDocument {
  const doc = store.find((d) => d.id === docId);
  if (!doc || !isReleased(doc)) throw new MockApiError("Document not found.");
  if (!doc.advocate) {
    throw new MockApiError("Claim this document before you decide anything on it.");
  }
  if (doc.advocate.id !== advocateId) {
    throw new MockApiError(`${doc.advocate.name} holds this document.`);
  }
  return doc;
}

function findFinding(docId: string, findingId: string, advocateId: string) {
  const doc = heldDocument(docId, advocateId);
  const finding = doc.findings.find((f) => f.findingId === findingId);
  if (!finding) throw new MockApiError("Finding not found.");
  return { doc, finding };
}

/**
 * Ask the client for something before a finding can be settled. The
 * document goes back to the client at once: whatever else the advocate
 * is still working through, the client can start on this now.
 */
export async function requestChange(
  docId: string,
  findingId: string,
  request: string,
  advocate: { id: string; name: string },
): Promise<ContractDocument> {
  refuseInBackendMode();
  await randomDelay(300, 600);
  if (shouldSimulateFailure()) {
    throw new MockApiError("Could not send this request.");
  }
  const { doc, finding } = findFinding(docId, findingId, advocate.id);
  // The limit holds whatever the screen offered (FR-20). It stops a round
  // being started past it; it never stops sign-off.
  const blocked = revisionBlockedReason(revisionCycle(doc));
  if (blocked) throw new MockApiError(blocked);

  const now = new Date().toISOString();
  finding.changeRequest = {
    request,
    requestedAt: now,
    requestedBy: advocate.name,
    response: null,
    respondedAt: null,
  };
  // A request addressed to the client is how a finding an advocate added
  // reaches them, so this is the first they may know of it, and it is numbered
  // now, before any snapshot is written. A second request changes nothing.
  showToClient(doc, finding);
  // Sending it back is what the cycle count counts, so a second request in
  // the same round does not add another.
  const startsRound = doc.status !== "revision";
  if (startsRound) doc.revisionCount += 1;
  doc.status = "revision";
  // The round that uses the last of them logs the case, once.
  if (revisionCycle(doc).reached && !doc.corpusReviewLoggedAt) {
    doc.corpusReviewLoggedAt = now;
  }
  // Sending a draft back is a hand-off, so it is a snapshot: the draft as the
  // advocate handed it on, with every decision made so far and the request.
  // Without it a finding decided before the send-back is in no snapshot, and
  // the next review could not tell it from one decided since. A second
  // request in the same round is not another hand-off.
  if (startsRound) {
    doc.version += 1;
    recordVersion(doc, "advocate_revision");
  }
  return structuredClone(doc);
}

/**
 * The client's answers go back to the advocate as one submission, which
 * is what makes the next draft a draft rather than a stream of edits.
 */
export async function respondToChanges(
  docId: string,
  responses: Record<string, string>,
): Promise<ContractDocument> {
  refuseInBackendMode();
  await randomDelay(300, 600);
  if (shouldSimulateFailure()) {
    throw new MockApiError("Could not send your responses.");
  }
  const doc = store.find((d) => d.id === docId);
  if (!doc) throw new MockApiError("Document not found.");
  // An answer is taken only while the document is waiting on one: sent back to
  // the client (`revision`), with a request still unanswered, and at least one
  // real answer to it. Anything else would move a document the client has no
  // business moving, a signed-off one included.
  const unanswered = doc.findings.filter(
    (f) => f.disposition === "pending" && f.changeRequest && !f.changeRequest.response,
  );
  if (doc.status !== "revision" || unanswered.length === 0) {
    throw new MockApiError("Nothing on this document is waiting for your answer.");
  }
  if (!unanswered.some((f) => responses[f.findingId]?.trim())) {
    throw new MockApiError("Write an answer to at least one request.");
  }
  const now = new Date().toISOString();
  doc.findings.forEach((f) => {
    const answer = responses[f.findingId]?.trim();
    if (f.changeRequest && !f.changeRequest.response && answer) {
      f.changeRequest.response = answer;
      f.changeRequest.respondedAt = now;
    }
  });
  const stillWaiting = doc.findings.some(
    (f) => f.disposition === "pending" && f.changeRequest && !f.changeRequest.response,
  );
  if (!stillWaiting) {
    doc.status = doc.advocate ? "under_review" : "pending_review";
    doc.version += 1;
    // The client's answers complete a round and the next draft goes back to
    // the advocate: that is a hand-off.
    recordVersion(doc, "client_response");
  }
  return structuredClone(doc);
}

export async function updateFinding(
  docId: string,
  findingId: string,
  patch: Pick<Finding, "disposition" | "overrideNote">,
  advocateId: string,
): Promise<ContractDocument> {
  if (backendDataEnabled()) {
    if (patch.disposition === "pending") {
      throw new MockApiError("A settled finding cannot be reopened yet.");
    }
    const note = patch.overrideNote?.trim();
    if (patch.disposition === "overridden" && !note) throw new MockApiError("An override needs a reason.");
    await adjudicateBackendFinding(
      findingId,
      patch.disposition === "overridden" ? { action: "override", notes: note! } : { action: "confirm" },
    );
    const updated = await reviewDocument(docId);
    if (!updated) throw new MockApiError("Document not found.");
    return updated;
  }
  await randomDelay(300, 600);
  if (shouldSimulateFailure()) {
    throw new MockApiError("Could not save this finding.");
  }
  const { doc, finding } = findFinding(docId, findingId, advocateId);
  const note = patch.overrideNote?.trim() || null;
  finding.disposition = patch.disposition;
  finding.overrideNote = patch.disposition === "pending" ? null : note;
  finding.resolvedAt =
    patch.disposition === "pending" ? null : new Date().toISOString();
  return structuredClone(doc);
}

export async function addFinding(
  docId: string,
  finding: NewFinding,
  advocateId: string,
): Promise<ContractDocument> {
  if (backendDataEnabled()) {
    // The backend holds no layer or citation for an advocate's own finding, so none is sent.
    await addBackendFinding(docId, {
      severity: finding.severity,
      description: finding.description,
      clauseReference: finding.clauseReference,
    });
    const updated = await reviewDocument(docId);
    if (!updated) throw new MockApiError("Document not found.");
    return updated;
  }
  await randomDelay(300, 600);
  if (shouldSimulateFailure()) {
    throw new MockApiError("Could not add this finding.");
  }
  const doc = heldDocument(docId, advocateId);
  if (doc.findings.some((f) => f.findingId === finding.findingId)) {
    throw new MockApiError("This finding is already on the record.");
  }
  // R1 holds a finding to one citation, and not an empty one.
  if (!finding.citation.trim()) throw new MockApiError("A finding needs the source it rests on.");

  // What the caller says about the finding's standing is not taken: a finding
  // added in review enters the record open and marked as added by an advocate.
  const entered: Finding = {
    ...finding,
    // Numbered here, never by the caller: the next the document has ever used,
    // and none for the client until they may know of it.
    number: nextNumber(numbersUsed(doc)),
    clientNumber: null,
    source: "advocate",
    disposition: "pending",
    overrideNote: null,
    resolvedAt: null,
    changeRequest: null,
    citation: finding.citation.trim(),
  };
  doc.findings = [...doc.findings, entered];

  // Attach it to the clause it names, so an advocate-added finding is a
  // margin note like any other rather than floating free of the document.
  // If the reference names no clause in this contract the finding still
  // stands; the workspace lists it separately instead of losing it.
  const clause = doc.clauses.find(
    (c) => c.number === clauseNumberFromReference(entered.clauseReference),
  );
  if (clause && !clause.findingIds.includes(entered.findingId)) {
    clause.findingIds.push(entered.findingId);
  }

  return structuredClone(doc);
}

export async function signOffDocument(
  docId: string,
  advocateId: string,
): Promise<ContractDocument> {
  if (backendDataEnabled()) {
    await signOffBackendDocument(docId);
    const signedOff = await reviewDocument(docId);
    if (!signedOff) throw new MockApiError("Document not found.");
    return signedOff;
  }
  await randomDelay();
  if (shouldSimulateFailure()) {
    throw new MockApiError("Could not complete sign-off.");
  }
  const doc = heldDocument(docId, advocateId);
  // Signed off once. A second press changes nothing, and the date stays.
  if (doc.status === "settled" || doc.status === "executed") return structuredClone(doc);

  if (doc.findings.some((f) => f.disposition === "pending")) {
    throw new MockApiError("Every finding must be settled before sign-off.");
  }
  // A note to the client on a clause this draft does not have would speak of text
  // the client will not see. Sign-off stops and names it, before anything changes.
  const { orphaned } = partitionForRelease(doc, doc.settlementNotes ?? []);
  if (orphaned.length > 0) {
    throw new MockApiError(
      `A note to the client is on clause ${orphaned[0].clauseNumber}, which is not in this draft. Move or remove it before sign-off.`,
    );
  }
  // After sign-off the record is the client's to read, so what the advocate
  // added and the client has not yet been shown is shown now, in the order it
  // was raised, if the switch has it so. Nothing already numbered changes.
  if (SHOW_ADVOCATE_ADDED_AFTER_SIGN_OFF) {
    doc.findings.forEach((f) => showToClient(doc, f));
  }
  const signedOffAt = new Date().toISOString();
  doc.status = "settled";
  doc.settledAt = signedOffAt;
  // The one place a settlement note is released: every note marked to share, at the
  // moment of sign-off, in this same step. A draft is never released.
  if (doc.settlementNotes) doc.settlementNotes = releaseMarked(doc.settlementNotes, signedOffAt);
  if (doc.executionSteps.length === 0) {
    doc.executionSteps = buildExecutionSteps(doc);
  }
  return structuredClone(doc);
}

/**
 * The execution checklist is worked only on a document with a recorded sign-off:
 * settled or executed, with the advocate and the date on record. The client's own
 * functions check this too; it is held here so no caller can reach the write without it.
 */
const NOT_A_STEP = "That is not a step of this document's checklist.";

function requireSignOff(doc: ContractDocument): void {
  const signedOff = (doc.status === "settled" || doc.status === "executed") && doc.advocate && doc.settledAt;
  if (!signedOff) throw new MockApiError("The execution checklist is not available yet.");
}

/**
 * A tick on a legal execution step says who and when, and can be taken
 * back. Undoing it clears both rather than leaving a stale name behind.
 */
export async function toggleExecutionStep(
  docId: string,
  kind: ExecutionStep["kind"],
  complete: boolean,
  actorName: string,
): Promise<ContractDocument> {
  refuseInBackendMode();
  await randomDelay(300, 600);
  if (shouldSimulateFailure()) {
    throw new MockApiError("Could not update the checklist.");
  }
  const doc = store.find((d) => d.id === docId);
  if (!doc) throw new MockApiError("Document not found.");
  requireSignOff(doc);
  const applicable = doc.executionSteps.filter((s) => s.applicable);
  // With nothing applicable, "every step is done" is true of nothing, and a tick
  // would execute the document. Sign-off always builds steps, so this is refused.
  if (applicable.length === 0) throw new MockApiError("This document has no execution steps to work.");
  const step = doc.executionSteps.find((s) => s.kind === kind);
  if (!step) throw new MockApiError(NOT_A_STEP);
  step.complete = complete;
  step.completedAt = complete ? new Date().toISOString() : null;
  step.completedBy = complete ? actorName : null;
  if (doc.status === "settled" && applicable.every((s) => s.complete)) {
    doc.status = "executed";
    doc.executedAt = new Date().toISOString();
  } else if (doc.status === "executed" && !applicable.every((s) => s.complete)) {
    doc.status = "settled";
    doc.executedAt = null;
  }
  return structuredClone(doc);
}

/** The preview keeps the file name only. Nothing is uploaded anywhere. */
export async function attachEvidence(
  docId: string,
  kind: ExecutionStep["kind"],
  fileName: string | null,
): Promise<ContractDocument> {
  refuseInBackendMode();
  await randomDelay(300, 600);
  if (shouldSimulateFailure()) {
    throw new MockApiError("Could not attach this file.");
  }
  const doc = store.find((d) => d.id === docId);
  if (!doc) throw new MockApiError("Document not found.");
  requireSignOff(doc);
  const step = doc.executionSteps.find((s) => s.kind === kind);
  if (!step) throw new MockApiError(NOT_A_STEP);
  step.evidence = fileName
    ? { name: fileName, attachedAt: new Date().toISOString() }
    : null;
  return structuredClone(doc);
}
