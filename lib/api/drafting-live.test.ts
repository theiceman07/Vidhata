import { beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.fn();
vi.mock("@/lib/auth/supabaseClient", () => ({ getSupabaseClient: () => ({ auth: { getSession } }) }));

import { ApiError } from "@/lib/api/backend";
import { requestDraftLive } from "@/lib/api/drafting";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const REQ = { disclosing_party: "A Pvt Ltd", receiving_party: "B Pvt Ltd", effective_date: "2026-12-01", term_months: 12, seat: "Mumbai", preview: true };
const OK = {
  text: "Draft", draft_label: "Draft for Advocate Settlement", client_may_read_draft: true, clauses: [], questions: [],
  stamp_duty: { state: "Maharashtra", status: "check", article: "5(h)(B)", duty: "Rs 500", source: null, message: null },
  markers: { to_be_confirmed: 1, default: 2, advocate: 3 }, complete: false, skipped: [], notes: [],
  report: null, version_no: null, saved: false,
};

describe("requestDraftLive", () => {
  beforeEach(() => getSession.mockResolvedValue({ data: { session: { access_token: "tok", user: { id: "u" } } } }));

  it("POSTs to /documents/{id}/draft with the bearer token and returns the draft", async () => {
    const f = vi.fn().mockResolvedValue(json(200, OK));
    const out = await requestDraftLive("doc-1", REQ, f);
    expect(out).toEqual({ ok: true, result: OK });
    const [url, init] = f.mock.calls[0];
    expect(url).toMatch(/\/documents\/doc-1\/draft$/);
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body)).toEqual(REQ);
  });

  it("returns a 422 text refusal as an outcome", async () => {
    const f = vi.fn().mockResolvedValue(json(422, { detail: "Drafting is not available yet" }));
    expect(await requestDraftLive("d", REQ, f)).toEqual({ ok: false, status: 422, refusal: { kind: "text", text: "Drafting is not available yet" } });
  });

  it("returns a 409 refused shape as an outcome", async () => {
    const f = vi.fn().mockResolvedValue(json(409, { detail: { message: "No", issues: ["x"] } }));
    expect(await requestDraftLive("d", REQ, f)).toEqual({ ok: false, status: 409, refusal: { kind: "refused", message: "No", issues: ["x"] } });
  });

  it("throws on a 422 body that is no known shape", async () => {
    const f = vi.fn().mockResolvedValue(json(422, { nope: 1 }));
    await expect(requestDraftLive("d", REQ, f)).rejects.toBeInstanceOf(ApiError);
  });

  it("throws on a 500", async () => {
    const f = vi.fn().mockResolvedValue(json(500, { detail: "boom" }));
    await expect(requestDraftLive("d", REQ, f)).rejects.toMatchObject({ code: "server" });
  });

  it("throws bad_reply when the 200 body is missing fields", async () => {
    const f = vi.fn().mockResolvedValue(json(200, { text: "x" }));
    await expect(requestDraftLive("d", REQ, f)).rejects.toMatchObject({ code: "bad_reply" });
  });
});
