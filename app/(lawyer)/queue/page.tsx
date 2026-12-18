"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { differenceInCalendarDays, format } from "date-fns";
import { cn } from "@/lib/utils";
import { Icon } from "@/components/shared/icon";
import { TextLink } from "@/components/shared/text-link";
import { Tick } from "@/components/shared/tick";
import { toast } from "sonner";
import { ClaimDialog } from "@/components/domain/claim-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { StateLabel } from "@/components/document/state-label";
import { SeverityCounts, SeverityMark } from "@/components/document/severity";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  listDocuments,
  claimDocument,
  getQueuePriority,
} from "@/lib/api/documents";
import {
  declareConflictWithClient,
  getAdvocateProfile,
} from "@/lib/api/advocate";
import { planLabel } from "@/lib/config/plans";
import { ALL_TYPES, matchesQueueType, queueTypeOptions } from "@/lib/queueTypes";
import {
  partiesVisibleInQueue,
  queueSearchFields,
  upNextPartiesLine,
} from "@/lib/queueParties";
import { severityCounts, unsettledFindings } from "@/lib/findings";
import { greetingName, useAdvocate } from "@/lib/auth/identity";
import { backendDataEnabled } from "@/lib/api/source";
import { PIPELINE_LAYERS, type ContractDocument } from "@/lib/types";
import { DocumentTitle } from "@/components/shared/document-title";
import { PageHeader } from "@/components/shared/page-header";
import { notAvailableInBackend } from "@/lib/api/unavailable";

type LoadState = "loading" | "error" | "loaded";
type Filter = "open" | "mine" | "unclaimed" | "client" | "settled";
type Sort = "priority" | "oldest" | "findings";

/**
 * The review queue.
 *
 * A working table, not a list of headlines. Every row answers the same
 * questions in the same column, so an advocate can read down the page:
 * what is it, how much is left and how serious, does its evidence hold,
 * how long has it waited, who holds it, and what can I do about it now.
 *
 * Claiming is exclusive. The queue says so once, above the unclaimed
 * work, rather than leaving the button to imply it.
 */

function isSettled(doc: ContractDocument) {
  return doc.status === "settled" || doc.status === "executed";
}

function isMine(doc: ContractDocument, advocateId: string) {
  return advocateId !== "" && doc.advocate?.id === advocateId;
}

/** Answered requests waiting on the advocate: the client has moved. */
function clientAnswered(doc: ContractDocument) {
  return doc.findings.some(
    (f) => f.disposition === "pending" && f.changeRequest?.response,
  );
}

/** The order an advocate should meet the work in when nothing else is set. */
function rank(doc: ContractDocument, advocateId: string): number {
  if (isMine(doc, advocateId) && doc.status === "under_review") return 0;
  if (doc.status === "pending_review") return 1;
  if (doc.status === "revision") return 2;
  return 3;
}

const FILTERS: { value: Filter; label: string }[] = [
  { value: "open", label: "All open" },
  { value: "mine", label: "Claimed by you" },
  { value: "unclaimed", label: "Unclaimed" },
  { value: "client", label: "With client" },
  { value: "settled", label: "Settled by you" },
];

// Proportional, so the table uses the whole width it is given.
const COLUMNS =
  "lg:grid-cols-[minmax(0,2.4fr)_minmax(5rem,0.6fr)_minmax(8rem,0.9fr)_minmax(5rem,0.6fr)_minmax(12rem,1.3fr)_8rem]";

export default function QueuePage() {
  const advocate = useAdvocate();
  const displayName = advocate.name;
  const firstName = greetingName(displayName);
  const backendOn = backendDataEnabled();
  const router = useRouter();
  const [docs, setDocs] = useState<ContractDocument[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [errorMessage, setErrorMessage] = useState("");
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [available, setAvailable] = useState(true);
  const [claimTarget, setClaimTarget] = useState<ContractDocument | null>(null);
  const [declaredConflicts, setDeclaredConflicts] = useState<string[]>([]);
  const [filter, setFilter] = useState<Filter>("open");
  const [sort, setSort] = useState<Sort>("priority");
  const [typeChoice, setTypeChoice] = useState<string>(ALL_TYPES);
  const [query, setQuery] = useState("");
  // Which of the actionable documents "Up next" is showing.
  const [pick, setPick] = useState(0);

  const load = useCallback(async () => {
    setState("loading");
    try {
      // Unscoped on purpose: an advocate must see documents from every
      // client company, unlike the client queue.
      const [result, profile] = await Promise.all([
        listDocuments(),
        // The backend checks a claim itself; there is no availability or declared list to read yet.
        notAvailableInBackend()
          ? Promise.resolve({
              available: true,
              declaredConflicts: [] as string[],
            })
          : getAdvocateProfile(),
      ]);
      setDocs(result);
      setAvailable(profile.available);
      setDeclaredConflicts(profile.declaredConflicts);
      setState("loaded");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not load the queue.",
      );
      setState("error");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Another advocate's claimed work is theirs, and nothing still in the
  // first pass is reviewable yet.
  const visible = useMemo(
    () =>
      docs.filter((d) => {
        if (d.status === "draft" || d.status === "analysing") return false;
        if (d.advocate && !isMine(d, advocate.id)) return false;
        return true;
      }),
    [docs, advocate.id],
  );

  // The types in the queue, counted before any type is chosen, so the list does not shrink to the one picked.
  const typeOptions = useMemo(() => queueTypeOptions(visible), [visible]);
  // A choice whose type has left the queue (after a reload, say) reads as every type.
  const chosenType = typeOptions.some((o) => o.key === typeChoice) ? typeChoice : ALL_TYPES;
  const scoped = useMemo(() => visible.filter((d) => matchesQueueType(d, chosenType)), [visible, chosenType]);

  const buckets = useMemo(() => {
    const open = scoped.filter((d) => !isSettled(d));
    const result: Record<Filter, ContractDocument[]> = {
      open,
      mine: open.filter(
        (d) => isMine(d, advocate.id) && d.status === "under_review",
      ),
      unclaimed: open.filter((d) => d.status === "pending_review"),
      client: open.filter((d) => d.status === "revision"),
      settled: scoped.filter(isSettled),
    };
    return result;
  }, [scoped, advocate.id]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matched = buckets[filter].filter(
      (d) =>
        !q ||
        // An unclaimed document's parties are not shown, so they are not searchable either.
        queueSearchFields(d).some((s) => s.toLowerCase().includes(q)),
    );
    const age = (d: ContractDocument) => new Date(d.createdAt).getTime();
    return [...matched].sort((a, b) => {
      if (sort === "oldest") return age(a) - age(b);
      if (sort === "findings") {
        return unsettledFindings(b).length - unsettledFindings(a).length;
      }
      // Priority: what is already in hand, then the plan (dearest first),
      // then age, so nothing is starved.
      return (
        rank(a, advocate.id) - rank(b, advocate.id) ||
        getQueuePriority(a) - getQueuePriority(b) ||
        age(a) - age(b)
      );
    });
  }, [buckets, filter, query, sort, advocate.id]);

  // Claim asks for the conflict declaration first, here as on the review page.
  function claim(id: string) {
    setClaimTarget(docs.find((d) => d.id === id) ?? null);
  }

  async function confirmClaim() {
    if (!claimTarget) return;
    const id = claimTarget.id;
    setClaimingId(id);
    try {
      await claimDocument(id, advocate, { noConflictWithEitherParty: true });
      setClaimTarget(null);
      router.push(`/review/${id}`);
    } catch (err) {
      // A refused claim is said as a message; the queue itself is fine and
      // is not replaced by an error screen.
      setClaimTarget(null);
      toast.error(
        err instanceof Error ? err.message : "Could not claim this document.",
      );
    } finally {
      setClaimingId(null);
    }
  }

  async function declareConflict() {
    if (!claimTarget) return;
    const { id, clientName } = claimTarget;
    setClaimingId(id);
    try {
      await declareConflictWithClient(id);
      setClaimTarget(null);
      toast.success(
        `Conflict recorded with ${clientName}. Their documents are hidden from your queue.`,
      );
      await load();
    } catch (err) {
      setClaimTarget(null);
      toast.error(
        err instanceof Error ? err.message : "Could not record the conflict.",
      );
    } finally {
      setClaimingId(null);
    }
  }

  if (state === "loading") {
    return (
      <div className="w-full">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="mt-3 h-10 w-72" />
        <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28 rounded-card" />
          ))}
        </div>
        <Skeleton className="mt-10 h-11 w-full max-w-3xl rounded-full" />
        <div className="mt-6 space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20 w-full rounded-card" />
          ))}
        </div>
      </div>
    );
  }

  if (state === "error") {
    return <ErrorState message={errorMessage} onRetry={load} />;
  }

  const openFindings = buckets.open.flatMap((d) => unsettledFindings(d));
  const undecided = openFindings.length;
  const oldest = buckets.open.reduce(
    (max, d) =>
      Math.max(
        max,
        differenceInCalendarDays(new Date(), new Date(d.createdAt)),
      ),
    0,
  );

  // What the advocate can act on now, in queue order: work in hand,
  // then unclaimed work, then documents the client has answered. A
  // document waiting on the client is not a move for the advocate.
  const candidates = [...buckets.open]
    .filter((d) => d.status !== "revision" || clientAnswered(d))
    .sort(
      (a, b) =>
        rank(a, advocate.id) - rank(b, advocate.id) ||
        getQueuePriority(a) - getQueuePriority(b) ||
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
  const upNext =
    candidates.length > 0 ? candidates[pick % candidates.length] : null;

  function show(next: Filter) {
    setFilter(next);
    setQuery("");
    document.getElementById("queue-table")?.scrollIntoView({ block: "start" });
  }

  function actionFor(doc: ContractDocument, size: "sm" | "lg" = "sm") {
    if (doc.status === "pending_review") {
      return (
        <Button
          size={size}
          disabled={!available || claimingId === doc.id}
          onClick={() => claim(doc.id)}
        >
          {claimingId === doc.id ? "Claiming" : "Claim"}
        </Button>
      );
    }
    if (isSettled(doc)) {
      return (
        <Button asChild size={size} variant="ghost">
          <Link href={`/review/${doc.id}`}>Read</Link>
        </Button>
      );
    }
    return (
      <Button
        asChild
        size={size}
        variant={doc.status === "revision" ? "outline" : "default"}
      >
        <Link href={`/review/${doc.id}`}>
          {doc.status === "revision" ? "Open" : "Continue"}
        </Link>
      </Button>
    );
  }

  return (
    <div className="w-full">
      <DocumentTitle title="Queue" />
      <PageHeader
        eyebrow={
          <>
            {displayName}
            {!backendOn && (
              <>
                <span className="mx-1.5 text-muted-fg/50">·</span>
                <span className="font-mono">{advocate.bar}</span>
              </>
            )}
          </>
        }
        title={
          <>
            {greeting()}, {firstName}
          </>
        }
        description={
          buckets.unclaimed.length > 0
            ? `${buckets.unclaimed.length} ${buckets.unclaimed.length === 1 ? "document is" : "documents are"} waiting for an advocate. Oldest open document: ${oldest} ${oldest === 1 ? "day" : "days"}.`
            : buckets.mine.length > 0
              ? `${buckets.mine.length} ${buckets.mine.length === 1 ? "review is" : "reviews are"} in your hands.`
              : "The queue is clear."
        }
        actions={
          <Link
            href="/profile"
            className={cn(
              "inline-flex items-center gap-2 rounded-full px-4 py-2 text-meta transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
              available
                ? "bg-sand text-ink hover:bg-sand/70"
                : "bg-sand text-muted hover:bg-sand/70",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "h-2 w-2 rounded-full",
                available ? "bg-done" : "bg-muted",
              )}
            />
            {available
              ? "Available for new claims"
              : "Unavailable for new claims"}
            <Icon name="chevron_right" size={18} className="text-muted-fg" />
          </Link>
        }
      />

      {!available && (
        <p className="mt-6 border-l-2 border-muted pl-3 text-meta text-ink">
          You are marked unavailable, so you cannot claim new documents.{" "}
          <TextLink href="/profile">Change this in your profile</TextLink>.
        </p>
      )}

      {/* The shape of the queue in three equal figures, then the next move
          in full width. */}
      <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Figure
          label="Open documents"
          value={buckets.open.length}
          note={
            buckets.open.length > 0
              ? `Oldest: ${oldest} ${oldest === 1 ? "day" : "days"}`
              : "Nothing open"
          }
          onSelect={() => show("open")}
        />
        <Figure
          label="Unclaimed"
          value={buckets.unclaimed.length}
          note="Senior and enhanced first"
          onSelect={() => show("unclaimed")}
        />
        <Figure
          label="Undecided findings"
          value={undecided}
          note={
            undecided > 0 ? (
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <SeverityCounts
                  labelled
                  counts={severityCounts(openFindings)}
                />
                <span className="whitespace-nowrap">across open documents</span>
              </span>
            ) : (
              "Every finding decided"
            )
          }
          onSelect={() => show("open")}
        />
      </dl>

      <div className="mt-3">
        <UpNext
          doc={upNext}
          position={candidates.length > 0 ? (pick % candidates.length) + 1 : 0}
          total={candidates.length}
          onSkip={() => setPick((p) => p + 1)}
          action={upNext ? actionFor(upNext, "lg") : null}
        />
      </div>

      {/* The working table takes the full width; the reading of the
          queue sits beneath it in three even columns. */}
      <div id="queue-table" className="mt-6 min-w-0 scroll-mt-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label="Filter the queue"
            className="flex flex-wrap gap-1"
          >
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                aria-pressed={filter === f.value}
                onClick={() => setFilter(f.value)}
                className={cn(
                  "inline-flex h-10 items-center gap-2 rounded-full px-4 text-meta transition-colors",
                  "focus-visible:outline-none focus-visible:border-accent focus-visible:ring-1 focus-visible:ring-accent",
                  filter === f.value
                    ? "bg-ink text-paper"
                    : "text-muted-fg hover:bg-parchment hover:text-ink",
                )}
              >
                {f.label}
                <span
                  className={cn(
                    "font-mono text-label tabular-nums",
                    filter === f.value ? "text-paper/70" : "text-muted-fg",
                  )}
                >
                  {buckets[f.value].length}
                </span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
            <label className="relative flex min-w-[14rem] flex-1 items-center sm:max-w-md">
              <span className="sr-only">Search the queue</span>
              <Icon
                name="search"
                size={18}
                className="pointer-events-none absolute left-4 text-muted-fg"
              />
              <input
                type="search"
                aria-label="Search the queue"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search the queue"
                className="h-11 w-full rounded-full border border-line bg-paper pl-11 pr-4 text-meta text-ink placeholder:text-muted-fg focus-visible:outline-none focus-visible:border-accent focus-visible:ring-1 focus-visible:ring-accent"
              />
            </label>
            {typeOptions.length > 1 && (
              <Select value={chosenType} onValueChange={setTypeChoice}>
                <SelectTrigger
                  className="h-11 w-[13rem] rounded-full px-4 text-meta"
                  aria-label="Filter the queue by contract type"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_TYPES}>All contract types</SelectItem>
                  {typeOptions.map((o) => (
                    <SelectItem key={o.key} value={o.key}>
                      {o.label} ({o.count})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
              <SelectTrigger
                className="h-11 w-[12rem] rounded-full px-4 text-meta"
                aria-label="Sort the queue"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="priority">Sort: priority</SelectItem>
                <SelectItem value="oldest">Sort: oldest first</SelectItem>
                <SelectItem value="findings">Sort: most findings</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {filter === "unclaimed" && rows.length > 0 && (
          <p className="mt-4 text-meta text-muted-fg">
            Claiming assigns a document to you alone. Premium and Business plan
            work is offered first, then the longest waiting.
          </p>
        )}

        {rows.length === 0 ? (
          <div className="mt-6 max-w-xl">
            <EmptyState {...emptyCopy(filter, query)} />
          </div>
        ) : (
          <div role="table" aria-label="Documents" className="mt-6 space-y-2">
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-meta text-muted-fg">
              <span>Undecided findings by severity</span>
              <SeverityMark
                severity="critical"
                className="text-meta font-normal"
              />
              <SeverityMark severity="high" className="text-meta font-normal" />
              <SeverityMark
                severity="medium"
                className="text-meta font-normal"
              />
              <SeverityMark severity="low" className="text-meta font-normal" />
            </p>
            <div
              role="row"
              className={cn(
                "hidden gap-x-6 px-6 pb-1 pt-2 text-label text-muted-fg lg:grid",
                COLUMNS,
              )}
            >
              <span role="columnheader">Document</span>
              <span role="columnheader">Plan</span>
              <span role="columnheader">Undecided</span>
              <span role="columnheader">Waiting</span>
              <span role="columnheader">State</span>
              <span role="columnheader" className="text-right">
                Action
              </span>
            </div>

            {rows.map((doc) => (
              <QueueRow key={doc.id} doc={doc} action={actionFor(doc)} />
            ))}
          </div>
        )}
      </div>

      <div className="mt-10 grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
        <YourDesk
          mine={buckets.mine}
          client={buckets.client}
          answered={buckets.open.filter(clientAnswered)}
          onShow={show}
        />
        <PlanMix docs={buckets.open} />
        <SignedOffByYou docs={buckets.settled} onShow={() => show("settled")} />
      </div>

      <ClaimDialog
        doc={claimTarget}
        declaredConflicts={declaredConflicts}
        open={claimTarget !== null}
        onOpenChange={(next) => {
          if (!next) setClaimTarget(null);
        }}
        onConfirm={confirmClaim}
        onDeclareConflict={backendOn ? declareConflict : undefined}
        claiming={claimingId !== null}
      />
    </div>
  );
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/** A figure that is also the way to the rows behind it. */
function Figure({
  label,
  value,
  note,
  onSelect,
}: {
  label: string;
  value: number;
  note: React.ReactNode;
  onSelect: () => void;
}) {
  return (
    <div className="group relative flex flex-col gap-2 rounded-card bg-parchment p-6 transition-colors hover:bg-parchment/70">
      <dt className="flex items-center justify-between gap-2 text-meta font-medium text-ink">
        <button
          type="button"
          onClick={onSelect}
          className="text-left after:absolute after:inset-0 after:rounded-card after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-accent"
        >
          {label}
        </button>
        <Icon
          name="arrow_forward"
          size={18}
          className="text-muted-fg opacity-0 transition-opacity group-hover:opacity-100 motion-reduce:transition-none"
        />
      </dt>
      <dd className="flex flex-1 flex-col">
        <span className="block font-mono text-h2 leading-none tabular-nums text-ink">
          {value}
        </span>
        <span className="mt-2 block text-meta text-muted-fg">{note}</span>
      </dd>
    </div>
  );
}

/**
 * The next move, in full: the document the queue would put in front of
 * the advocate, what the first pass raised in it, and the one action
 * that moves it. The findings are shown with their clause and the check
 * that raised them; their sources are a click away inside the review.
 */
function UpNext({
  doc,
  position,
  total,
  onSkip,
  action,
}: {
  doc: ContractDocument | null;
  position: number;
  total: number;
  onSkip: () => void;
  action: React.ReactNode;
}) {
  if (!doc) {
    return (
      <section className="flex flex-col justify-between gap-8 rounded-modal bg-parchment p-6 md:p-8">
        <p className="text-meta font-medium text-ink">Up next</p>
        <div>
          <p className="font-display text-h2 text-ink">
            Nothing needs you right now.
          </p>
          <p className="mt-2 max-w-lg text-meta text-muted-fg">
            Documents arrive once the first pass completes. Work waiting on a
            client comes back here when they answer.
          </p>
        </div>
      </section>
    );
  }

  const pending = unsettledFindings(doc);
  const days = differenceInCalendarDays(new Date(), new Date(doc.createdAt));
  const shown = pending.slice(0, 3);
  // Before a claim the queue shows metadata only. The text, the findings and a link to the review
  // open only after the advocate has declared no conflict and claimed it.
  const unclaimed = !partiesVisibleInQueue(doc);
  const partiesLine = upNextPartiesLine(doc);
  const why =
    doc.status === "pending_review"
      ? `Unclaimed · ${planLabel(doc.plan)} plan`
      : clientAnswered(doc)
        ? "Client responded"
        : "Claimed by you";

  return (
    <section
      aria-label="Up next"
      className="flex flex-col gap-4 rounded-modal bg-parchment p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-meta font-medium text-ink">
          Up next
          {total > 1 && (
            <span className="font-normal text-muted-fg tabular-nums">
              <span className="mx-1.5 text-muted-fg/50">·</span>
              {position === 1
                ? "First in queue order"
                : `${position} of ${total} in queue order`}
            </span>
          )}
          <span className="mx-1.5 text-muted-fg/50">·</span>
          <span className="font-normal capitalize text-muted-fg">{why}</span>
        </p>
        {total > 1 && (
          <button
            type="button"
            onClick={onSkip}
            className="inline-flex h-9 items-center gap-1 rounded-full bg-paper px-4 text-meta text-ink transition-colors hover:bg-paper/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Show next
            <Icon name="chevron_right" size={16} />
          </button>
        )}
      </div>

      <div className="min-w-0">
        {unclaimed ? (
          <p className="font-display text-h2 text-ink">{doc.title}</p>
        ) : (
          <Link
            href={`/review/${doc.id}`}
            className="font-display text-h2 text-ink hover:text-brand"
          >
            {doc.title}
          </Link>
        )}
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-muted-fg">
          {partiesLine && (
            <>
              <span>{partiesLine}</span>
              <span
                aria-hidden
                className="h-1 w-1 rounded-full bg-muted-fg/40"
              />
              <span>Executed in {doc.stateOfExecution}</span>
              <span
                aria-hidden
                className="h-1 w-1 rounded-full bg-muted-fg/40"
              />
            </>
          )}
          <span className="font-mono tabular-nums">
            Waiting {days} {days === 1 ? "day" : "days"}
          </span>
        </p>
      </div>

      {unclaimed ? (
        <p className="rounded-card bg-paper p-4 text-meta text-muted-fg">
          The text and the findings open once you claim this document.
        </p>
      ) : shown.length > 0 ? (
        <ul className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(18rem,1fr))]">
          {shown.map((finding) => (
            <li
              key={finding.findingId}
              className="flex min-w-0 flex-col rounded-card bg-paper p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <SeverityMark severity={finding.severity} />
                <span className="font-mono text-meta text-muted-fg">
                  {finding.clauseReference}
                </span>
              </div>
              <p className="mt-2 line-clamp-3 text-meta text-ink">
                {finding.description}
              </p>
              <p className="mt-auto truncate pt-3 text-meta text-muted-fg">
                {finding.source === "advocate"
                  ? "Added by advocate"
                  : PIPELINE_LAYERS[finding.layer].name}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-card bg-paper p-4 text-meta text-muted-fg">
          The first pass raised no findings. The review is a read of the text
          and the sign-off.
        </p>
      )}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-4 pt-2">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-meta">
          <span className="font-medium text-ink">
            {pending.length} undecided{" "}
            {pending.length === 1 ? "finding" : "findings"}
            {pending.length > shown.length &&
              ` · ${pending.length - shown.length} more inside`}
          </span>
        </p>
        <div className="flex items-center gap-2">{action}</div>
      </div>
    </section>
  );
}

function SidePanel({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-card bg-parchment p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-body font-medium text-ink">{title}</h2>
        {aside}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** The work in the advocate's hands, split by whose move it is. */
function YourDesk({
  mine,
  client,
  answered,
  onShow,
}: {
  mine: ContractDocument[];
  client: ContractDocument[];
  answered: ContractDocument[];
  onShow: (filter: Filter) => void;
}) {
  const lines: {
    label: string;
    value: number;
    note: string;
    filter: Filter;
  }[] = [
    {
      label: "Reviews in hand",
      value: mine.length,
      note: "Claimed by you",
      filter: "mine",
    },
    {
      label: "Client responded",
      value: answered.length,
      note: "Ready for your decision",
      filter: "open",
    },
    {
      label: "Waiting on a client",
      value: client.length,
      note: "Back here when they answer",
      filter: "client",
    },
  ];

  return (
    <SidePanel title="Your desk">
      <ul className="space-y-2">
        {lines.map((line) => (
          <li key={line.label}>
            <button
              type="button"
              onClick={() => onShow(line.filter)}
              className="group flex w-full items-center gap-4 rounded-control bg-paper px-4 py-2.5 text-left transition-colors hover:bg-paper/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span className="w-8 shrink-0 text-right font-mono text-h3 tabular-nums text-ink">
                {line.value}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-meta text-ink">{line.label}</span>
                <span className="block truncate text-meta text-muted-fg">
                  {line.note}
                </span>
              </span>
              <Icon
                name="chevron_right"
                size={18}
                className="text-muted-fg transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
              />
            </button>
          </li>
        ))}
      </ul>
    </SidePanel>
  );
}

// Freemium never reaches the queue, so it has no bar.
const PLAN_BARS: { plan: ContractDocument["plan"]; label: string }[] = [
  { plan: "premium", label: "Premium" },
  { plan: "business", label: "Business" },
  { plan: "standard", label: "Standard" },
];

/**
 * Open work by plan, and the findings in it by severity: the shape of the
 * queue, read in a glance. The plan is what the queue orders by, so the
 * bars run in the order the work is offered.
 */
function PlanMix({ docs }: { docs: ContractDocument[] }) {
  const counts = PLAN_BARS.map((t) => ({
    ...t,
    n: docs.filter((d) => d.plan === t.plan).length,
  }));
  // Against all open work, so one of two reads as half and none as empty.
  const max = Math.max(1, docs.length);
  const findings = severityCounts(docs.flatMap((d) => unsettledFindings(d)));
  const severities: {
    key: keyof typeof findings;
    label: string;
    fill: string;
  }[] = [
    { key: "critical", label: "Critical", fill: "bg-ink" },
    { key: "high", label: "High", fill: "bg-flagged" },
    { key: "medium", label: "Medium", fill: "bg-blocked/50" },
    { key: "low", label: "Low", fill: "bg-muted-fg" },
  ];
  const maxFinding = Math.max(
    1,
    findings.critical + findings.high + findings.medium + findings.low,
  );

  return (
    <SidePanel title="Shape of the queue">
      <p className="text-meta text-muted-fg">
        Open work by plan, in the order it is offered
      </p>
      <ul className="mt-2 space-y-2">
        {counts.map((c) => (
          <li
            key={c.plan}
            className="grid grid-cols-[6.5rem_minmax(0,1fr)_1.5rem] items-center gap-3"
          >
            <span className="text-meta text-ink">{c.label}</span>
            <span className="h-2 overflow-hidden rounded-full bg-paper">
              <span
                className="block h-full rounded-full bg-ink"
                style={{ width: `${(c.n / max) * 100}%` }}
              />
            </span>
            <span className="text-right font-mono text-meta tabular-nums text-ink">
              {c.n}
            </span>
          </li>
        ))}
      </ul>

      <p className="mt-4 text-meta text-muted-fg">
        Undecided findings by severity
      </p>
      <ul className="mt-2 space-y-2">
        {severities.map((s) => (
          <li
            key={s.key}
            className="grid grid-cols-[6.5rem_minmax(0,1fr)_1.5rem] items-center gap-3"
          >
            <SeverityMark severity={s.key} className="text-meta font-normal" />
            <span className="h-2 overflow-hidden rounded-full bg-paper">
              <span
                className={cn("block h-full rounded-full", s.fill)}
                style={{ width: `${(findings[s.key] / maxFinding) * 100}%` }}
              />
            </span>
            <span className="text-right font-mono text-meta tabular-nums text-ink">
              {findings[s.key]}
            </span>
          </li>
        ))}
      </ul>
    </SidePanel>
  );
}

/** The advocate's own record: what they have signed off. */
function SignedOffByYou({
  docs,
  onShow,
}: {
  docs: ContractDocument[];
  onShow: () => void;
}) {
  const recent = [...docs]
    .sort(
      (a, b) =>
        new Date(b.settledAt ?? 0).getTime() -
        new Date(a.settledAt ?? 0).getTime(),
    )
    .slice(0, 5);

  return (
    <SidePanel
      title="Signed off by you"
      aside={
        docs.length > 0 ? (
          <button
            type="button"
            onClick={onShow}
            className="link inline-flex min-h-8 items-center text-label"
          >
            All {docs.length}
          </button>
        ) : null
      }
    >
      {recent.length === 0 ? (
        <p className="text-meta text-muted-fg">
          Nothing yet. Every document you sign off is kept here, with your
          enrolment number on the record.
        </p>
      ) : (
        <ul className="space-y-2">
          {recent.map((doc) => (
            <li key={doc.id}>
              <Link
                href={`/review/${doc.id}`}
                className="flex items-center gap-3 rounded-control bg-paper px-4 py-3 transition-colors hover:bg-paper/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Tick state="done" size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-meta text-ink">
                    {doc.title}
                  </span>
                  <span className="block truncate text-meta text-muted-fg">
                    {doc.settledAt
                      ? `Signed off ${format(new Date(doc.settledAt), "d MMM yyyy")}`
                      : "Signed off"}
                  </span>
                </span>
                <span className="shrink-0 text-meta text-muted-fg">
                  View document
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </SidePanel>
  );
}

function emptyCopy(
  filter: Filter,
  query: string,
): { title: string; description: string } {
  if (query.trim()) {
    return {
      title: `Nothing matches “${query.trim()}”.`,
      description:
        "Search looks at the document title, and at both parties once a document is claimed.",
    };
  }
  switch (filter) {
    case "mine":
      return {
        title: "Nothing is claimed by you.",
        description:
          "Claim a document from the unclaimed list to start a review.",
      };
    case "unclaimed":
      return {
        title: "The desk is clear.",
        description: "Documents arrive here once the first pass completes.",
      };
    case "client":
      return {
        title: "Nothing is waiting on a client.",
        description:
          "When you request a change, the document waits here until the client answers.",
      };
    case "settled":
      return {
        title: "You have not signed anything off yet.",
        description: "Documents you sign off are kept here as a record.",
      };
    default:
      return {
        title: "Nothing is awaiting review.",
        description: "Documents arrive here once the first pass completes.",
      };
  }
}

function QueueRow({
  doc,
  action,
}: {
  doc: ContractDocument;
  action: React.ReactNode;
}) {
  const pending = unsettledFindings(doc);
  const days = differenceInCalendarDays(new Date(), new Date(doc.createdAt));
  const answered = clientAnswered(doc);
  // Only said when it adds to the state label beside it.
  const holder = !doc.advocate
    ? null
    : doc.status === "revision"
      ? "Waiting on the client"
      : isSettled(doc)
        ? "Signed off by you"
        : answered
          ? "Client responded"
          : "Claimed by you";

  return (
    <div
      role="row"
      className={cn(
        "grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-3 rounded-card bg-parchment/50 px-6 py-4 transition-colors hover:bg-parchment lg:items-center",
        COLUMNS,
      )}
    >
      <div role="cell" className="min-w-0">
        {doc.status === "pending_review" ? (
          <p className="line-clamp-2 font-display text-h3 text-ink">
            {doc.title}
          </p>
        ) : (
          <Link
            href={`/review/${doc.id}`}
            className="line-clamp-2 font-display text-h3 text-ink hover:text-brand"
          >
            {doc.title}
          </Link>
        )}
        <p className="mt-0.5 truncate text-meta text-muted-fg">
          {partiesVisibleInQueue(doc) && doc.clientName}
          <span className="lg:hidden">
            {partiesVisibleInQueue(doc) && (
              <span className="mx-1.5 text-muted-fg/50">·</span>
            )}
            {planLabel(doc.plan)}
            <span className="mx-1.5 text-muted-fg/50">·</span>
            waiting {days} {days === 1 ? "day" : "days"}
          </span>
        </p>
      </div>

      <div role="cell" className="hidden text-meta text-ink lg:block">
        {planLabel(doc.plan)}
      </div>

      <div
        role="cell"
        className="col-span-2 flex items-center gap-3 lg:col-span-1"
      >
        {pending.length > 0 ? (
          <SeverityCounts counts={severityCounts(pending)} />
        ) : (
          <span className="text-label text-muted-fg">None</span>
        )}
      </div>

      <div
        role="cell"
        className="hidden font-mono text-meta tabular-nums text-ink lg:block"
      >
        {days} {days === 1 ? "day" : "days"}
      </div>

      <div
        role="cell"
        className="col-span-2 flex flex-wrap items-center gap-x-2 gap-y-1 lg:col-span-1"
      >
        <StateLabel state={doc.status} forAdvocate />
        {holder && (
          <span
            className={cn(
              "text-label",
              answered ? "text-ink" : "text-muted-fg",
            )}
          >
            {holder}
          </span>
        )}
      </div>

      <div
        role="cell"
        className="col-start-2 row-start-1 justify-self-end lg:col-auto lg:row-auto"
      >
        {action}
      </div>
    </div>
  );
}
