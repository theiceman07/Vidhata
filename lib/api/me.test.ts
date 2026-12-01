import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ORG_ONBOARDING_PATH, isOrgOnboardingPath, orgGateAction } from "@/lib/org-gate";
import { createOrganisation } from "./organisation";
import { MOCK_ORG_KEY, getMe, setMockOrg } from "./me";

const failure = vi.hoisted(() => ({ on: false }));
vi.mock("./delay", async (importOriginal) => {
  const original = await importOriginal<typeof import("./delay")>();
  return { ...original, shouldSimulateFailure: () => failure.on };
});

function fakeWindow(search = "") {
  const store = new Map<string, string>();
  vi.stubGlobal("window", {
    location: { search },
    sessionStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    },
  });
  return store;
}
async function settle<T>(p: Promise<T>): Promise<T> {
  await vi.runAllTimersAsync();
  return p;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  failure.on = false;
  vi.unstubAllGlobals();
});

const read = (...p: string[]) => readFileSync(path.join(__dirname, "..", "..", ...p), "utf8");

describe("getMe (MOCK of GET /me)", () => {
  it("has an organisation by default and matches the GET /me shape", async () => {
    fakeWindow();
    const me = await settle(getMe());
    expect(Object.keys(me).sort()).toEqual(["orgId", "role"]);
    expect(me.role).toBe("startup_user");
    expect(me.orgId).toEqual(expect.any(String));
  });

  it("has an organisation with no window at all (server render)", async () => {
    expect((await settle(getMe())).orgId).not.toBeNull();
  });

  it("answers orgId null for ?mockOrg=none, and remembers it after the query is gone", async () => {
    fakeWindow("?mockOrg=none");
    expect((await settle(getMe())).orgId).toBeNull();
    vi.stubGlobal("window", { ...(window as object), location: { search: "" } });
    expect((await settle(getMe())).orgId).toBeNull();
  });

  it("?mockOrg=has undoes none", async () => {
    fakeWindow("?mockOrg=none");
    await settle(getMe());
    vi.stubGlobal("window", { ...(window as object), location: { search: "?mockOrg=has" } });
    expect((await settle(getMe())).orgId).not.toBeNull();
  });

  it("ignores the query parameter in a production build", async () => {
    vi.stubEnv("NODE_ENV", "production");
    fakeWindow("?mockOrg=none");
    expect((await settle(getMe())).orgId).not.toBeNull();
    vi.unstubAllEnvs();
  });

  it("makes no network call and is labelled MOCK", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    fakeWindow();
    await settle(getMe());
    expect(fetchSpy).not.toHaveBeenCalled();
    const src = read("lib", "api", "me.ts");
    expect(src).toContain("MOCK");
    expect(src).not.toMatch(/fetch\(|supabase|updateUser/i);
  });

  it("rejects when the failure switch is on", async () => {
    failure.on = true;
    fakeWindow();
    const caught = getMe().then(() => "", (e: Error) => e.message);
    await vi.runAllTimersAsync();
    expect(await caught).toMatch(/couldn't check/);
  });

  it("counts the organisation as set once createOrganisation succeeds", async () => {
    const store = fakeWindow();
    setMockOrg(null);
    expect((await settle(getMe())).orgId).toBeNull();
    await settle(createOrganisation({ name: "Anaya Textiles", companySize: "11-50" }));
    expect(store.get(MOCK_ORG_KEY)).toMatch(/^org-mock-/);
    expect((await settle(getMe())).orgId).toMatch(/^org-mock-/);
  });
});

describe("orgGateAction (the client portal's decision)", () => {
  it("waits (loader) while getMe has not answered", () => {
    expect(orgGateAction("/documents", null)).toBe("wait");
  });
  it("no org redirects", () => {
    expect(orgGateAction("/documents", { status: "no-org" })).toBe("redirect");
    expect(orgGateAction("/billing", { status: "no-org" })).toBe("redirect");
  });
  it("has org renders", () => {
    expect(orgGateAction("/documents", { status: "ok" })).toBe("render");
  });
  it("an error renders the page, never redirects", () => {
    expect(orgGateAction("/documents", { status: "error", error: new Error("x") })).toBe("render");
  });
  it("the onboarding page never redirects or waits, whatever the check says (no loop)", () => {
    for (const check of [null, { status: "no-org" as const }, { status: "ok" as const }]) {
      expect(orgGateAction(ORG_ONBOARDING_PATH, check)).toBe("render");
    }
    expect(isOrgOnboardingPath(`${ORG_ONBOARDING_PATH}/`)).toBe(true);
    expect(isOrgOnboardingPath("/onboarding/organisations")).toBe(false);
  });
});

describe("PortalGate wiring", () => {
  const gate = read("components", "shared", "portal-gate.tsx");
  it("checks the organisation only in the client portal, after the role check", () => {
    expect(gate).toMatch(/if \(outcome === "render"\) \{\s*return portal === "client" \? <OrgGate>/);
  });
  it("logs a getMe error and does not redirect on it", () => {
    expect(gate).toMatch(/console\.error\(/);
    expect(gate).toContain('setCheck({ status: "error", error })');
  });
  it("shows the existing loader while checking, and replaces (not pushes) to onboarding", () => {
    expect(gate).toContain("if (action !== \"render\") return <BrandLoader />;");
    expect(gate).toContain("router.replace(ORG_ONBOARDING_PATH)");
  });
  it("leaves advocate routing alone", () => {
    expect(read("app", "(lawyer)", "layout.tsx")).not.toMatch(/getMe|onboarding\/organisation/);
  });
  it("leaves the auth callback alone", () => {
    expect(read("app", "auth", "callback", "page.tsx")).not.toMatch(/getMe|onboarding\/organisation/);
  });
});
