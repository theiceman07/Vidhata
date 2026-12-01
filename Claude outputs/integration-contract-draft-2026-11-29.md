# Vidhataa frontend ↔ backend integration contract (DRAFT for agreement)

Draft by Arjun, 29 Nov 2026 (updated with Tejaswi's approvals, 12:45 PM IST). For Manoj and Poornaa to agree before any frontend build against it. Facts are from a read-only survey of vidhata_be (file refs in `.local-patches/backend-facts-for-integration.md`). Nothing has been built against this yet.

Rule for every screen: **the UI never shows something that did not actually run.**

---

## 1. Starting work

| Action | Endpoint (today) | Status | Proposed |
|---|---|---|---|
| Create a document | `POST /documents` → row, state `drafted` | Exists | Keep |
| Upload a contract | `POST /documents/{id}/files/upload-url` then `/files/confirm` → `{ version_no }` | Exists | Keep |
| Start AI review | `POST /documents/{id}/review` → 202 `{ state: "under_ai_review", version_no }` | Exists (client only) | Keep. Default `REVIEW_MODE=stub` returns `[STUB]` findings: needs `pipeline` mode on the environment we test |
| Start a draft (Drafting Agent) | `POST /documents/{id}/draft` | **Stub on main.** Real agent on branch `poornaa-drafting-agent` (all 19 types, stamp duty for 10 States), awaiting Tejaswi's go to push. Spec: `docs/drafting_agent_launch.md` on that branch | Wire to it once pushed (see §1a) |

### 1a. Drafting Agent (agreed with Poornaa, 29 Nov)

- **Synchronous.** `POST /documents/{doc_id}/draft` returns the finished draft in the same response (well under a second, no model call). No job, no polling.
- **Works in** `drafted` or `revision_in_progress`. Saves a new version; does **not** change the document state.
- **Request fields** (Poornaa, 29 Nov): `disclosing_party`, `receiving_party` (the two parties' names, every contract type), `effective_date`, `term_months`, `seat` (deal city; also sets the State for stamp duty), `mutual` (NDAs only), `terms` (every other answer, keyed by the slot name from `questions`, plus optional `stamp_state`), `preview`. `preview: true` while the client answers questions (nothing saved); `false` saves a version.
- **`stamp_duty.status`** has six values: `verified`, `check`, `to_be_confirmed`, `not_mapped`, `no_state`, `no_map`. Show article and duty only for `verified`, or `check` with "advocate to confirm". For the other four, show the row's `message` instead. All rows load as provisional today (so only `check` and message cases appear), but the UI builds `verified` too so nothing changes after advocate sign-off. A provisional row can never display as verified (enforced and tested in the backend).
- **Success response:** `text` (full draft, markers intact), `draft_label` (banner, "Draft for Advocate Settlement…"), `clauses[] { clause_no, heading, text, source_tier }`, `questions` (open blanks grouped by topic), `stamp_duty { state, status, article, duty, source }`, `markers` (counts), `complete`, `skipped[]` (with reason), `notes`, `report`, `version_no`, `saved`. Full list in Poornaa's doc.
- **Two kinds of 422, no text in either** (Poornaa, 29 Nov). UI shows the response's own message, never fixed text, and never a partial draft:
  - FastAPI validation (missing or out-of-range fields, e.g. empty `receiving_party`, `term_months: 0`): `{ detail: [{ loc: [...], msg }] }`.
  - Valid but wrong details (same party twice, past date) or a draft that can't be released: `{ message, issues }`. Messages: "Please correct the deal details." / "The draft could not be released for review."
- **Stamp duty rules (Tejaswi, 29 Nov):** the UI reads `stamp_duty.status` from the response only, never from a frontend flag or mapping. The State is derived from `seat` only. Open for Poornaa: should the backend drop the optional `terms.stamp_state`? The frontend no longer sends it.
- **Open (Tejaswi to Poornaa):** which status a provisional row returns (`check` or `to_be_confirmed`), and exactly what `preview` does.
- **`skipped`** items are `{ card_id, reason }` only, no heading: UI shows the reason.
- **`questions` topics**: the backend's strings, in order: Parties and the business; Money and payment; Scope and performance; Shares, vesting and transfers; Intellectual property and confidentiality; Term and termination; Disputes and signing; Other terms. No frontend labels.
- **`notes`**: short lines for the advocate (e.g. "NDA-09: check …"), shown as plain text.
- **Open (Tejaswi):** `/draft` is client-only today and returns the full body to the client. If clients may see no draft body before sign-off, the route must become advocate-only or return the body only after approval. Poornaa can change it before the push once decided.
- **Read a stored draft back:** missing. Poornaa can add `GET /documents/{id}/draft?version_no=` before Monday with Tejaswi's OK.
- Frontend plan: build the Drafting output screen against mock JSON in this exact shape (marker styling, banner, questions, stamp duty, 422 issues state), then swap to the real route after the push.

## 2. Knowing progress

Today: poll `GET /documents/{id}` and read `state`. No job id, no webhook/SSE, no Realtime.

| `state` after starting a review | Meaning |
|---|---|
| `under_ai_review` | Running |
| `pending_lawyer_review` | Done (paid plan), in advocate queue |
| `ai_draft_delivered` | Done (Freemium) |
| back to `drafted` / `revision_in_progress` | **Failed** — currently indistinguishable from "never started" |

Proposed polling (frontend, until Manoj states a limit): every 3–5 s while `under_ai_review`, 10 s after 1 min, stop on any other state, give up at 35 min (backend recovers stuck runs at 30 min).

**Approved by Tejaswi as proposals (29 Nov), Manoj to build:**
1. A way to tell *failed* from *not started*: e.g. `last_review: { version_no, status: running|succeeded|failed, failed_layer?, finished_at }` on the document row or a `GET /documents/{id}/review-status`.
2. Per-layer results for the Layers panel, numbered 0–6 like the SRD: `layers: [{ layer: 0..6, name, status: ran|skipped|failed|not_run, findings?, ms?, reason? }]`. The data is already computed (saved in `audit_logs` `findings_created.details.layers`) but no route returns it. Frontend will **not** read `audit_logs` directly from Supabase without a decision.

**Failed layer text (Tejaswi, 29 Nov):** a failed layer shows "This layer did not finish. Re-run the review." Raw errors, exception names and stack traces never appear in the UI.

**Frontend (approved):** build the Layers panel against mock JSON in the shape above, showing ran / skipped / failed / not run per layer 0–6, using the approved layer names.

## 3. Document states in the UI

| Backend state | UI label (proposed) | Who moves it on |
|---|---|---|
| `drafted` | Draft | Client starts review |
| `under_ai_review` | AI review running | System |
| `pending_lawyer_review` | Waiting for advocate / With advocate (once claimed) | Advocate |
| `lawyer_commented` | Advocate comments | Client → revision |
| `revision_in_progress` | Revising | Client starts review again |
| `lawyer_approved` | Signed off | System → delivered |
| `delivered` | Delivered | — |
| `ai_draft_delivered` | AI draft (not advocate-reviewed) | — |
| `negotiation_in_progress` | (not shown; no transitions exist) | — |

User moves: `POST /documents/{id}/transition { to_state, note? }`. Sign-off (`lawyer_approved`) is refused while any high/critical finding is unadjudicated.

**Open (Tejaswi, 29 Nov):** nothing moves `lawyer_approved` → `delivered`. The UI **will** show Delivered (approved), so the backend must produce it. Manoj to propose what moves it and by which route.

## 4. Findings

`GET /documents/{id}/findings` (assigned advocate) already returns: `finding_id, layer, severity, clause_reference, description, rule_applied, remedy_suggested` plus `origin, version_no, citation, citation_type, status, advocate_notes, adjudicated_at`.

**Approved (Tejaswi, 29 Nov):** layer as number plus name; layer names approved (0 INTAKE, 1 COMPLETENESS, 2 STATUTORY, 3 CONSISTENCY, 4 RISK_ASYMMETRY, 5 CITATION_GATE, 6 TRIAGE).
- `layer` comes back as a **name** (`INTAKE … TRIAGE`), but the `?layer=` filter takes 0–6. Proposal: return both `layer` (0–6) and `layer_name`.
- Advocate-added findings have no `layer`: show as "Added by advocate".
- `clause_reference`, `rule_applied`, `remedy_suggested` are nullable: UI shows "—", never invents.

Client view `GET /documents/{id}/client-findings` (no layer, no rule_applied) — keep as is.

Frontend plan (approved): build the findings screen against mock JSON in exactly this shape (with `layer` 0–6 + `layer_name`), then swap.

## 5. Draft text and markers

Covered by Poornaa's /draft (§1a): `text` carries `[[TO BE CONFIRMED]]`, `[[DEFAULT]]` and `[[ADVOCATE]]` intact, with `markers` counts and `draft_label` for the banner. The frontend styles the markers so they are visible and never renders a draft on a 422. Still needed: `GET /documents/{id}/draft?version_no=` to read a saved draft back.

## 6. Other endpoints the frontend needs

- `GET /documents/{id}/versions` (Version history) — missing; approved as a proposal for Manoj (29 Nov).
- `GET /me` exists (confirmed by Manoj, 29 Nov) and returns `{ token: { id, email, role, org_id }, profile: { id, email, full_name, role, org_id } }`. Frontend swaps its mock `getMe()` to read `role` and `org_id` from it; no backend change.
- **Create an organisation:** `POST /organizations` approved (29 Nov) for Manoj to build locally with tests; no deploy. Frontend keeps the org routing on the mock until it's tested.
- New users: after migrations 24/27, an uninvited sign-up gets no role and no profile (confirmed by Manoj). The frontend's "no role → sign out → /signup" handling matches. Open question: self-serve sign-up vs invite-only must be reconciled before sign-ups go on.
- Optional: `GET /queue/{id}` for advocates to preview before claiming (product/counsel decision).

## Decisions (status 29 Nov)

Agreed / approved:
- Drafting /draft: synchronous, shape agreed with Poornaa (§1a).
- POST /organizations: approved, Manoj building locally with tests.
- Review status (failed vs not started), per-layer 0–6 results, layer as number + name, versions endpoint: approved as proposals, Manoj.
- Layer names approved; UI includes a Delivered state.
- Pipeline mode: go for the **test environment only** (not production). Manoj to confirm which environment and post before/after values, no secrets.

Drafting branch (Tejaswi, 29 Nov): go to push `poornaa-drafting-agent` code, **not to main**. Before any migration is applied, the 8-types migration must be renamed (25 is already used by a live migration) and re-posted with its SHA; Manoj confirms the next free number and applies nothing until Tejaswi approves.

Still open:
0. Where the Drafting output screen lives, and whether `/draft` returns the body to the client before sign-off (Tejaswi; Poornaa changes the route before the push)
1. What moves `lawyer_approved` → `delivered`, and by what route (Manoj, Tejaswi)
2. Go to push `poornaa-drafting-agent`; OK for `GET /documents/{id}/draft?version_no=` (Tejaswi)
3. Self-serve sign-up vs invite-only (Tejaswi)
4. Safe polling rate (Manoj)
5. Optional `GET /queue/{id}` preview before claim (product/counsel)
