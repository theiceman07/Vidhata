import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const signOutOfBackend = vi.fn(async () => {});
vi.mock("@/lib/api/auth", () => ({ signOut: signOutOfBackend }));

function fakeStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
  };
}

/** One page load, with the preview's stores in memory, as after using the portals. */
async function load(storage: ReturnType<typeof fakeStorage> | null) {
  vi.resetModules();
  const listeners: Record<string, () => void> = {};
  vi.stubGlobal("window", {
    get sessionStorage() {
      if (!storage) throw new Error("storage is blocked");
      return storage;
    },
    addEventListener: (name: string, fn: () => void) => void (listeners[name] = fn),
    location: { search: "" },
  });
  return {
    listeners,
    state: await import("./api/state"),
    account: await import("./api/account"),
    advocate: await import("./api/advocate"),
    billing: await import("./api/billing"),
    consultations: await import("./api/consultations"),
    documents: await import("./api/documents"),
    notes: await import("./api/notes"),
    onboarding: await import("./api/onboarding"),
    privacy: await import("./api/privacy"),
    end: await import("./session-end"),
  };
}

beforeEach(() => signOutOfBackend.mockClear());
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("ending a session", () => {
  it("empties the tab's storage: draft facts, deal brief and preview state", async () => {
    const storage = fakeStorage();
    const page = await load(storage);
    page.state.saveNow();
    storage.setItem("a-deal-brief", "text");
    storage.setItem("draft-facts", "{}");
    page.end.endSession();
    expect([...storage.map.keys()]).toEqual([]);
  });

  it("forgets what the preview held in memory, so a later save cannot bring it back", async () => {
    const storage = fakeStorage();
    const page = await load(storage);
    const fresh = structuredClone(page.state.snapshot()); // the live objects change below
    const marker = "typed-before-sign-out";
    const changed = page.state.snapshot();
    changed.documents[0].title = marker;
    changed.advocate.declaredConflicts.push(marker);
    changed.invitationsUsed.push(marker);
    page.state.saveNow();
    expect(storage.getItem("vidhata-preview-state")).toContain(marker);

    page.end.endSession();
    page.listeners.pagehide();

    expect(storage.getItem("vidhata-preview-state")).not.toContain(marker);
    expect(page.state.snapshot()).toEqual(fresh);
  });

  it("ends the backend session in backend mode", async () => {
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_DATA", "backend");
    const page = await load(fakeStorage());
    page.end.endSession();
    expect(signOutOfBackend).toHaveBeenCalledTimes(1);
  });

  it("does not call the backend with the mock data", async () => {
    const page = await load(fakeStorage());
    page.end.endSession();
    expect(signOutOfBackend).not.toHaveBeenCalled();
  });

  it("still ends the backend session when storage is blocked or the sign-out fails", async () => {
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_DATA", "backend");
    signOutOfBackend.mockRejectedValueOnce(new Error("offline"));
    const page = await load(null);
    expect(() => page.end.endSession()).not.toThrow();
    expect(signOutOfBackend).toHaveBeenCalledTimes(1);
  });
});
