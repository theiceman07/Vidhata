import { invoicesFor } from "@/lib/billing";
import { buildDataExport } from "@/lib/privacy";
import type { PrivacyState } from "@/lib/types";
import { getBillingProfile } from "./billing";
import { shapeClientConsultation } from "./client/consultations";
import { shapeClientDocument } from "./client/shape-document";
import { shapeClientSettlementNotes } from "./client/shape-settlement-notes";
import { listOrgConsultations } from "./consultations";
import { MockApiError, randomDelay, shouldSimulateFailure } from "./delay";
import { listDocuments } from "./documents";
import { register, restored } from "./state";
import { refuseInBackendMode } from "./unavailable";

// In-memory, like everything in the preview: it resets on reload. One state
// per organisation. Training use starts off.
const states = new Map<string, PrivacyState>(restored("privacy"));
register("privacy", () => [...states], (entries) => {
  states.clear();
  for (const [key, value] of entries) states.set(key, value);
});

function stateOf(orgId: string): PrivacyState {
  let state = states.get(orgId);
  if (!state) {
    state = { trainingOptIn: false, consentLog: [], deletionRequestedAt: null };
    states.set(orgId, state);
  }
  return state;
}

export async function getPrivacy(orgId: string): Promise<PrivacyState> {
  refuseInBackendMode();
  await randomDelay(150, 300);
  if (shouldSimulateFailure()) {
    throw new MockApiError("Could not load your privacy settings.");
  }
  return structuredClone(stateOf(orgId));
}

/**
 * Turn training use on or off. Every change is logged with its time. Setting
 * what it already is changes nothing and logs nothing, so a repeated press
 * leaves one entry. A failure changes nothing.
 */
export async function setTrainingOptIn(orgId: string, granted: boolean): Promise<PrivacyState> {
  refuseInBackendMode();
  await randomDelay(200, 400);
  // A consent is a real yes or no. The type says so, and a caller that skips it must not
  // write "true" or 1 into the consent log, which is the proof a revocation happened.
  if (typeof granted !== "boolean") throw new MockApiError("Say whether training use is allowed.");
  if (shouldSimulateFailure()) {
    throw new MockApiError("Could not save your choice. Nothing was changed.");
  }
  const state = stateOf(orgId);
  if (state.trainingOptIn !== granted) {
    state.trainingOptIn = granted;
    state.consentLog = [...state.consentLog, { at: new Date().toISOString(), granted }];
  }
  return structuredClone(state);
}

/**
 * A file of what the client may take with them, as text for the screen to
 * hand over. Built from what they may read, and nothing else (lib/privacy).
 */
export async function requestDataExport(
  orgId: string,
): Promise<{ fileName: string; contents: string }> {
  refuseInBackendMode();
  await randomDelay(400, 800);
  if (shouldSimulateFailure()) {
    throw new MockApiError("Could not prepare your export.");
  }
  // Each of these owns its own delay and failure; the file is one read of them.
  const [documents, organisation, consultations] = await Promise.all([
    listDocuments(orgId),
    getBillingProfile(orgId),
    listOrgConsultations(orgId),
  ]);
  // The invoices are worked out here, from the records. The rest of the file is built
  // from what the client reads, so it cannot carry what a client screen cannot.
  const file = buildDataExport({
    organisation,
    documents: documents.map((d) => shapeClientDocument(d)),
    invoices: invoicesFor(documents, consultations),
    consultations: consultations.map(shapeClientConsultation),
    // Released notes only, by the one shaper: a note that was not released is not read here.
    settlementNotes: Object.fromEntries(documents.map((d) => [d.id, shapeClientSettlementNotes(d)])),
    privacy: stateOf(orgId),
    now: new Date(),
  });
  return { fileName: "vidhata-export-preview.json", contents: JSON.stringify(file, null, 2) };
}

/**
 * Ask for deletion. A request, never an erasure: it records when it was asked
 * and nothing else changes, in this preview or in the consent log, which is
 * kept. It needs the explicit confirmation, whatever the screen did, and asking
 * again keeps the first time.
 */
export async function requestDeletion(
  orgId: string,
  confirmation: { understood: true },
): Promise<PrivacyState> {
  refuseInBackendMode();
  await randomDelay(300, 600);
  if (shouldSimulateFailure()) {
    throw new MockApiError("Could not record your request.");
  }
  if (!confirmation?.understood) {
    throw new MockApiError("Confirm the request before it is recorded.");
  }
  const state = stateOf(orgId);
  if (!state.deletionRequestedAt) state.deletionRequestedAt = new Date().toISOString();
  return structuredClone(state);
}

/** Take a request back, until it is processed. */
export async function withdrawDeletion(orgId: string): Promise<PrivacyState> {
  refuseInBackendMode();
  await randomDelay(200, 400);
  if (shouldSimulateFailure()) {
    throw new MockApiError("Could not withdraw your request.");
  }
  const state = stateOf(orgId);
  state.deletionRequestedAt = null;
  return structuredClone(state);
}
