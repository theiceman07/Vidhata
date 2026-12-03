import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/supabaseClient", () => ({
  getSupabaseClient: () => ({ auth: { getSession: async () => ({ data: { session: { access_token: "test-token-not-real" } } }) } }),
}));

import { getReportSource } from "./report";

afterEach(() => vi.unstubAllEnvs());
const env = (demo: string, data: string) => {
  vi.stubEnv("NEXT_PUBLIC_VIDHATA_DEMO", demo);
  vi.stubEnv("NEXT_PUBLIC_VIDHATA_DATA", data);
};
const reply = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("the report's source", () => {
  it("makes no request and returns nothing without the demo flag", async () => {
    env("", "backend");
    const f = reply(200, { reviewed: true });
    expect(await getReportSource("d1", null, f)).toEqual({ raw: null, unreadable: false });
    expect(f).not.toHaveBeenCalled();
  });
  it("reads the review summary route in the demo with the backend on", async () => {
    env("1", "backend");
    const f = reply(200, { reviewed: true, mode: "demo" });
    expect(await getReportSource("d 1", null, f)).toEqual({ raw: { reviewed: true, mode: "demo" }, unreadable: false });
    expect(vi.mocked(f).mock.calls[0][0]).toMatch(/\/documents\/d%201\/review-summary$/);
  });
  it.each([404, 500])("says the summary could not be read on %i, and invents nothing", async (status) => {
    env("1", "backend");
    expect(await getReportSource("d1", null, reply(status, { detail: "x" }))).toEqual({ raw: null, unreadable: true });
  });
});
