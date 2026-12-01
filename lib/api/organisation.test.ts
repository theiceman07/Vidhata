import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COMPANY_SIZES } from "@/lib/config/company-size";
import { ORGANISATION_LIMITS, createOrganisation, organisationProblems } from "./organisation";

const failure = vi.hoisted(() => ({ on: false }));
vi.mock("./delay", async (importOriginal) => {
  const original = await importOriginal<typeof import("./delay")>();
  return { ...original, shouldSimulateFailure: () => failure.on };
});

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  failure.on = false;
  vi.unstubAllGlobals();
});

const read = (...p: string[]) => readFileSync(path.join(__dirname, "..", "..", ...p), "utf8");

async function settle<T>(promise: Promise<T>): Promise<T> {
  await vi.runAllTimersAsync();
  return promise;
}
async function refusal(promise: Promise<unknown>): Promise<string> {
  const caught = promise.then(
    () => "",
    (e: Error) => e.message,
  );
  await vi.runAllTimersAsync();
  return caught;
}

describe("organisationProblems (client-side only)", () => {
  it("requires a name and a company size, and nothing else", () => {
    expect(organisationProblems({ name: "", companySize: "" })).toEqual({
      name: "Enter your organisation's name.",
      companySize: "Choose your company size.",
    });
    expect(organisationProblems({ name: "Anaya Textiles", companySize: "11-50" })).toEqual({});
  });

  it("treats a blank name as missing", () => {
    expect(organisationProblems({ name: "   ", companySize: "just_me" }).name).toBeDefined();
  });

  it("accepts every company size from the config and nothing else", () => {
    for (const s of COMPANY_SIZES) expect(organisationProblems({ name: "A", companySize: s.value })).toEqual({});
    expect(organisationProblems({ name: "A", companySize: "Just me" }).companySize).toBeDefined();
  });

  it("holds each field to its length", () => {
    const long = (n: number) => "x".repeat(n + 1);
    const p = organisationProblems({
      name: long(ORGANISATION_LIMITS.name),
      companySize: "2-10",
      industry: long(ORGANISATION_LIMITS.industry),
      city: long(ORGANISATION_LIMITS.city),
    });
    expect(Object.keys(p).sort()).toEqual(["city", "industry", "name"]);
  });
});

describe("createOrganisation (MOCK)", () => {
  it("answers with the organisation, trimmed, and blank optionals as null", async () => {
    const org = await settle(
      createOrganisation({ name: "  Anaya Textiles ", companySize: "11-50", industry: " ", city: "Coimbatore" }),
    );
    expect(org).toMatchObject({ name: "Anaya Textiles", companySize: "11-50", industry: null, city: "Coimbatore" });
    expect(org.id).toMatch(/^org-mock-/);
  });

  it("makes no network call", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    await settle(createOrganisation({ name: "A", companySize: "just_me" }));
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("fails when the preview's failure switch is on", async () => {
    failure.on = true;
    expect(await refusal(createOrganisation({ name: "A", companySize: "just_me" }))).toMatch(/couldn't set up/);
  });

  it("refuses an invalid input instead of pretending it worked", async () => {
    const bad = { name: "", companySize: "just_me" } as const;
    expect(await refusal(createOrganisation(bad))).toMatch(/Check the organisation details/);
  });

  it("is labelled MOCK and touches no Supabase, no metadata, no fetch", () => {
    const src = read("lib", "api", "organisation.ts");
    expect(src).toContain("MOCK");
    expect(src).not.toMatch(/updateUser|fetch\(|getSupabaseClient/);
    const form = read("components", "domain", "organisation-setup-form.tsx");
    expect(form).not.toMatch(/fetch\(|supabase|updateUser/i);
  });
});

describe("the page is not reached from the auth callback (on hold)", () => {
  it("is not linked or redirected to from the callback or the shell", () => {
    const callback = read("app", "auth", "callback", "page.tsx");
    expect(callback).not.toContain("/onboarding/organisation");
    for (const f of [
      ["app", "(client)", "layout.tsx"],
      ["components", "shared", "app-shell.tsx"],
      ["components", "marketing", "signup-form.tsx"],
      ["lib", "session.tsx"],
    ]) {
      expect(read(...f)).not.toContain("/onboarding/organisation");
    }
  });

  it("sends a created organisation on to /documents", () => {
    expect(read("components", "domain", "organisation-setup-form.tsx")).toContain('router.push("/documents")');
  });
});
