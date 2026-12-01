"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/shared/error-state";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import {
  getAdminOperations,
  setIssueStatus,
  type ActivityRow,
  type AdminOperations,
  type IssueRow,
  type IssueStatus,
  type Section,
  type TriageTier,
} from "@/lib/api/admin";
import {
  advocateTotals,
  clientTotals,
  formatAge,
  formatHours,
  formatIst,
  formatIstShort,
  formatIstTime,
  dayLabel,
  ageMs,
  isStuck,
  openIssueCount,
  oldest,
  overQueueLimit,
  parseLimitHours,
  pullByTier,
  signedOffCounts,
  stuckReason,
} from "@/lib/adminOps";
import { DEFAULT_QUEUE_LIMIT_HOURS } from "@/lib/config/admin";
import { cn } from "@/lib/utils";

const NO_DATA = "No data yet";
const TIER_LABEL: Record<TriageTier | "untriaged", string> = {
  standard: "Standard",
  enhanced: "Enhanced",
  senior_counsel: "Senior counsel",
  untriaged: "Not triaged",
};
const STATUS_LABEL: Record<IssueStatus, string> = {
  new: "New",
  in_progress: "In progress",
  resolved: "Resolved",
};

/** "30 Nov \u00b7 12:32 PM". The zone (IST) is said once on the page, so a stamp stays on one line. */
const istStamp = (iso: string) => formatIstShort(iso);

type ListKey = "clients" | "drafts" | "inReview" | "signedOff";

type Tone = "blocked" | "move" | "progress" | "done" | "quiet";
const TONE: Record<Tone, string> = {
  blocked: "bg-blocked-tint text-ink",
  move: "bg-move-tint text-ink",
  progress: "bg-progress-tint text-ink",
  done: "bg-done-tint text-ink",
  quiet: "bg-sand text-muted",
};
const DOT: Record<Tone, string> = {
  blocked: "bg-blocked",
  move: "bg-move",
  progress: "bg-progress",
  done: "bg-done",
  quiet: "bg-muted-fg",
};

/** One status chip, the same everywhere on the page: a tinted pill, a dot and the words. State is never colour alone. */
function Chip({ tone, children, title }: { tone: Tone; children: React.ReactNode; title?: string }) {
  return (
    <span
      title={title}
      className={cn("inline-flex min-h-6 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-label font-medium", TONE[tone])}
    >
      <span aria-hidden className={cn("h-1.5 w-1.5 rounded-full", DOT[tone])} />
      {children}
    </span>
  );
}

const ISSUE_TONE: Record<IssueStatus, Tone> = { new: "move", in_progress: "progress", resolved: "done" };

/** A dash for "nothing to show here", with the reason as a tooltip and for a screen reader. */
function Dash({ reason }: { reason: string }) {
  return (
    <span title={reason} aria-label={reason} className="cursor-help text-muted-fg">
      <span aria-hidden>{"\u2013"}</span>
    </span>
  );
}

/** One tile. Always a button: it goes to the list behind the figure. */
function Tile({
  label,
  value,
  sub,
  badge,
  onClick,
  active,
}: {
  label: string;
  /** Null when the section has no source: the tile then says so and shows no figure. */
  value: string | null;
  /** One line under the figure. */
  sub?: string;
  /** A status the data supports, shown in the corner. */
  badge?: { tone: Tone; text: string } | null;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex min-h-[5.5rem] min-w-0 flex-col justify-between gap-1 rounded-card border border-line bg-surface px-4 py-3 text-left transition-colors hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        active && "ring-2 ring-ink",
      )}
    >
      <span className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
        <span className="text-label font-medium text-muted-fg">{label}</span>
        {badge && <Chip tone={badge.tone}>{badge.text}</Chip>}
      </span>
      {value === null ? (
        <span className="font-display text-h3 text-ink">{NO_DATA}</span>
      ) : (
        <span className="font-display text-h2 tabular-nums leading-none text-ink">{value}</span>
      )}
      {sub && <span className="text-label text-muted-fg">{sub}</span>}
    </button>
  );
}

function SectionShell({
  id,
  title,
  aside,
  collapse,
  className,
  children,
}: {
  id: string;
  title: string;
  /** At the right of the title: a count or a control that belongs to this section. */
  aside?: React.ReactNode;
  /** Makes the header a button that folds the body away. `count` is said beside the title. */
  collapse?: { open: boolean; onToggle: () => void; count: string };
  className?: string;
  children: React.ReactNode;
}) {
  // One shape for every tile: a white card with a hairline, a header row (title and count or
  // control) over a divider, then the body. Rows inside use ROW and sit under dividers.
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn("flex scroll-mt-6 flex-col overflow-hidden rounded-card border border-line bg-surface", className)}
    >
      {collapse ? (
        <h2 id={`${id}-title`} className="m-0 font-normal">
          <button
            type="button"
            onClick={collapse.onToggle}
            aria-expanded={collapse.open}
            aria-controls={`${id}-body`}
            className={cn(
              "flex min-h-14 w-full items-center justify-between gap-x-4 gap-y-2 bg-sand px-5 py-2.5 text-left transition-colors hover:bg-parchment focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent",
              collapse.open && "border-b border-line",
            )}
          >
            <span className="min-w-0">
              <span className="font-display text-h3 text-ink">{title}</span>
              <span className="text-meta text-muted-fg"> · {collapse.count}</span>
            </span>
            <span className="flex shrink-0 items-center gap-3">
              {aside}
              <Icon
                name="expand_more"
                size={20}
                className={cn("text-ink transition-transform duration-200 motion-reduce:transition-none", collapse.open && "rotate-180")}
              />
            </span>
          </button>
        </h2>
      ) : (
        <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line bg-sand px-5 py-2.5">
          <h2 id={`${id}-title`} className="font-display text-h3 text-ink">
            {title}
          </h2>
          {aside}
        </div>
      )}
      {collapse ? (
        <div id={`${id}-body`} className="flex min-h-0 flex-1 flex-col">
          {children}
        </div>
      ) : (
        children
      )}
    </section>
  );
}

/** A tile's rows: distinct items under hairlines. */
function Rows({ children }: { children: React.ReactNode }) {
  return <ul className="divide-y divide-line">{children}</ul>;
}
const ROW = "flex min-h-12 items-center gap-3 px-5 py-2.5";
/** The leading mark of a row: a tinted circle with an icon, so the kind of row reads at a glance. */
function Lead({ tone, icon }: { tone: Tone; icon: React.ComponentProps<typeof Icon>["name"] }) {
  return (
    <span aria-hidden className={cn("relative grid h-8 w-8 shrink-0 place-content-center rounded-full border border-line", TONE[tone])}>
      <Icon name={icon} size={18} />
      {/* The event's colour: green done, amber reported, blue joined, red blocked. */}
      <span className={cn("absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface", DOT[tone])} />
    </span>
  );
}

/** What a section with no source says. The need is shown so the gap is specific. */
function Missing({ need }: { need: string }) {
  return (
    <div className="px-5 py-4">
      <p className="font-display text-h3 text-ink">{NO_DATA}</p>
      <p className="mt-1 max-w-prose text-meta text-muted-fg">Source needed from the backend: {need}</p>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="px-5 py-4 text-meta text-muted-fg">{text}</p>;
}

const TH = "px-5 py-2 text-left text-label font-medium text-muted-fg";
const TD = "min-h-12 px-5 py-2.5 align-middle text-meta text-ink";
const ROW_FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

export function AdminOperationsView() {
  const [data, setData] = useState<AdminOperations | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const [limitText, setLimitText] = useState(String(DEFAULT_QUEUE_LIMIT_HOURS));
  const [list, setList] = useState<ListKey | null>(null);
  const [openIssueId, setOpenIssueId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Recent activity folds away: open on a desktop-width screen, shut on a small one, then whatever was chosen last.
  const [activityOpen, setActivityOpen] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    try {
      const saved = window.localStorage.getItem("vidhata.admin.activityOpen");
      if (saved === "1" || saved === "0") return saved === "1";
    } catch {
      // A remembered state is a convenience only.
    }
    return window.matchMedia("(min-width: 1024px)").matches;
  });
  const toggleActivity = () => {
    const next = !activityOpen;
    setActivityOpen(next);
    try {
      window.localStorage.setItem("vidhata.admin.activityOpen", next ? "1" : "0");
    } catch {
      // A remembered state is a convenience only.
    }
  };

  const load = useCallback(async () => {
    setRefreshing(true);
    setFailed(false);
    try {
      const at = new Date();
      const next = await getAdminOperations(at);
      setData(next);
      setNow(at);
    } catch (err) {
      console.error("Could not load the admin Operations page", err);
      setFailed(true);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const limitHours = parseLimitHours(limitText);
  const effectiveLimit = limitHours ?? DEFAULT_QUEUE_LIMIT_HOURS;

  const queueSorted = useMemo(
    () =>
      data?.queue.status === "ok"
        ? [...data.queue.data].sort((a, b) => new Date(a.queuedAt).getTime() - new Date(b.queuedAt).getTime())
        : [],
    [data],
  );

  // The title band. Its right side is the status cluster once there is a reading to describe.
  const titleBand = (cluster?: React.ReactNode) => (
    <PageHeader
      className="mb-0"
      title="Operations"
      description="Queue, reviews, sign-offs and issues across the product."
      actions={cluster}
    />
  );

  if (failed && !data) {
    return (
      <div className="space-y-4">
        {titleBand()}
        <ErrorState message="Could not load the Operations page." onRetry={() => void load()} />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading">
        {titleBand()}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-[5.5rem] rounded-card" />
          ))}
        </div>
      </div>
    );
  }

  const go = (anchor: string) => document.getElementById(anchor)?.scrollIntoView({ block: "start" });
  const pick = (key: ListKey) => {
    setList(list === key ? null : key);
  };

  const ok = <T,>(s: Section<T>): T | null => (s.status === "ok" ? s.data : null);

  const adv = ok(data.advocates);
  const cli = ok(data.clients);
  const dr = ok(data.drafts);
  const q = ok(data.queue);
  const rv = ok(data.inReview);
  const so = ok(data.signedOff);
  const iss = ok(data.issues);
  const stuckRows = data.stuck.status === "ok" ? data.stuck.data.filter((r) => isStuck(r, now)) : null;

  const advT = adv ? advocateTotals(adv) : null;
  const cliT = cli ? clientTotals(cli, now) : null;
  const tiers = q ? pullByTier(q) : null;
  const soT = so ? signedOffCounts(so, now) : null;

  // The split behind the two queue figures, read from the rows: a draft awaiting review is either
  // unclaimed (it is in the pull queue) or claimed and in review.
  const queueIds = new Set((q ?? []).map((r) => r.id));
  const unclaimed = dr ? dr.filter((r) => queueIds.has(r.id)).length : 0;
  const claimed = dr ? dr.length - unclaimed : 0;
  const lateCount = q ? q.filter((r) => overQueueLimit(r.queuedAt, now, effectiveLimit)).length : 0;
  const queueOldest = q ? oldest(q, (r) => r.queuedAt) : null;
  const newIssues = iss ? iss.filter((i) => i.status === "new").length : 0;
  const openIssues = iss ? openIssueCount(iss) : 0;

  async function changeStatus(issue: IssueRow, status: IssueStatus) {
    setSaveError(null);
    try {
      await setIssueStatus(issue.id, status, now);
      await load();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "The status was not changed.");
    }
  }

  const openIssue =
    iss && openIssueId ? (iss.find((i) => i.id === openIssueId) ?? null) : null;

  return (
    <div className="space-y-4">
      {titleBand(
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {data.mode === "sample" && (
            <span
              title="Sample data: every figure and row here is made up, and nothing is saved"
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-dashed border-ink/60 bg-surface px-3 py-0.5 text-meta font-medium text-ink"
            >
              <Icon name="description" size={18} />
              Mock
            </span>
          )}
          <p className="inline-flex items-center gap-1.5 whitespace-nowrap text-meta text-muted-fg" aria-live="polite">
            <Icon name="schedule" size={16} />
            Last refreshed {formatIst(data.fetchedAt, { dateless: true })}
          </p>
          <Button variant="outline" size="sm" className="min-h-9" onClick={() => void load()} disabled={refreshing}>
            {refreshing ? "Refreshing" : "Refresh"}
          </Button>
        </div>,
      )}

      {/* A slim note under the band: what the figures are, and the zone of every time. */}
      <p role="note" className="-mt-3 text-meta text-muted-fg">
        {data.mode === "sample"
          ? "Sample data: every figure and row here is made up, none of it is real, and no status change is saved. All times are IST."
          : "The backend has no admin routes yet, so nothing on this page can be read from it. Each part says what is needed. All times are IST."}
        {failed && <span className="ml-2 text-ink">The last refresh failed. Showing the earlier reading.</span>}
      </p>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" role="group" aria-label="Summary">
        <Tile
          label="Active advocates"
          value={advT ? `${advT.available} of ${advT.total}` : null}
          sub={advT ? "available now, of all empanelled" : undefined}
          onClick={() => go("advocates")}
        />
        <Tile
          label="Clients"
          value={cliT ? `${cliT.orgs} orgs` : null}
          sub={cliT ? `${cliT.users} users · ${cliT.activeOrgsThisMonth} active this month` : undefined}
          onClick={() => pick("clients")}
          active={list === "clients"}
        />
        <Tile
          label="Drafts awaiting review"
          value={dr ? String(dr.length) : null}
          sub={dr ? `${unclaimed} unclaimed in the pull queue + ${claimed} claimed, in review` : undefined}
          onClick={() => pick("drafts")}
          active={list === "drafts"}
        />
        <Tile
          label="Pull queue"
          value={q ? String(q.length) : null}
          sub={q ? (queueOldest ? `unclaimed only · oldest ${formatAge(ageMs(queueOldest, now))}` : "unclaimed only · nothing waiting") : undefined}
          badge={lateCount > 0 ? { tone: "blocked", text: `${lateCount} over ${effectiveLimit} h` } : null}
          onClick={() => go("pull-queue")}
        />
        <Tile
          label="Reviews in progress"
          value={rv ? String(rv.length) : null}
          sub={rv ? "claimed by an advocate" : undefined}
          onClick={() => pick("inReview")}
          active={list === "inReview"}
        />
        <Tile
          label="Signed off"
          value={soT ? String(soT.total) : null}
          sub={soT ? `today ${soT.today} · this week ${soT.week}` : undefined}
          onClick={() => pick("signedOff")}
          active={list === "signedOff"}
        />
        <Tile
          label="Open issues"
          value={iss ? String(openIssues) : null}
          sub={iss ? "reported by users, not resolved" : undefined}
          badge={newIssues > 0 ? { tone: "move", text: `${newIssues} new` } : null}
          onClick={() => go("issues")}
        />
        <Tile
          label="Stuck documents"
          value={stuckRows ? String(stuckRows.length) : null}
          sub={stuckRows ? "failed, or too long in AI review" : undefined}
          badge={stuckRows && stuckRows.length > 0 ? { tone: "blocked", text: "Needs a look" } : null}
          onClick={() => go("stuck")}
        />
      </div>

      {list && (
        <SectionShell
          id="list-behind"
          title={
            { clients: "Clients", drafts: "Drafts awaiting review", inReview: "Reviews in progress", signedOff: "Signed off" }[list]
          }
        >
          <ListBehind list={list} data={data} now={now} />
        </SectionShell>
      )}

      {/* Two columns from xl: the queue and what is stuck on the left, issues and activity on the right. */}
      <div className={cn("grid gap-5 xl:grid-cols-2", activityOpen ? "items-start" : "xl:items-stretch")}>
        <div className="flex min-w-0 flex-col gap-5">
          <SectionShell
            id="pull-queue"
            title="Pull queue"
            aside={
              data.queue.status === "ok" && queueSorted.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2 text-meta text-ink">
                  <label htmlFor="queue-limit">Highlight after</label>
                  <input
                    id="queue-limit"
                    inputMode="decimal"
                    value={limitText}
                    onChange={(e) => setLimitText(e.target.value)}
                    aria-invalid={limitHours === null}
                    className="h-9 w-16 rounded-control border border-line bg-surface px-3 text-meta focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  />
                  <span>hours</span>
                  {limitHours === null && (
                    <span className="text-muted-fg">Enter a number above 0. Using {DEFAULT_QUEUE_LIMIT_HOURS} h.</span>
                  )}
                </div>
              ) : undefined
            }
          >
            {data.queue.status === "missing" ? (
              <Missing need={data.queue.need} />
            ) : queueSorted.length === 0 ? (
              <Empty text="Nothing is waiting to be claimed." />
            ) : (
              <>
                {tiers && (
                  <p className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-2.5 text-meta text-muted-fg">
                    Unclaimed, by triage tier:
                    <Chip tone="quiet">Standard {tiers.standard}</Chip>
                    <Chip tone="quiet">Enhanced {tiers.enhanced}</Chip>
                    <Chip tone="quiet">Senior counsel {tiers.senior_counsel}</Chip>
                    {tiers.untriaged > 0 && <Chip tone="quiet">Not triaged {tiers.untriaged}</Chip>}
                  </p>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[32rem]">
                    <thead>
                      <tr className="border-b border-line">
                        <th className={TH}>Document</th>
                        <th className={TH}>Triage tier</th>
                        <th className={TH}>Time in queue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {queueSorted.map((r) => {
                        const late = overQueueLimit(r.queuedAt, now, effectiveLimit);
                        return (
                          <tr key={r.id} className={cn(late && "bg-blocked-tint")}>
                            <td className={TD}>
                              <span className="block font-semibold">{r.title}</span>
                              <span className="block text-label text-muted-fg">{r.contractType}</span>
                            </td>
                            <td className={TD}>{TIER_LABEL[r.tier ?? "untriaged"]}</td>
                            <td className={cn(TD, "whitespace-nowrap tabular-nums")}>
                              <span className="inline-flex items-center gap-2">
                                {formatAge(ageMs(r.queuedAt, now))}
                                {late && <Chip tone="blocked">Over {effectiveLimit} h</Chip>}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </SectionShell>

          <SectionShell id="stuck" title="Stuck documents" className={cn(!activityOpen && "flex-1")}>
            {data.stuck.status === "missing" ? (
              <Missing need={data.stuck.need} />
            ) : !stuckRows || stuckRows.length === 0 ? (
              <Empty text="No document is stuck." />
            ) : (
              <Rows>
                {stuckRows.map((r) => (
                  <li key={r.id} className={ROW}>
                    <Lead tone="blocked" icon="warning" />
                    <span className="min-w-0 flex-1">
                      <Link href={`/documents/${r.id}`} className={cn("link inline-flex min-h-6 items-center rounded-control font-semibold", ROW_FOCUS)}>
                        {r.title}
                      </Link>
                      <span className="block text-label text-muted-fg">{stuckReason(r, now)}</span>
                    </span>
                    <Chip tone={r.state === "failed" ? "blocked" : "move"}>{r.state === "failed" ? "Failed" : "In AI review"}</Chip>
                  </li>
                ))}
              </Rows>
            )}
          </SectionShell>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <SectionShell id="issues" title="User-reported issues" aside={iss ? <span className="text-meta font-medium text-ink">{openIssues} open</span> : undefined}>
            {data.issues.status === "missing" ? (
              <Missing need={data.issues.need} />
            ) : data.issues.data.length === 0 ? (
              <Empty text="No issues have been reported." />
            ) : (
              <div>
                <Rows>
                  {data.issues.data.map((i) => (
                    <li key={i.id}>
                      <button
                        type="button"
                        onClick={() => setOpenIssueId(i.id)}
                        aria-pressed={openIssueId === i.id}
                        className={cn(
                          ROW,
                          "w-full text-left transition-colors hover:bg-sand aria-pressed:bg-sand aria-pressed:shadow-[inset_3px_0_0_0_theme(colors.ink)]",
                          ROW_FOCUS,
                          "focus-visible:ring-inset",
                        )}
                      >
                        <Lead tone={ISSUE_TONE[i.status]} icon="flag" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-meta font-semibold text-ink">{i.summary}</span>
                          <span className="block text-label text-muted-fg">
                            {i.reportedBy} · {i.documentTitle ?? "No document"}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          <Chip tone={ISSUE_TONE[i.status]}>{STATUS_LABEL[i.status]}</Chip>
                          <span className="whitespace-nowrap text-label tabular-nums text-muted-fg">{istStamp(i.reportedAt)}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </Rows>
                <div aria-live="polite" className="border-t border-line">
                  {openIssue ? (
                    <div className="bg-sand px-5 py-4">
                      <p className="font-display text-h3 text-ink">{openIssue.summary}</p>
                      <p className="mt-2 text-meta text-ink">{openIssue.detail}</p>
                      <p className="mt-3 text-meta text-muted-fg">
                        {openIssue.reportedBy} · {istStamp(openIssue.reportedAt)}
                      </p>
                      {openIssue.documentId && (
                        <p className="mt-1 text-meta">
                          <Link href={`/documents/${openIssue.documentId}`} className={cn("link rounded-control", ROW_FOCUS)}>
                            {openIssue.documentTitle ?? "Open the document"}
                          </Link>
                        </p>
                      )}
                      <label htmlFor="issue-status" className="mt-4 block text-label font-medium text-muted-fg">
                        Status
                      </label>
                      <select
                        id="issue-status"
                        value={openIssue.status}
                        onChange={(e) => void changeStatus(openIssue, e.target.value as IssueStatus)}
                        className="mt-1 h-9 rounded-control border border-line bg-surface px-3 text-meta text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        {(Object.keys(STATUS_LABEL) as IssueStatus[]).map((s) => (
                          <option key={s} value={s}>
                            {STATUS_LABEL[s]}
                          </option>
                        ))}
                      </select>
                      {saveError && (
                        <p role="alert" className="mt-2 text-meta text-ink">
                          {saveError}
                        </p>
                      )}
                    </div>
                  ) : (
                    <Empty text="Choose an issue to read it and set its status." />
                  )}
                </div>
              </div>
            )}
          </SectionShell>

          <SectionShell
            id="activity"
            title="Recent activity"
            className={cn(!activityOpen && "flex-1")}
            aside={<span className="text-meta text-muted-fg">Times in IST</span>}
            collapse={
              data.activity.status === "ok"
                ? {
                    open: activityOpen,
                    onToggle: toggleActivity,
                    count: `${data.activity.data.length} ${data.activity.data.length === 1 ? "event" : "events"}`,
                  }
                : undefined
            }
          >
            {data.activity.status === "missing" ? (
              <Missing need={data.activity.need} />
            ) : data.activity.data.length === 0 ? (
              <Empty text="Nothing has happened yet." />
            ) : (
              <ActivityList rows={data.activity.data} now={now} open={activityOpen} onToggle={toggleActivity} />
            )}
          </SectionShell>
        </div>
      </div>

      <SectionShell id="advocates" title="Advocates">
        {data.advocates.status === "missing" ? (
          <Missing need={data.advocates.need} />
        ) : data.advocates.data.length === 0 ? (
          <Empty text="No advocates are empanelled." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem]">
              <thead>
                <tr className="border-b border-line">
                  <th className={TH}>Advocate</th>
                  <th className={TH}>Available</th>
                  <th className={cn(TH, "text-right")}>In progress</th>
                  <th className={cn(TH, "text-right")}>Completed</th>
                  <th className={cn(TH, "text-right")}>Average turnaround</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.advocates.data.map((a) => (
                  <tr key={a.id}>
                    <td className={cn(TD, "font-semibold")}>{a.name}</td>
                    <td className={TD}>
                      <Chip tone={a.available ? "done" : "quiet"}>{a.available ? "Available" : "Not available"}</Chip>
                    </td>
                    <td className={cn(TD, "text-right tabular-nums")}>{a.inProgress}</td>
                    <td className={cn(TD, "text-right tabular-nums")}>{a.completed}</td>
                    <td className={cn(TD, "text-right tabular-nums")}>
                      {a.averageTurnaroundHours === null ? (
                        <Dash reason="None yet: no completed reviews" />
                      ) : (
                        formatHours(a.averageTurnaroundHours)
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionShell>
    </div>
  );
}

function ListBehind({ list, data, now }: { list: ListKey; data: AdminOperations; now: Date }) {
  const section = data[list];
  if (section.status === "missing") return <Missing need={section.need} />;
  const rows: { id: string; primary: string; secondary: string }[] =
    list === "clients"
      ? data.clients.status === "ok"
        ? data.clients.data.map((c) => ({
            id: c.id,
            primary: c.name,
            secondary: `${c.users} ${c.users === 1 ? "user" : "users"} · ${c.lastActiveAt ? `active ${istStamp(c.lastActiveAt)}` : "no activity yet"}`,
          }))
        : []
      : list === "drafts"
        ? data.drafts.status === "ok"
          ? data.drafts.data.map((d) => ({ id: d.id, primary: d.title, secondary: `Waiting ${formatAge(ageMs(d.waitingSince, now))}` }))
          : []
        : list === "inReview"
          ? data.inReview.status === "ok"
            ? data.inReview.data.map((r) => ({ id: r.id, primary: r.title, secondary: `${r.advocateName} · claimed ${formatAge(ageMs(r.claimedAt, now))} ago` }))
            : []
          : data.signedOff.status === "ok"
            ? data.signedOff.data.map((s) => ({ id: s.id, primary: s.title, secondary: `${s.advocateName} · ${istStamp(s.signedOffAt)}` }))
            : [];
  if (rows.length === 0) return <Empty text="Nothing to list." />;
  return (
    <Rows>
      {rows.map((r) => (
        <li key={r.id} className={ROW}>
          <span className="min-w-0 flex-1">
            <span className="block text-meta font-semibold text-ink">{r.primary}</span>
            <span className="block text-label text-muted-fg">{r.secondary}</span>
          </span>
        </li>
      ))}
    </Rows>
  );
}

const ACTIVITY_LEAD: Record<"sign_off" | "new_client" | "new_issue", { tone: Tone; icon: React.ComponentProps<typeof Icon>["name"] }> = {
  sign_off: { tone: "done", icon: "check_circle" },
  new_issue: { tone: "move", icon: "flag" },
  new_client: { tone: "progress", icon: "person" },
};

const PEEK_EVENTS = 3;

/**
 * Recent activity, grouped by IST day. Each row: who (bold) and what, the document under it, and the time.
 * Shut, it is a peek: the latest few events with a soft fade and a button for the rest. The list is
 * always whole in the page; shut, the box is cut to the height of the peeked rows (animated), and
 * the rows beyond are invisible to the keyboard and screen readers.
 */
function ActivityList({ rows, now, open, onToggle }: { rows: ActivityRow[]; now: Date; open: boolean; onToggle: () => void }) {
  const groups: { label: string; rows: ActivityRow[] }[] = [];
  for (const r of rows) {
    const label = dayLabel(r.at, now);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.rows.push(r);
    else groups.push({ label, rows: [r] });
  }
  const peeking = rows.length > PEEK_EVENTS;
  const listRef = useRef<HTMLDivElement>(null);
  const [heights, setHeights] = useState<{ peek: number; full: number } | null>(null);
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const measure = () => {
      const items = el.querySelectorAll<HTMLElement>("li");
      const edge = items[Math.min(PEEK_EVENTS, items.length) - 1];
      setHeights({ peek: edge ? edge.offsetTop + edge.offsetHeight : el.scrollHeight, full: el.scrollHeight });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [rows]);

  const shut = peeking && !open;
  let seen = 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative min-h-0 flex-1">
        <div
          className="overflow-hidden transition-[max-height] duration-300 ease-out motion-reduce:transition-none"
          style={heights ? { maxHeight: shut ? heights.peek : heights.full } : undefined}
        >
          <div ref={listRef}>
            {groups.map((g) => (
              <div key={g.label}>
                <h3 className="border-b border-line bg-sand/60 px-5 py-1.5 text-label font-medium text-muted-fg">{g.label}</h3>
                <Rows>
                  {g.rows.map((a) => {
                    const lead = ACTIVITY_LEAD[a.kind];
                    const hidden = shut && seen++ >= PEEK_EVENTS;
                    if (!shut) seen++;
                    return (
                      <li key={a.id} className={cn(ROW, "transition-[visibility] duration-300", hidden && "invisible")}>
                        <Lead tone={lead.tone} icon={lead.icon} />
                        <span className="min-w-0 flex-1">
                          {a.actor && a.action ? (
                            <span className="block text-meta text-ink">
                              <span className="font-semibold">{a.actor}</span> {a.action}
                            </span>
                          ) : (
                            <span className="block text-meta text-ink">{a.text}</span>
                          )}
                          {a.subject && <span className="block truncate text-label text-muted-fg">{a.subject}</span>}
                        </span>
                        <span className="w-[4.75rem] shrink-0 whitespace-nowrap text-right text-meta tabular-nums text-muted-fg">
                          {formatIstTime(a.at)}
                        </span>
                      </li>
                    );
                  })}
                </Rows>
              </div>
            ))}
          </div>
        </div>
        {shut && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-surface to-transparent"
          />
        )}
      </div>
      {peeking && (
        <div className="border-t border-line px-5 py-2">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            aria-controls="activity-body"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-meta font-medium text-ink transition-colors hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {open ? `Show latest ${PEEK_EVENTS}` : `Show all ${rows.length}`}
            <Icon name={open ? "expand_less" : "expand_more"} size={18} />
          </button>
        </div>
      )}
    </div>
  );
}
