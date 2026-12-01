import { describe, expect, it } from "vitest";
import {
  advocateTotals,
  ageMs,
  clientTotals,
  formatAge,
  formatHours,
  formatIst,
  formatIstShort,
  dayLabel,
  isStuck,
  openIssueCount,
  oldest,
  overQueueLimit,
  parseLimitHours,
  pullByTier,
  signedOffCounts,
  startOfWeek,
  stuckReason,
} from "@/lib/adminOps";
import type { AdvocateRow, ClientOrgRow, IssueRow, QueueRow, SignOffRow } from "@/lib/api/admin";

// Wednesday 2026-11-25 10:00 local.
const now = new Date(2026, 10, 25, 10, 0, 0);
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;

describe("formatAge", () => {
  it("reads minutes, hours and days", () => {
    expect(formatAge(30_000)).toBe("under 1 min");
    expect(formatAge(5 * MIN)).toBe("5 min");
    expect(formatAge(3 * HOUR + 20 * MIN)).toBe("3 h 20 min");
    expect(formatAge(2 * HOUR)).toBe("2 h");
    expect(formatAge(52 * HOUR)).toBe("2 d 4 h");
  });
  it("never goes negative for a time in the future", () => {
    expect(ageMs(new Date(now.getTime() + HOUR).toISOString(), now)).toBe(0);
  });
});

describe("queue limit", () => {
  it("highlights only past the limit", () => {
    expect(overQueueLimit(ago(24 * HOUR), now, 24)).toBe(false);
    expect(overQueueLimit(ago(24 * HOUR + MIN), now, 24)).toBe(true);
    expect(overQueueLimit(ago(2 * HOUR), now, 1)).toBe(true);
  });
  it("accepts only a positive number for the limit", () => {
    expect(parseLimitHours("24")).toBe(24);
    expect(parseLimitHours(" 1.5 ")).toBe(1.5);
    for (const bad of ["", "0", "-3", "abc", "NaN", "Infinity"]) expect(parseLimitHours(bad)).toBeNull();
  });
});

describe("pull queue split", () => {
  it("counts each tier and keeps untriaged apart", () => {
    const q = (tier: QueueRow["tier"]): QueueRow => ({ id: Math.random().toString(), title: "t", contractType: "NDA", tier, queuedAt: ago(HOUR) });
    expect(pullByTier([q("standard"), q("standard"), q("enhanced"), q(null)])).toEqual({
      standard: 2,
      enhanced: 1,
      senior_counsel: 0,
      untriaged: 1,
    });
    expect(pullByTier([])).toEqual({ standard: 0, enhanced: 0, senior_counsel: 0, untriaged: 0 });
  });
});

describe("oldest", () => {
  it("returns null for no rows, else the earliest time", () => {
    expect(oldest([], (r: string) => r)).toBeNull();
    expect(oldest([ago(HOUR), ago(5 * HOUR), ago(2 * HOUR)], (r) => r)).toBe(ago(5 * HOUR));
  });
});

describe("signed-off counts", () => {
  const row = (at: string): SignOffRow => ({ id: at, title: "t", advocateName: "a", signedOffAt: at });
  it("splits today, this week (from Monday) and total", () => {
    expect(startOfWeek(now).getDay()).toBe(1);
    const rows = [row(ago(HOUR)), row(ago(20 * HOUR)), row(ago(3 * 24 * HOUR)), row(ago(20 * 24 * HOUR))];
    // 10:00 Wed: 1 h ago is today; 20 h ago is Tue (this week); 3 d ago is Sun (last week).
    expect(signedOffCounts(rows, now)).toEqual({ today: 1, week: 2, total: 4 });
  });
  it("is zero, with a zero total, for no rows", () => {
    expect(signedOffCounts([], now)).toEqual({ today: 0, week: 0, total: 0 });
  });
});

describe("clients, advocates, issues", () => {
  it("totals orgs, users and orgs active this month", () => {
    const c = (users: number, last: string | null): ClientOrgRow => ({ id: String(users), name: "n", users, lastActiveAt: last, createdAt: ago(HOUR) });
    expect(clientTotals([c(4, ago(HOUR)), c(2, ago(40 * 24 * HOUR)), c(1, null)], now)).toEqual({
      orgs: 3,
      users: 7,
      activeOrgsThisMonth: 1,
    });
  });
  it("counts available advocates of all", () => {
    const a = (available: boolean): AdvocateRow => ({ id: String(available), name: "n", available, inProgress: 0, completed: 0, averageTurnaroundHours: null });
    expect(advocateTotals([a(true), a(false), a(true)])).toEqual({ available: 2, total: 3 });
  });
  it("counts issues that are not resolved", () => {
    const i = (status: IssueRow["status"]): IssueRow => ({ id: status, summary: "s", detail: "d", status, reportedBy: "u", documentId: null, documentTitle: null, reportedAt: ago(HOUR) });
    expect(openIssueCount([i("new"), i("in_progress"), i("resolved")])).toBe(2);
  });
});

describe("stuck documents", () => {
  it("is stuck when failed, or in AI review past 10 minutes", () => {
    expect(isStuck({ state: "failed", since: ago(MIN) }, now)).toBe(true);
    expect(isStuck({ state: "under_ai_review", since: ago(10 * MIN) }, now)).toBe(false);
    expect(isStuck({ state: "under_ai_review", since: ago(10 * MIN + 1000) }, now)).toBe(true);
  });
  it("states the reason", () => {
    expect(stuckReason({ state: "failed", since: ago(MIN) }, now)).toBe("Review failed");
    expect(stuckReason({ state: "under_ai_review", since: ago(47 * MIN) }, now)).toBe("In AI review for 47 min");
  });
});

describe("formatHours", () => {
  it("says hours as a day and hours, like an age", () => {
    expect(formatHours(31.25)).toBe("1 d 7 h");
    expect(formatHours(3.5)).toBe("3 h 30 min");
    expect(formatHours(0.75)).toBe("45 min");
    expect(formatHours(48)).toBe("2 d");
  });
});

describe("formatIst", () => {
  it("writes a 12-hour clock in capitals, in IST", () => {
    // 09:57 UTC is 3:27 PM in India.
    expect(formatIst("2026-11-30T09:57:00.000Z", { dateless: true })).toBe("3:27 PM IST");
    expect(formatIst("2026-11-30T09:57:00.000Z")).toBe("30 Nov, 3:27 PM IST");
    expect(formatIst("2026-11-30T03:05:00.000Z", { dateless: true })).toBe("8:35 AM IST");
  });
});

describe("short times and day labels", () => {
  it("keeps a stamp short, with the zone said once elsewhere", () => {
    expect(formatIstShort("2026-11-30T07:02:00.000Z")).toBe("30 Nov \u00b7 12:32 PM");
  });

  it("names the IST day: today, yesterday, then the date", () => {
    const at = new Date("2026-11-30T10:00:00.000Z");
    expect(dayLabel("2026-11-30T03:00:00.000Z", at)).toBe("Today");
    expect(dayLabel("2026-11-29T09:00:00.000Z", at)).toBe("Yesterday");
    expect(dayLabel("2026-11-28T09:00:00.000Z", at)).toBe("28 Nov");
  });
});
