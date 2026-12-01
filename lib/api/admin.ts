import { backendDataEnabled } from "@/lib/api/source";
import { MockApiError, randomDelay } from "@/lib/api/delay";
import { adminSampleRows, resetAdminSample, sampleIssueStore } from "@/lib/mock/admin.mock";

/**
 * Data layer for the admin Operations page (page 1).
 *
 * Real data: none yet. The backend has no admin role and no admin route, and the routes that
 * exist are scoped to one organisation (client) or filtered per advocate (queue), so none of them
 * can give an organisation-wide figure to an admin. Every section is therefore "missing" in
 * backend mode, with the exact endpoint the backend would have to add (MISSING_NEEDS).
 * Mock mode returns clearly labelled sample rows so the layout can be reviewed.
 *
 * A section is either its rows or a statement that there is no source. It is never a number
 * made up to fill the gap: figures are computed from rows in lib/adminOps.ts.
 */

export type TriageTier = "standard" | "enhanced" | "senior_counsel";
export type IssueStatus = "new" | "in_progress" | "resolved";

export interface AdvocateRow {
  id: string;
  name: string;
  available: boolean;
  inProgress: number;
  completed: number;
  /** Hours from claim to sign-off, averaged. Null when the advocate has completed nothing. */
  averageTurnaroundHours: number | null;
}
export interface ClientOrgRow {
  id: string;
  name: string;
  users: number;
  lastActiveAt: string | null;
  createdAt: string;
}
export interface DraftRow {
  id: string;
  title: string;
  contractType: string;
  waitingSince: string;
}
export interface QueueRow {
  id: string;
  title: string;
  contractType: string;
  tier: TriageTier | null;
  queuedAt: string;
}
export interface ReviewRow {
  id: string;
  title: string;
  advocateName: string;
  claimedAt: string;
}
export interface SignOffRow {
  id: string;
  title: string;
  advocateName: string;
  signedOffAt: string;
}
export interface IssueRow {
  id: string;
  summary: string;
  detail: string;
  status: IssueStatus;
  reportedBy: string;
  documentId: string | null;
  documentTitle: string | null;
  reportedAt: string;
}
export interface StuckRow {
  id: string;
  title: string;
  state: "under_ai_review" | "failed";
  since: string;
}
export interface ActivityRow {
  id: string;
  kind: "sign_off" | "new_client" | "new_issue";
  text: string;
  /** The sentence in parts, where the source has them: who, what they did, and to what. */
  actor?: string;
  action?: string;
  subject?: string;
  at: string;
}

/** The rows, or the reason there are none. */
export type Section<T> = { status: "ok"; data: T } | { status: "missing"; need: string };

export interface AdminOperations {
  /** "sample": mock rows, shown under a banner. "backend": the real backend, which has nothing for an admin yet. */
  mode: "sample" | "backend";
  fetchedAt: string;
  advocates: Section<AdvocateRow[]>;
  clients: Section<ClientOrgRow[]>;
  drafts: Section<DraftRow[]>;
  queue: Section<QueueRow[]>;
  inReview: Section<ReviewRow[]>;
  signedOff: Section<SignOffRow[]>;
  issues: Section<IssueRow[]>;
  stuck: Section<StuckRow[]>;
  activity: Section<ActivityRow[]>;
}

export type SectionKey = Exclude<keyof AdminOperations, "mode" | "fetchedAt">;

/** What the backend would have to provide for each section. Shown on the page and recorded in admin-page1.md. */
export const MISSING_NEEDS: Record<SectionKey, string> = {
  advocates:
    "GET /admin/advocates: per lawyer { id, full_name, available (needs a new availability flag on profiles), in_progress, completed, average_turnaround_seconds } from lawyer_assignments (assigned_at, signed_off_at).",
  clients:
    "GET /admin/clients: per organisation { id, name, user_count, last_active_at, created_at } from organizations and profiles (no last-activity field exists today).",
  drafts:
    "GET /admin/documents?state=pending_lawyer_review: { id, doc_type, queued_at } for every organisation. Today GET /documents returns only the caller's own organisation.",
  queue:
    "GET /admin/queue: { id, doc_type, triage_tier, queued_at } for unclaimed pending_lawyer_review documents, not filtered by any lawyer's conflicts. GET /queue is lawyer-only and per-lawyer filtered.",
  inReview:
    "GET /admin/documents?state=pending_lawyer_review&assigned=true: { id, doc_type, assigned_lawyer_id, claimed_at (lawyer_assignments.assigned_at) }.",
  signedOff:
    "GET /admin/sign-offs: { document_id, lawyer_id, signed_off_at } from lawyer_assignments, plus the lawyer_approved/delivered state. No route reads lawyer_assignments today.",
  issues:
    "A user-issues table and routes: POST /issues (client), GET /admin/issues, PATCH /admin/issues/{id} { status }. Nothing like it exists.",
  stuck:
    "GET /admin/documents?state=under_ai_review: { id, doc_type, state, updated_at } plus a failed-review marker (today a failed review puts the document back to drafted and only an ai_review_failed audit row tells it apart).",
  activity:
    "GET /admin/activity: latest sign-offs, new organisations, new issues with time. Nothing reads audit_logs over HTTP.",
};

const SECTION_KEYS = Object.keys(MISSING_NEEDS) as SectionKey[];

function allMissing(): Record<SectionKey, Section<never>> {
  const out = {} as Record<SectionKey, Section<never>>;
  for (const k of SECTION_KEYS) out[k] = { status: "missing", need: MISSING_NEEDS[k] };
  return out;
}

export async function getAdminOperations(now: Date = new Date()): Promise<AdminOperations> {
  if (backendDataEnabled()) {
    // No admin route exists, so no request is made and nothing is shown as data.
    return { mode: "backend", fetchedAt: now.toISOString(), ...allMissing() };
  }
  await randomDelay(300, 600);
  const rows = adminSampleRows(now);
  return {
    mode: "sample",
    fetchedAt: now.toISOString(),
    advocates: { status: "ok", data: rows.advocates },
    clients: { status: "ok", data: rows.clients },
    drafts: { status: "ok", data: rows.drafts },
    queue: { status: "ok", data: rows.queue },
    inReview: { status: "ok", data: rows.inReview },
    signedOff: { status: "ok", data: rows.signedOff },
    issues: { status: "ok", data: sampleIssueStore(now) },
    stuck: { status: "ok", data: rows.stuck },
    activity: { status: "ok", data: rows.activity },
  };
}

/**
 * Set an issue's status. Sample mode changes the sample row only. Backend mode has no route to
 * call, so it refuses instead of pretending the change was saved.
 */
export async function setIssueStatus(id: string, status: IssueStatus, now: Date = new Date()): Promise<IssueRow> {
  if (backendDataEnabled()) {
    throw new MockApiError("The status was not changed: the backend has no route for user-reported issues yet.");
  }
  await randomDelay(200, 400);
  const row = sampleIssueStore(now).find((i) => i.id === id);
  if (!row) throw new MockApiError("Issue not found.");
  row.status = status;
  return { ...row };
}

/** For tests. */
export function resetAdminSampleData(): void {
  resetAdminSample();
}
