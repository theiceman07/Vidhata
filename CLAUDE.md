# Vidhataa Web

AI-drafted, advocate-settled contracts for Indian startups and MSMEs.
Frontend only. No backend exists yet.

## Product in one paragraph
A client describes a deal. AI drafts a contract from a curated clause
corpus. A seven-layer detection pipeline checks it against Indian
statute. An empanelled advocate adjudicates every finding and signs
off. The client gets the settled document plus an execution checklist
(stamping, registration, e-signature validity).

## Non-negotiables
- Never call fetch in a component. Use lib/api/* only.
- A finding carries one citation, a string as the backend writes it. The
  UI shows it and never claims it was verified: that is the citation gate,
  layer 5 of the pipeline, and the backend sends no verified field.
- No document reaches a client without a recorded advocate sign-off, except a
  Freemium AI draft (owner's call, 25 Nov 2026): status ai_draft, the first
  pass's draft and findings handed back with no advocate, marked "AI draft ·
  not reviewed or signed off by an advocate" everywhere it shows. It has no
  sign-off, so no agent, summary, checklist or delivery.
- The chat agent explains the settled document. It never gives advice.
- Never invent statute text, section numbers or case names. Use the
  fixtures in lib/mock. If a fixture is missing, ask.

## Conventions
- Next.js 15 App Router (params and searchParams are promises in server
  components), TypeScript strict, Tailwind, shadcn/ui.
- Server Components by default. "use client" only for interactivity.
- Domain components live in components/domain and are the only place
  Vidhataa vocabulary appears in JSX.
- Types come from lib/types.ts. Do not redeclare shapes inline.
- Tailwind tokens only (bg-paper, text-ink, border-line). No raw hex.
- Every list view needs loading, empty and error states.
- Icons come from Google Material Symbols Outlined through
  components/shared/icon.tsx. The font is subset to ICON_NAMES, so a new
  icon means adding its name there. No other icon library.
- Both portals share components/shared/app-shell.tsx. There is no role
  switch anywhere in the product, the identity menu included. The preview
  enters each portal through "Use the preview workspace" on its sign-in
  page.
- The wordmark lives in components/shared/brand-logo.tsx (BrandLogo). The
  rail shows the whole word; there is no single-letter mark.
- body is a flex column. A container that centres itself with mx-auto is
  shrink-to-fit there, so it also needs w-full (app/layout.tsx holds the
  rule that does this globally, on an inner column rather than body:
  Radix menus, popovers and tooltips mount into body, and a full-width
  wrapper throws them to the left edge).
- Use cn() from lib/utils for class merging. It is configured to know the
  named font sizes (text-label, text-meta and the rest); a plain
  tailwind-merge drops them when they sit beside a colour class. A new
  named size goes in both tailwind.config.ts and lib/utils.ts.
- text-label (12px) is the size for section labels, metadata and state
  text in the product.

## Vocabulary (use these exact words in UI copy)
- advocate, not lawyer, in client-facing copy
- finding, not issue or error
- settled, not finalised
- sign-off, not approval
- execution checklist, not next steps

## Brand
Brand Board V2.0 (22 Sep 2026). This supersedes the earlier warm rust
palette and Cormorant Infant / Outfit pairing. Do not reintroduce them.

- Product name: Vidhataa. "AI drafts. Advocates decide."
- Design board "Before, and a safe After" (v1 conservative) supersedes the
  one-accent monotone look. Colour carries meaning, one colour per meaning:
  green is done or brand, blue is in progress (advocate-side work),
  marigold is "your move" (the client has something to do), vermilion is
  blocked or a finding. Amber appears only when the client has something to
  do. State is never signalled by colour alone: StateLabel (lib/tone.ts maps
  state to tone) is a tinted chip plus an icon plus text.
- Palette: paper (page) #FBF9F4, surface #FFFFFF, sand (panels) #F2EEE5,
  line #E4DED1, ink #14211C, muted #4F5B55, brand #0F5C45 (hover brand-deep
  #0B4A37, brand-tint #E2F0E8), done #1B7F5A (text #146B4D, done-tint
  #E3F4EB), progress #1F5E99 (progress-tint #E6EFF9), move marigold #F2A71B
  (move-text #7A4E00, move-tint #FDF1D6), blocked #B63A2B (blocked-tint
  #FBE7E3), night #0E1F1A with mint #5FC79A for ticks on night. Tokens only,
  never raw hex in a component. The tokens are measured by a contrast test.
- Links are brand colour with an underline at rest (.link / TextLink),
  thicker on hover, with a focus ring. Brand green on body text is only
  2.1:1, so colour alone never marks a link. No hover-only underlines.
- Done is a green tick: a filled green circle with a white check, in the
  stepper and in every checklist and list. The current step is a blue ring
  with a dot; later steps are muted outlines.
- Board V3 (23 Sep 2026), reference 7shifts.com. The wordmark is the
  word "Vidhataa" in Apfel Grotezk (font-wordmark, self-hosted in
  app/fonts), with no symbol. Brygada 1918 (font-display and
  font-clause): headlines and contract text. Hanken Grotesk (font-sans):
  everything else. There is no monospace voice; font-mono renders the
  grotesk with tabular figures. Do not bring back Newsreader, Inter, IBM
  Plex Mono, Archivo Narrow, uppercase mono eyebrows or datelines like
  "Vidhataa · New Delhi".
- Headings are 500, never bold. Body never exceeds 600.
- Status colors are semantic only, never decorative: the done, progress,
  move and blocked families above (use move-text, not marigold, for text on
  move-tint). Critical severity is ink, drawn as a diamond (SeverityGlyph),
  so it never reads as a deeper high.
- Shape: round everywhere, never square. Buttons and labels are pills;
  rounded-control 12px, rounded-card 20px, rounded-modal 28px. No
  shadows: shadow-float is an ink hairline, not elevation.
- Marketing (owner's call, 10 Nov 2026, reference git.law): a solid black
  nav bar across the full width with Get started and Product menus,
  Pricing and Sign in (components/marketing/site-header.tsx); pages run
  edge to edge on .site-wrap, not a centred max-w-6xl column, and the
  pages in the nav (/sample, /contracts, /pricing) open with
  PageOpening (title left, lead on the centre line, on the wash); a warm
  wash that follows the pointer (.hero-glow, GlowBackdrop: highlighter
  yellow with a little pending orange, never purple or the accent) and
  the highlighter (.mark-glow) are allowed on marketing pages only; the
  feature tile in IndiaChecks is highlighter yellow, not ink; as are scroll reveals (Reveal)
  and eased scrolling (SmoothScroll). None of this enters the product.
  A one-line hero, the rest told as the visitor scrolls. "Draft a document" appears in the hero and the
  closing panel only.
- Marketing pages: sections that need to stand apart are full-width
  bands (parchment or ink, never a tint of the accent: the blue at low
  alpha reads lavender; owner's call, 10 Nov 2026) with a fine grain
  (.tile-grain). An ink tile or stage is flat, with no glow. The header
  menus are black panels, the bar continued. "Draft a document" is the DealPrompt box
  in the hero and at the end; the brief survives sign-in. Where the preview
  workspace is off (the public site, NEXT_PUBLIC_VIDHATA_PREVIEW_MODE unset)
  sign-in is closed, but the prompt still shows (owner's call, 10 Nov
  2026): PublicEntry puts "Vidhataa is in preview. Accounts aren't open yet."
  under the prompt, never inside it, with links to /sample and /contracts.
  On the landing page the prompt is the larger form with example briefs
  under it; its button is neutral until there is a brief, then accent, and
  the sign-in and onboarding pages say "Accounts aren't open yet. Vidhataa is
  in preview." with a way home. Inside the
  portal it drafts: readBrief() (lib/api/brief.ts) reads what the brief
  states, a complete brief is drafted at once, and an incomplete one opens
  intake pre-filled at the first missing fact. Nothing unstated is
  guessed, the state of execution above all. The plan is the client's to
  choose (the last intake step, PlanPicker): a brief fills it only where one
  plan covers the type.
- Access and pricing (owner's call, 25 Nov 2026, after Tejaswi's UX review; clients changed to
  self-serve sign-up on 27 Nov 2026). Clients create an account at /signup (Supabase signUp;
  "Sign-ups are currently closed" when the project has them off). /request-access redirects
  to /signup and the client access form is no longer linked. The public DealPrompt says
  "Create account" and sends to /signup. /advocate-login links Join the panel
  (/advocate-apply), and Coming soon agreements on /contracts take "Tell us you need this".
  Those write one row to the backend's access_requests table
  (lib/api/access-requests.ts; insert only, never read back) and the backend emails each to
  the company. Google and Microsoft sign-in (ProviderButtons, listed by
  NEXT_PUBLIC_VIDHATA_OAUTH_PROVIDERS) sign in existing accounts only: a provider address
  with no account gets no profile (backend migration 24) and /auth/callback signs it out and
  opens /signup. The company (Quenta,
  Eachanari, Coimbatore, quenta.contact@gmail.com) lives in lib/config/company.ts and shows
  in the footer, both sign-in pages and the 404. Plans (lib/config/plans.ts) replace the
  review tiers everywhere: the client picks one at intake from those that cover the
  agreement type, the document carries it (ContractDocument.plan), payment is its price,
  and the advocate queue offers the dearest plan first. Freemium is one contract per
  organisation per calendar month. The consultation is off (CONSULTATIONS_ENABLED in
  lib/config/consultations.ts): every entry point is hidden and its routes say it is not
  offered; the code stays. Turnaround, GST,
  revisions, refunds, counterparty access, e-signing and liability wording are to be
  confirmed: no copy may depend on them. No advocate or customer count is published.
- An ink band takes `tile-grain tile-grain-ink`: dark noise cannot show on ink
  (measured), so ink uses light noise.
- No visible scrollbars anywhere (globals.css).
- Preview chrome: every signed-in page carries PreviewBanner ("Preview. Sample
  data, kept in this browser tab only. Nothing is sent.", in the shell, not
  dismissible, with "Reset demo data"), so UI copy must not say something was
  sent. The mock stores are written to sessionStorage (lib/api/state.ts,
  versioned by a fingerprint of the fixtures) so a refresh keeps the demo and
  the tab ends it. A new store registers there; change a stored shape and bump
  SCHEMA_VERSION. It holds the consultation text, which is fine for a mock and
  a thing a real client must never store. Both portals open through
  PortalGate (components/shared/portal-gate.tsx): an ended session (a working
  day, lib/session-expiry.ts) and a wrong-portal account each get one screen
  before any page mounts, the same for an address that exists and one that does
  not. global-error.tsx has its own html and body. The consent banner declines
  by default and lib/config/consent.ts must be revised when any analytics or
  other tool is added.
- Metrics (/metrics, advocate portal only, lib/api/metrics.ts): every figure
  has a real source (Finding.disposition and Finding.source, the citation
  attempt log) or says "No data source yet" (the triage override rate and the
  corpus-currency lag). Never a number with nothing behind it, and a rate with
  nothing to divide is "None yet", not 0%. It counts released documents only
  and reads nothing about money or a consultation.
- Below lg the review workspace is not height-bound: it stacks, and the clauses
  and findings dropdown opens above the contract. The client portal works at
  768px.
- Portals: the rail tucks away like Arc's sidebar. At rest it is a sliver
  of the ink capsule at the left edge; pointing at it or tabbing into it
  opens it in full (the Vidhataa wordmark, search, sections, identity) and
  the page makes room rather than being covered. Each visit lands with
  it kept open, so the sliver is never a mystery; tucking it away (Ctrl+\)
  holds for the rest of the visit (sessionStorage). On mobile it lies
  flat as a header.
- Focus: text fields take the accent ring flush, never offset. A bare
  field inside a composed control (DealPrompt, the palette, the agent)
  carries .field-bare, because the control shows the focus.
- Loading: BrandLoader (the wordmark drafted, then ruled). The portals
  wait on useSession().ready; nothing else waits for the session.
- Prompts (DealPrompt, the document agent) share one motion: a travelling
  ring of accent and caution on focus (.prompt-ring) and a caret that
  changes colour each blink (.caret-cycle). Reduced motion stills both.
- The client dashboard opens on a greeting and a DealPrompt; a brief typed
  on the landing page survives sign-in and reappears there.
- A settled document carries the document agent in the right pane
  (DocumentWorkspace companion), and on /documents/[id]/chat. It exists
  only for a signed-off document: agentAvailable (lib/chatAccess.ts) is the
  one rule, the agent refuses to render without it, and a test renders it
  for every fixture at every status. It explains the settled text and never
  advises, in three stages (lib/chat, wired by lib/mock/chat.mock.ts), all
  mocked: a gate before the reply (classifyQuestion: explain, advise or
  unclear), a reply drawn only from the settled clauses, quoted as written, the
  summary fixtures, whose every line is held to the clauses it cites, and the
  notes released to the client, and a check after it (checkReply) that
  withdraws a reply with no grounds, an invented ground, a misquote, text it may
  not hold, advice in its own words or a law nothing vouches for, and shows a
  fixed message instead. All three fail closed. It holds no explanation of its
  own: no glossary and no statute, and a test fails on any section number, Act
  or case in a reply that is not in a fixture. Any advice in a question makes
  the whole question advice, and a question that asks what to do is sent to the
  advocate who settled the document, with no text of the agent's own. An
  unclear question gets a prompt to rephrase and never an offer of a
  consultation. The classifier is held to a labelled question set
  (lib/chat/questions.fixtures.ts) and the check to generators that advise,
  invent, misquote, echo and obey. The agent quotes a released note only on
  the clause asked about, labelled as the advocate's; whether it may quote
  advice inside one is for counsel.
- The advocate's review page carries the review agent in the same pane.
  It reads the first pass back (blockers, findings with their sources,
  clauses) and links to each finding. It never
  decides: settle, override and sign-off questions are handed back with
  the evidence. Mocked in lib/mock/review-agent.mock.ts.
- Advocate notes come in two kinds, and are never merged.
  Working notes (MarginNote, lib/api/notes.ts) are private notes in a clause's
  margin, under its findings. They are the advocate's alone, never in any
  client type, export, trail or chat, are not findings, carry no state and play
  no part in sign-off. Settlement notes (lib/api/settlement-notes.ts, kept on
  the document) are a deliberate note about one clause, at most one per clause,
  that the advocate writes in a composer of its own on the sign-off page and
  marks "share with client". Only sign-off releases one, in the same step that
  records it, and only the marked ones, so an advocate cannot release one by
  accident and no control on a working note can turn it into one. A released
  note is immutable, and there is no correction path yet (for counsel). After
  sign-off the client reads the released notes, read-only, beside their clause
  as "your advocate's note". The settling advocate's name may appear on one,
  because the sign-off record already names them; it never appears before
  sign-off. Before sign-off the client sees nothing of them, not even that any
  exist. They are the one exception to the client not reading
  an advocate's notes, and the document agent may ground on them once released.
  An advocate's override note on a finding stays unshown to the client.
- The client rail has no "New document": a document starts from the
  DealPrompt on Documents.
- Avoid: purple/violet/indigo, gradients, glassmorphism, shadows,
  decorative icon treatments, scales, gavels, sepia parchment graphics.
  The footer is flat (reference footer.design/styles/flat): a full-width
  black field with the wordmark across its foot. The one shadow allowed
  is a soft inner shadow on that wordmark (owner's call, 10 Nov 2026). Solid accent is for controls only,
  never a band or a tile: it reads too bright at that size.
  Icons are allowed where they carry meaning (a state icon in StateLabel, a
  tick, an icon that replaces an explanatory paragraph), never as decoration.
- The seal appears once per document, at sign-off. That is the only place
  the mark is used inside the product.
- No em dashes in product copy. The separator is the middle dot.

## State
Three systems, each with its own state. Never fold them into one label.
- Document: ContractDocument.status (draft to executed).
- Finding: findingState() in lib/findings.ts (open, with client, settled).
- Ownership: unclaimed, claimed by you, held by another advocate. Claims
  are exclusive, and only the holder sees decision controls.
- What stands between a document and sign-off comes from
  signOffBlockers(). Do not recompute it in a component.
- The client sees no draft body before sign-off, with one exception (lead's
  decision, 29 Nov 2026): a document awaiting its draft shows the Drafting
  Agent's draft (components/domain/client-draft.tsx), always under the
  "Draft for Advocate Settlement" banner; backend mode says "not available
  yet". Version drafts and diffs stay closed. Before sign-off they get the
  status, the passages behind requests addressed to them, a version list
  with counts, and a diff limited to those passages. An advocate-added
  finding reaches them only through a request addressed to them. After
  sign-off they see the full version history and diff, read-only, with the
  advocate's dispositions.
- Versions: a snapshot (DocumentVersion) is written at hand-off points only,
  when a draft is produced and handed on. ContractDocument is the working
  copy and may be ahead of the latest snapshot, so diffs (lib/diff.ts)
  compare snapshots, never the head. The advocate's re-review is the one
  exception (lib/reviewScope.ts): it shows the head against the draft
  before the current one. Not the latest snapshot: that is written at
  hand-off and equals the head, so the comparison would show nothing. Do not
  change this to "the latest snapshot".
- Rounds and drafts: a round is two hand-offs, each a snapshot: the advocate
  sends it back (requestChange writes an advocate_revision, carrying every
  decision so far and the request) and the client answers (respondToChanges
  writes a client_response). So a document sent back N times has 1 + 2N
  drafts, one fewer while a round is open. "Round N" is revisionCount + 1,
  never counted from drafts, and a test holds every fixture to the rule.
- Finding.source says who raised a finding ("pipeline" or "advocate"). Never
  infer it from the rule id.
- Claiming: an advocate declares no conflict with either party before every
  claim (ClaimDialog, from the queue and the review page; claimDocument
  refuses without it and records conflictDeclaredAt). A name on their own
  declared conflicts that matches a party stops the claim. The verb stays
  "Claim", never "Assigned to you".
- Onboarding: empanelment is by invitation, so an advocate joins through an
  invitation link (/advocate-onboarding/[token]; lib/api/onboarding.ts):
  password (a stand-in, never stored), confirm Bar details, declare conflicts.
  The declared conflicts are written into the one list the claim check reads
  (recordOnboarding in lib/api/advocate.ts). It ends at the queue and assigns
  nothing: advocates claim. Nothing about an advocate is public, ranked,
  rated or searchable by a client, and the page states no terms of
  empanelment (they are for counsel to confirm).
- Consultations (lib/api/consultations.ts): a client asks the advocate who
  settled a document, read from the document, never chosen. Requesting is
  free. States: requested, accepted, declined, answered. Accepting sets one
  flat fee, "before GST", separate from the document fee and never a share of
  it; declining is free and never chargeable. Money moves only when the client
  pays an accepted request ("Pay (preview)", idempotent, a failure leaves it
  accepted and unpaid). The advocate answers once it is paid, and the client
  reads the answer only then. An advocate sees only requests on documents they
  settled; another's request and a made-up id are the same not-found. In a
  request or a list they see whether it is paid, never the fee, the time or any
  payment detail. They see the configured consultation fee on their own payout
  statement (/payouts, before GST), and never any payment time, card detail or
  platform fee. The question (and the answer) appear only inside the request:
  not in a list, a tab title, a tooltip, the audit trail, a notification,
  billing or a metric. The client's own export carries them, deliberately. Who
  issues the consultation invoice is for counsel to confirm and is marked so.
- Delivery (lib/api/delivery.ts, lib/api/summaries.ts): after sign-off only,
  and held in the API, not the page. A document that is not signed off, or
  has no advocate and date on record, gets "not available" and nothing else:
  no title, no content. The summary is a reading of the settled clauses, shown
  only for the draft it was written from, and explains the document, never the
  reader's situation (fixtures stand in for generation; a test holds every
  line to the clauses it cites). Delivery is one view: the recorded sign-off,
  the summary, links to the checklist, history and consultation. PDF and Word
  are disabled controls with "Downloads aren't enabled in this preview"; no
  file is built. No draft banner or coverage panel on a settled document.
- E-signature (lib/config/esign.ts): the step says whether the type can be
  signed electronically, from the Problem Statement's excluded classes (wills,
  trusts, negotiable instruments, non-regulated powers of attorney), always
  marked as needing legal confirmation. It names no provider or portal.
  "Sign electronically (preview)" takes no signature; the client confirms that
  both have signed. The last applicable step confirmed makes the document
  executed (executedAt, which the trail records and which clears if a step is
  taken back). A generated checklist states no stamp-duty amount and no
  registration rule: "Stamp duty depends on the state of execution and the
  instrument. Your advocate confirms the amount before you sign." and "Your
  advocate confirms whether registration applies." A figure appears only on a
  fixture, labelled a sample entry. Do not add a rate table or a threshold
  until the state schedule is audited (counsel list); a test fails on any
  rupee figure in a generated checklist.
- Revisions: the limit is one value, lib/config/revisions.ts, read through
  revisionCycle() (lib/revisions.ts). At it the case is logged for corpus
  review (advocate trail only, never the client's), no new round can be
  requested (the API refuses too), and asking for more in a round already
  open is still allowed. It never blocks settling or sign-off.
- Payment: on a plan with an advocate, screening ends in awaiting_payment, and
  the client pays the price of the plan they chose. A Freemium document ends
  in ai_draft instead, is never paid for and never released. Only a paid document is released
  (isReleased, lib/api/documents.ts): the advocate reads (the queue, a link to
  /review/[id], claim) refuse an unpaid one exactly as they refuse a missing
  id, so an advocate cannot tell it exists, and it is in no advocate-facing
  count or metric. Prices are numbers in lib/config/plans.ts (GST to be
  confirmed, so none is stated). Never a percentage, share or any figure
  that reads as part of legal fees (BCI fee-sharing rules, Architecture §8).
  The payment step is a plainly fake "Pay (preview)": no card, UPI or bank
  inputs, not even disabled. Pay is idempotent, and a failure leaves the
  document awaiting payment with a retry. The client sees, before paying, only
  the plan, its price and the deal facts, never anything drawn from findings.

## Design
- Fill the screen. Pages use the full width they are given, not a narrow
  centred column; spread content into columns and side-by-side panels
  where the screen allows. Reading measures (max-w-measure) still apply
  to running prose.
- Sections are divided by space and tint (sand panels, rounded-card), not
  by hairline rules between content. A coloured margin rule is kept only
  where it carries status (move on an advocate's request to the client).
- Inner pages lead with a status hero (state, who has the move, what
  happens next); the record (details, activity) sits in quieter sand panels,
  with secondary detail behind expandable sections.
- Back goes where the reader came from (components/shared/back-button),
  falling back to the parent route.
- Annotation, not cards. A finding is a note in the margin of a clause,
  not a tile in a dashboard.
- Every finding carries its source, shown at the same moment as the
  concern, never behind a disclosure.
- Motion explains a state transition. No scroll reveals or parallax
  inside the product. prefers-reduced-motion collapses every transition
  to an instant state change.
- Spec: docs/superpowers/specs/2026-09-22-vidhata-frontend-redesign-design.md,
  then round 2 and round 3 in the same folder (2026-09-23-*).

## Commands
npm run dev / npm run build / npm run lint / npm run typecheck

After a browser session, kill the dev server's node process and check memory.
Stopping the task that started `npm run dev` ends only the npm wrapper; the
`node` child running next's start-server.js keeps its memory (about 3.6 GB) and
can starve the next `npm run check`.
