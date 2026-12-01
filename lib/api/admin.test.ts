import { afterEach, describe, expect, it, vi } from "vitest";
import { MISSING_NEEDS, getAdminOperations, resetAdminSampleData, setIssueStatus, type SectionKey } from "@/lib/api/admin";
import { adminAccess } from "@/lib/config/admin";

const KEYS = Object.keys(MISSING_NEEDS) as SectionKey[];

afterEach(() => {
  vi.unstubAllEnvs();
  resetAdminSampleData();
});

describe("admin data layer, backend mode", () => {
  it("makes no request and returns every section as missing, with the endpoint needed", async () => {
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_DATA", "backend");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const ops = await getAdminOperations(new Date());
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(ops.mode).toBe("backend");
    for (const k of KEYS) {
      const s = ops[k];
      expect(s.status).toBe("missing");
      if (s.status === "missing") expect(s.need).toMatch(/GET|POST|PATCH|table/);
    }
    fetchSpy.mockRestore();
  });

  it("refuses a status change instead of pretending it was saved", async () => {
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_DATA", "backend");
    await expect(setIssueStatus("iss-1", "resolved")).rejects.toThrow(/no route/);
  });
});

describe("admin data layer, sample mode", () => {
  it("returns every section as rows, labelled sample", async () => {
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_DATA", "mock");
    const ops = await getAdminOperations(new Date());
    expect(ops.mode).toBe("sample");
    for (const k of KEYS) expect(ops[k].status).toBe("ok");
  });

  it("changes an issue's status in the sample only", async () => {
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_DATA", "mock");
    const now = new Date();
    const updated = await setIssueStatus("iss-1", "resolved", now);
    expect(updated.status).toBe("resolved");
    const ops = await getAdminOperations(now);
    const issues = ops.issues.status === "ok" ? ops.issues.data : [];
    expect(issues.find((i) => i.id === "iss-1")?.status).toBe("resolved");
    await expect(setIssueStatus("nope", "new", now)).rejects.toThrow(/not found/i);
  });
});

describe("admin access", () => {
  it("is open only under next dev", () => {
    expect(adminAccess("development")).toBe("development-preview");
    for (const env of ["production", "test", undefined, ""]) expect(adminAccess(env)).toBe("closed");
  });
});
