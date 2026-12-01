import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { COMPANY_SIZES, COMPANY_SIZE_KEY, isCompanySize } from "./company-size";

const read = (...p: string[]) => readFileSync(path.join(__dirname, "..", "..", ...p), "utf8");

describe("company size", () => {
  it("is stored under one key, with exactly these values", () => {
    expect(COMPANY_SIZE_KEY).toBe("company_size");
    expect(COMPANY_SIZES.map((s) => s.value)).toEqual(["just_me", "2-10", "11-50", "51-200", "200+"]);
    expect(COMPANY_SIZES.map((s) => s.label)).toEqual(["Just me", "2–10", "11–50", "51–200", "200+"]);
  });

  it("accepts only those values", () => {
    expect(isCompanySize("11-50")).toBe(true);
    expect(isCompanySize("Just me")).toBe(false);
    expect(isCompanySize("")).toBe(false);
    expect(isCompanySize(undefined)).toBe(false);
  });

  it("is required on /signup but stored nowhere: no user metadata, no sign-up payload, no prompt", () => {
    const form = read("components", "marketing", "signup-form.tsx");
    expect(form).toContain("isCompanySize(companySize)");
    expect(form).toContain('"Choose your company size."');
    const auth = read("lib", "api", "auth.ts");
    expect(auth).not.toMatch(/company_?size|COMPANY_SIZE/i);
    expect(auth).not.toContain("updateUser");
    expect(form).not.toMatch(/signUpClient\([^)]*companySize/);
    expect(read("app", "(client)", "documents", "page.tsx")).not.toContain("CompanySizePrompt");
  });

  it("has no profile stub any more: the organisation MOCK took its place", () => {
    expect(() => read("lib", "api", "profile.ts")).toThrow();
    const mock = read("lib", "api", "organisation.ts");
    expect(mock).toContain("MOCK");
    expect(mock).toContain("Manoj");
    expect(mock).toContain("SERVER-SIDE VALIDATION");
  });
});
