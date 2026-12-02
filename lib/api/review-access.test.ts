import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ContractDocument } from "@/lib/types";

const be = vi.hoisted(() => ({
  getBackendDocument: vi.fn(),
  listBackendDocuments: vi.fn(),
  listBackendFindings: vi.fn(),
  listBackendQueue: vi.fn(),
}));
vi.mock("./backend-documents", () => ({
  getBackendDocument: be.getBackendDocument,
  listBackendDocuments: be.listBackendDocuments,
}));
vi.mock("./backend-findings", () => ({
  addBackendFinding: vi.fn(),
  adjudicateBackendFinding: vi.fn(),
  listBackendClientFindings: vi.fn(),
  listBackendFindings: be.listBackendFindings,
  signOffBackendDocument: vi.fn(),
}));
vi.mock("./backend-queue", () => ({
  claimBackendDocument: vi.fn(),
  listBackendQueue: be.listBackendQueue,
}));

import { getReviewAccess } from "./documents";

const read = (...p: string[]) => readFileSync(path.join(__dirname, "..", "..", ...p), "utf8");
const queued = { id: "doc-queued", title: "NDA", advocate: null } as unknown as ContractDocument;
const held = { id: "doc-held", title: "NDA", advocate: { id: "me" } } as unknown as ContractDocument;

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_VIDHATA_DATA", "backend");
  Object.values(be).forEach((m) => m.mockReset());
  be.listBackendFindings.mockResolvedValue([]);
});
afterEach(() => vi.unstubAllEnvs());

describe("getReviewAccess (backend mode)", () => {
  it("opens a document the advocate holds", async () => {
    be.getBackendDocument.mockResolvedValue(held);
    const a = await getReviewAccess("doc-held");
    expect(a.kind).toBe("open");
    expect(be.listBackendQueue).not.toHaveBeenCalled();
  });

  it("an unclaimed queued document is claim_first: the backend 404s its read until it is claimed", async () => {
    be.getBackendDocument.mockResolvedValue(null);
    be.listBackendQueue.mockResolvedValue([queued]);
    const a = await getReviewAccess("doc-queued");
    expect(a).toEqual({ kind: "claim_first", doc: queued });
  });

  it("a document that is neither held nor queued is unavailable, not 'not found'", async () => {
    be.getBackendDocument.mockResolvedValue(null);
    be.listBackendQueue.mockResolvedValue([queued]);
    expect(await getReviewAccess("someone-elses")).toEqual({ kind: "unavailable" });
  });

  it("lets a failing queue read through instead of guessing", async () => {
    be.getBackendDocument.mockResolvedValue(null);
    be.listBackendQueue.mockRejectedValue(new Error("down"));
    await expect(getReviewAccess("x")).rejects.toThrow("down");
  });
});

describe("the review page and version history say only what ran", () => {
  const review = read("app", "(lawyer)", "review", "[id]", "page.tsx");
  it("no longer reports an unreadable document as 'Document not found'", () => {
    expect(review).not.toContain('new Error("Document not found.")');
    expect(review).toContain("isn't open to you");
  });
  it("offers claim-to-read through the existing conflict dialog and claim endpoint", () => {
    expect(review).toContain("Claim to read");
    expect(review).toContain("claimDocument(target.id");
  });
  it("client version history says 'isn't available yet' in backend mode and never shows sample drafts", () => {
    const history = read("app", "(client)", "documents", "[id]", "history", "page.tsx");
    expect(history).toContain("Version history isn&apos;t available yet.");
    expect(history).toMatch(/if \(backendDataEnabled\(\)\) \{[\s\S]*?setState\("unavailable"\);\s*return;/);
  });
});
