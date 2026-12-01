import type {
  ActivityRow,
  AdvocateRow,
  ClientOrgRow,
  DraftRow,
  IssueRow,
  QueueRow,
  ReviewRow,
  SignOffRow,
  StuckRow,
} from "@/lib/api/admin";

/**
 * Sample rows for the admin Operations page. Fictional names and documents, built relative to
 * `now` so the ages read sensibly. Shown only under the "Sample data" banner. These stand in for
 * data the backend cannot supply yet; none of it is real.
 */

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

function ago(now: Date, ms: number): string {
  return new Date(now.getTime() - ms).toISOString();
}

export interface AdminSampleRows {
  advocates: AdvocateRow[];
  clients: ClientOrgRow[];
  drafts: DraftRow[];
  queue: QueueRow[];
  inReview: ReviewRow[];
  signedOff: SignOffRow[];
  stuck: StuckRow[];
  activity: ActivityRow[];
}

export function adminSampleRows(now: Date): AdminSampleRows {
  const advocates: AdvocateRow[] = [
    { id: "a1", name: "Sample Advocate A", available: true, inProgress: 2, completed: 41, averageTurnaroundHours: 19.5 },
    { id: "a2", name: "Sample Advocate B", available: true, inProgress: 1, completed: 27, averageTurnaroundHours: 26 },
    { id: "a3", name: "Sample Advocate C", available: false, inProgress: 0, completed: 12, averageTurnaroundHours: 31.25 },
    { id: "a4", name: "Sample Advocate D", available: false, inProgress: 0, completed: 0, averageTurnaroundHours: null },
  ];
  const clients: ClientOrgRow[] = [
    { id: "c1", name: "Sample Robotics Pvt Ltd", users: 4, lastActiveAt: ago(now, 2 * HOUR), createdAt: ago(now, 40 * DAY) },
    { id: "c2", name: "Sample Foods LLP", users: 2, lastActiveAt: ago(now, 3 * DAY), createdAt: ago(now, 12 * DAY) },
    { id: "c3", name: "Sample Textiles Pvt Ltd", users: 6, lastActiveAt: ago(now, 50 * DAY), createdAt: ago(now, 90 * DAY) },
    { id: "c4", name: "Sample Studio", users: 1, lastActiveAt: null, createdAt: ago(now, 3 * HOUR) },
  ];
  const queue: QueueRow[] = [
    { id: "doc-sample-q1", title: "NDA, Sample Robotics and Sample Labs", contractType: "NDA", tier: "senior_counsel", queuedAt: ago(now, 31 * HOUR) },
    { id: "doc-sample-q2", title: "Vendor agreement, Sample Foods", contractType: "Vendor agreement", tier: "enhanced", queuedAt: ago(now, 26 * HOUR + 10 * MIN) },
    { id: "doc-sample-q3", title: "Employment contract, Sample Studio", contractType: "Employment contract", tier: "standard", queuedAt: ago(now, 5 * HOUR) },
    { id: "doc-sample-q4", title: "NDA, Sample Textiles", contractType: "NDA", tier: "standard", queuedAt: ago(now, 40 * MIN) },
    { id: "doc-sample-q5", title: "MSA, Sample Textiles", contractType: "MSA", tier: null, queuedAt: ago(now, 15 * MIN) },
  ];
  const inReview: ReviewRow[] = [
    { id: "doc-sample-r1", title: "NDA, Sample Foods", advocateName: "Sample Advocate A", claimedAt: ago(now, 6 * HOUR) },
    { id: "doc-sample-r2", title: "Vendor agreement, Sample Robotics", advocateName: "Sample Advocate A", claimedAt: ago(now, 22 * HOUR) },
    { id: "doc-sample-r3", title: "MSA, Sample Studio", advocateName: "Sample Advocate B", claimedAt: ago(now, 2 * HOUR) },
  ];
  const drafts: DraftRow[] = [
    ...queue.map((q) => ({ id: q.id, title: q.title, contractType: q.contractType, waitingSince: q.queuedAt })),
    ...inReview.map((r) => ({ id: r.id, title: r.title, contractType: "In review", waitingSince: r.claimedAt })),
  ];
  const signedOff: SignOffRow[] = [
    { id: "doc-sample-s1", title: "NDA, Sample Labs", advocateName: "Sample Advocate A", signedOffAt: ago(now, 1 * HOUR) },
    { id: "doc-sample-s2", title: "Vendor agreement, Sample Foods", advocateName: "Sample Advocate B", signedOffAt: ago(now, 30 * HOUR) },
    { id: "doc-sample-s3", title: "MSA, Sample Robotics", advocateName: "Sample Advocate A", signedOffAt: ago(now, 3 * DAY) },
    { id: "doc-sample-s4", title: "NDA, Sample Textiles", advocateName: "Sample Advocate C", signedOffAt: ago(now, 20 * DAY) },
  ];
  const stuck: StuckRow[] = [
    { id: "doc-sample-x1", title: "SHA, Sample Robotics", state: "under_ai_review", since: ago(now, 47 * MIN) },
    { id: "doc-sample-x2", title: "NDA, Sample Studio", state: "failed", since: ago(now, 2 * HOUR) },
    { id: "doc-sample-x3", title: "Employment contract, Sample Foods", state: "under_ai_review", since: ago(now, 3 * MIN) },
  ];
  const issues = sampleIssueSeed(now);
  const activity: ActivityRow[] = [
    ...signedOff.map((s): ActivityRow => ({ id: `act-${s.id}`, kind: "sign_off", text: `${s.advocateName} signed off ${s.title}`, actor: s.advocateName, action: "signed off", subject: s.title, at: s.signedOffAt })),
    ...clients.map((c): ActivityRow => ({ id: `act-${c.id}`, kind: "new_client", text: `${c.name} joined`, actor: c.name, action: "joined", at: c.createdAt })),
    ...issues.map((i): ActivityRow => ({ id: `act-${i.id}`, kind: "new_issue", text: `${i.reportedBy} reported: ${i.summary}`, actor: i.reportedBy, action: "reported an issue", subject: i.summary, at: i.reportedAt })),
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).slice(0, 8);

  return { advocates, clients, drafts, queue, inReview, signedOff, stuck, activity };
}

function sampleIssueSeed(now: Date): IssueRow[] {
  return [
    { id: "iss-1", summary: "Findings panel shows no sources", detail: "Opened the document and the sources line was blank on two findings.", status: "new", reportedBy: "Sample Client One", documentId: "doc-sample-r1", documentTitle: "NDA, Sample Foods", reportedAt: ago(now, 4 * HOUR) },
    { id: "iss-2", summary: "Upload stays on 'checking'", detail: "A PDF upload did not finish after ten minutes.", status: "in_progress", reportedBy: "Sample Client Two", documentId: null, documentTitle: null, reportedAt: ago(now, 2 * DAY) },
    { id: "iss-3", summary: "Wrong party name on the title", detail: "The title shows the counterparty twice.", status: "resolved", reportedBy: "Sample Client One", documentId: "doc-sample-s1", documentTitle: "NDA, Sample Labs", reportedAt: ago(now, 5 * DAY) },
  ];
}

let issueStore: IssueRow[] | null = null;

/** The sample issues, kept in memory so a status change survives a refresh of the page's data. */
export function sampleIssueStore(now: Date): IssueRow[] {
  if (!issueStore) issueStore = sampleIssueSeed(now);
  return issueStore;
}

export function resetAdminSample(): void {
  issueStore = null;
}
