import type {
  AdvocateRow,
  ClientOrgRow,
  IssueRow,
  QueueRow,
  SignOffRow,
  StuckRow,
  TriageTier,
} from "@/lib/api/admin";
import { STUCK_AI_REVIEW_MINUTES } from "@/lib/config/admin";

/**
 * Every figure on the Operations page is computed here from the rows the data layer returned,
 * so a number can never exist without the rows behind it. All functions take `now` so they are
 * deterministic. No function returns a number for an empty input where "none" is the truth
 * and a rate would divide by nothing: those return null.
 */

const MIN = 60_000;
const HOUR = 60 * MIN;

export function ageMs(iso: string, now: Date): number {
  return Math.max(0, now.getTime() - new Date(iso).getTime());
}

/** "5 min", "3 h 20 min", "2 d 4 h". */
export function formatAge(ms: number): string {
  const mins = Math.floor(ms / MIN);
  if (mins < 1) return "under 1 min";
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) {
    const rest = mins % 60;
    return rest ? `${hours} h ${rest} min` : `${hours} h`;
  }
  const days = Math.floor(hours / 24);
  const restH = hours % 24;
  return restH ? `${days} d ${restH} h` : `${days} d`;
}

export function overQueueLimit(queuedAt: string, now: Date, limitHours: number): boolean {
  return ageMs(queuedAt, now) > limitHours * HOUR;
}

/** Parse the limit box. Anything that is not a positive number is rejected (null). */
export function parseLimitHours(text: string): number | null {
  const n = Number(text.trim());
  return text.trim() !== "" && Number.isFinite(n) && n > 0 ? n : null;
}

export function pullByTier(rows: QueueRow[]): Record<TriageTier | "untriaged", number> {
  const out = { standard: 0, enhanced: 0, senior_counsel: 0, untriaged: 0 };
  for (const r of rows) out[r.tier ?? "untriaged"] += 1;
  return out;
}

export function oldest<T>(rows: T[], at: (r: T) => string): string | null {
  let best: string | null = null;
  for (const r of rows) {
    const t = at(r);
    if (best === null || new Date(t) < new Date(best)) best = t;
  }
  return best;
}

/** Local calendar day start (the viewer's clock) and the Monday that starts the week. */
export function startOfDay(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}
export function startOfWeek(now: Date): Date {
  const day = startOfDay(now);
  const offset = (day.getDay() + 6) % 7; // Monday = 0
  day.setDate(day.getDate() - offset);
  return day;
}
export function startOfMonth(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

export function signedOffCounts(rows: SignOffRow[], now: Date): { today: number; week: number; total: number } {
  const d = startOfDay(now).getTime();
  const w = startOfWeek(now).getTime();
  let today = 0;
  let week = 0;
  for (const r of rows) {
    const t = new Date(r.signedOffAt).getTime();
    if (t >= d) today += 1;
    if (t >= w) week += 1;
  }
  return { today, week, total: rows.length };
}

export function clientTotals(rows: ClientOrgRow[], now: Date): { orgs: number; users: number; activeOrgsThisMonth: number } {
  const m = startOfMonth(now).getTime();
  return {
    orgs: rows.length,
    users: rows.reduce((n, r) => n + r.users, 0),
    activeOrgsThisMonth: rows.filter((r) => r.lastActiveAt !== null && new Date(r.lastActiveAt).getTime() >= m).length,
  };
}

export function advocateTotals(rows: AdvocateRow[]): { available: number; total: number } {
  return { available: rows.filter((r) => r.available).length, total: rows.length };
}

export function openIssueCount(rows: IssueRow[]): number {
  return rows.filter((r) => r.status !== "resolved").length;
}

/** A stuck row is stuck on its own terms: failed always, under_ai_review only past the limit. */
export function isStuck(row: Pick<StuckRow, "state" | "since">, now: Date): boolean {
  if (row.state === "failed") return true;
  return ageMs(row.since, now) > STUCK_AI_REVIEW_MINUTES * MIN;
}

export function stuckReason(row: Pick<StuckRow, "state" | "since">, now: Date): string {
  return row.state === "failed"
    ? "Review failed"
    : `In AI review for ${formatAge(ageMs(row.since, now))}`;
}

/** Hours, said the way formatAge says an age: 31.25 h is "1 d 7 h", 0.75 h is "45 min". */
export function formatHours(hours: number): string {
  return formatAge(Math.round(hours * HOUR));
}

/**
 * A moment in IST on a 12-hour clock: "30 Nov, 3:27 PM IST", or "3:27 PM IST" with `dateless`.
 * The en-IN locale writes "pm" in lower case; it is set in capitals here.
 */
export function formatIst(iso: string, options: { dateless?: boolean } = {}): string {
  const text = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    ...(options.dateless ? {} : { day: "numeric", month: "short" }),
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
    .format(new Date(iso))
    .replace(/\b(am|pm)\b/i, (m) => m.toUpperCase());
  return `${text} IST`;
}

const IST_ZONE = "Asia/Kolkata";
const istParts = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: IST_ZONE, ...o }).format(new Date(iso));

/** "30 Nov", in IST. */
export function formatIstDay(iso: string): string {
  return istParts(iso, { day: "numeric", month: "short" });
}

/** "12:32 PM", in IST, with no zone: the page says once that its times are IST. */
export function formatIstTime(iso: string): string {
  return istParts(iso, { hour: "numeric", minute: "2-digit", hour12: true }).replace(/\b(am|pm)\b/i, (m) => m.toUpperCase());
}

/** "30 Nov · 12:32 PM": short enough to stay on one line. */
export function formatIstShort(iso: string): string {
  return `${formatIstDay(iso)} \u00b7 ${formatIstTime(iso)}`;
}

const istDayKey = (iso: string) => istParts(iso, { year: "numeric", month: "2-digit", day: "2-digit" });

/** "Today", "Yesterday" or the date ("28 Nov"), by the IST calendar day. */
export function dayLabel(iso: string, now: Date): string {
  const key = istDayKey(iso);
  if (key === istDayKey(now.toISOString())) return "Today";
  if (key === istDayKey(new Date(now.getTime() - 24 * HOUR).toISOString())) return "Yesterday";
  return formatIstDay(iso);
}
