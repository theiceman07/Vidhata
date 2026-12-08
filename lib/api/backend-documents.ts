import { z } from "zod";
import { ApiError, authed, type Fetcher } from "@/lib/api/backend";
import { confirmUpload, requestUploadUrl, uploadToS3 } from "@/lib/api/files";
import { checkFile } from "@/lib/storage/upload";
import type { ContractDocument, DocumentStatus, ModelledContractType, PlanId } from "@/lib/types";
import { plansFor } from "@/lib/config/plans";

/** POST /documents on the real backend (backend/app/documents/router.py). Not the mock in documents.ts. */
const createdSchema = z.object({ id: z.string().uuid(), doc_type: z.string(), state: z.string() });

export type CreatedDocument = z.infer<typeof createdSchema>;

/** What the intake form states that the backend can hold (backend CreateDocument). */
export interface CreateFacts {
  stateOfExecution?: string;
  transactionValue?: number;
  /** The plan the client chose (backend migration 26). */
  plan?: PlanId;
}

export function createBackendDocument(docType: string, fetchImpl?: Fetcher, facts: CreateFacts = {}): Promise<CreatedDocument> {
  const body: Record<string, unknown> = { doc_type: docType };
  if (facts.stateOfExecution?.trim()) body.state_of_execution = facts.stateOfExecution.trim();
  if (facts.transactionValue !== undefined && Number.isFinite(facts.transactionValue) && facts.transactionValue >= 0) {
    body.transaction_value = facts.transactionValue;
  }
  if (facts.plan) body.plan = facts.plan;
  return authed("/documents", { method: "POST", body }, createdSchema, fetchImpl);
}

/** The screens' contract type -> the backend's code. */
export const BACKEND_CODE_BY_TYPE: Record<ModelledContractType, string> = {
  nda: "nda", msa: "msa", vendor: "vendor_supplier", employment: "employment_contract",
};

/** The contract file: checked here, posted to S3 with the presigned form, then confirmed. */
export async function uploadBackendContract(documentId: string, file: File, fetchImpl?: Fetcher): Promise<{ versionNo: number }> {
  const problem = checkFile(file);
  if (problem) throw new ApiError("rejected", { detail: problem });
  const target = await requestUploadUrl(documentId, file, fetchImpl);
  await uploadToS3(target, file, fetchImpl);
  return confirmUpload(documentId, target.key, fetchImpl);
}

/**
 * The server answers 202 with { state, version_no }: the review runs in the background, and the
 * document's own state says when it is done (the document page polls while it is under review).
 * No findings count comes back here; findings are read from the document once the review finishes.
 */
const reviewSchema = z.object({ state: z.string(), version_no: z.number().int() });

/** Starts the review on the latest uploaded version. */
export async function requestBackendReview(documentId: string, fetchImpl?: Fetcher): Promise<{ state: string; versionNo: number }> {
  const r = await authed(`/documents/${encodeURIComponent(documentId)}/review`, { method: "POST" }, reviewSchema, fetchImpl);
  return { state: r.state, versionNo: r.version_no };
}

/**
 * Reads. The backend holds a thin row, the screens expect a large ContractDocument. Fields the
 * backend does not hold get a plain placeholder ("Not recorded", 0, empty list), never an invented
 * fact. A state or contract type the screens cannot show is refused as bad_reply, not guessed.
 */
const STATES = [
  "drafted", "under_ai_review", "pending_lawyer_review", "lawyer_commented",
  "revision_in_progress", "lawyer_approved", "delivered",
  // Freemium: the AI draft handed back with its first-pass findings, no advocate (findings/service.py).
  "ai_draft_delivered",
] as const;

// The backend has 19 contract types; the screens model four. Any other type is shown as type "other"
// under a plain label made from its code (founders_agreement -> "Founders agreement"), never hidden.
const TYPE_BY_CODE = { nda: "nda", msa: "msa", vendor_supplier: "vendor", employment_contract: "employment" } as const;
const TITLE: Record<ModelledContractType, string> = {
  nda: "Non-Disclosure Agreement",
  msa: "Master Services Agreement",
  vendor: "Vendor Agreement",
  employment: "Employment Agreement",
};
const NOT_RECORDED = "Not recorded";

// Any non-empty code is accepted; typeAndTitle() decides how it is shown.
const docType = z.string().min(1);

function isModelledCode(code: string): code is keyof typeof TYPE_BY_CODE {
  return Object.prototype.hasOwnProperty.call(TYPE_BY_CODE, code);
}

/** The plain label for a type the screens do not model: the code, spaced, first letter capital. */
export function plainTypeLabel(code: string): string {
  const spaced = code.replace(/[_-]+/g, " ").trim();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : "Other agreement";
}

function typeAndTitle(code: string): { type: ContractDocument["type"]; title: string } {
  if (isModelledCode(code)) {
    const type = TYPE_BY_CODE[code];
    return { type, title: TITLE[type] };
  }
  return { type: "other", title: plainTypeLabel(code) };
}
// The plan the client chose. A row from before backend migration 26 carries none; it is read as the
// cheapest plan with an advocate that covers its type (see planOf).
const plan = z.enum(["freemium", "standard", "business", "premium"]).nullish();
const money = z.coerce.number().nullable();

// Backend #28: who signed the document off, sent only with a real name and enrolment number. Null or
// absent (a backend without it, or a reply that carries no such key) leaves the advocate unnamed, and no
// sign-off is shown. A malformed one (a blank part) reads as none rather than failing the whole row, so one
// bad row can never stop the documents list or the queue from loading.
const signoff = z
  .object({
    advocate_name: z.string().trim().min(1),
    advocate_enrolment_number: z.string().trim().min(1),
    signed_off_at: z.string().min(1),
  })
  .nullish()
  .catch(null);

export const documentRowSchema = z.object({
  id: z.string().uuid(),
  org_id: z.string(),
  doc_type: docType,
  state: z.enum(STATES),
  state_of_execution: z.string().nullable(),
  transaction_value: money,
  plan,
  assigned_lawyer_id: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  signoff,
});
export type DocumentRow = z.infer<typeof documentRowSchema>;

export const queueRowSchema = z.object({
  id: z.string().uuid(),
  doc_type: docType,
  plan,
  queued_at: z.string(),
  org_id: z.string(),
  // Kept only while the conflict check needs a name to check against; for counsel to decide.
  org_name: z.string().nullable(),
});
export type QueueRow = z.infer<typeof queueRowSchema>;

function statusOf(state: DocumentRow["state"], assigned: string | null): DocumentStatus {
  switch (state) {
    case "drafted": return "draft";
    case "under_ai_review": return "analysing";
    case "pending_lawyer_review": return assigned ? "under_review" : "pending_review";
    case "lawyer_commented":
    case "revision_in_progress": return "revision";
    case "lawyer_approved":
    case "delivered": return "settled";
    case "ai_draft_delivered": return "ai_draft";
  }
}

function planOf(stated: PlanId | null | undefined, type: ContractDocument["type"]): PlanId {
  if (stated) return stated;
  return plansFor(type).find((p) => p.advocateReview)?.id ?? "standard";
}

function base(code: string): Omit<ContractDocument, "id" | "orgId" | "status" | "plan" | "clientName" | "stateOfExecution" | "transactionValue" | "createdAt" | "advocate" | "settledAt" | "claimedAt"> {
  const { type, title } = typeAndTitle(code);
  return {
    title, type, typeCode: code, counterpartyName: NOT_RECORDED, counterpartyIsMsme: false, durationMonths: 0,
    governingLaw: NOT_RECORDED, keyTerms: null, version: 1, revisionCount: 0, analysisCompletesAt: null,
    clauses: [], findings: [], executionSteps: [],
  };
}

function parseRow<S extends z.ZodTypeAny>(schema: S, raw: unknown): z.infer<S> {
  const r = schema.safeParse(raw);
  if (!r.success) {
    throw new ApiError("bad_reply", { detail: r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") });
  }
  return r.data;
}

/** Accepts a raw backend row; throws ApiError("bad_reply") when it cannot be shown. */
export function toContractDocument(raw: unknown): ContractDocument {
  const r = parseRow(documentRowSchema, raw);
  const status = statusOf(r.state, r.assigned_lawyer_id);
  // A sign-off is read only on a settled document.
  const signed = status === "settled" ? r.signoff : null;
  return {
    ...base(r.doc_type),
    id: r.id, orgId: r.org_id, status, plan: planOf(r.plan, typeAndTitle(r.doc_type).type),
    clientName: NOT_RECORDED, stateOfExecution: r.state_of_execution ?? NOT_RECORDED,
    transactionValue: r.transaction_value ?? 0, createdAt: r.created_at,
    advocate: signed
      ? { id: r.assigned_lawyer_id ?? "", name: signed.advocate_name, bar: signed.advocate_enrolment_number }
      : r.assigned_lawyer_id ? { id: r.assigned_lawyer_id, name: "Assigned advocate", bar: "" } : null,
    claimedAt: null, settledAt: signed ? signed.signed_off_at : status === "settled" ? r.updated_at : null,
  };
}

export function queueRowToContractDocument(r: QueueRow): ContractDocument {
  return {
    ...base(r.doc_type),
    id: r.id, orgId: r.org_id, status: "pending_review", plan: planOf(r.plan, typeAndTitle(r.doc_type).type),
    // An unclaimed document is shown by type, plan and state only: no execution state and no value.
    clientName: r.org_name ?? NOT_RECORDED, stateOfExecution: NOT_RECORDED,
    transactionValue: 0, createdAt: r.queued_at, advocate: null, claimedAt: null, settledAt: null,
  };
}

/**
 * The signed-in account's documents. A document of a type the screens do not model yet (say a founders'
 * agreement) is listed under a plain label, never hidden. Any unreadable row (an unknown state, a
 * missing field) still fails the read as bad_reply.
 */
export async function listBackendDocuments(fetchImpl?: Fetcher): Promise<ContractDocument[]> {
  const rows = await authed("/documents", { method: "GET" }, z.array(z.unknown()), fetchImpl);
  return rows.map(toContractDocument);
}

/** Null when the backend says not found (also another organisation's document), as the mock does. */
export async function getBackendDocument(id: string, fetchImpl?: Fetcher): Promise<ContractDocument | null> {
  try {
    return toContractDocument(await authed(`/documents/${id}`, { method: "GET" }, z.unknown(), fetchImpl));
  } catch (err) {
    if (err instanceof ApiError && err.code === "not_found") return null;
    throw err;
  }
}
