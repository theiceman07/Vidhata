import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { gateOutcome, safeAdminNext, signInHref } from "@/lib/portalGate";
import { mockCredentialsAccepted } from "@/lib/auth/mock-credentials";
import { PORTAL_PATHS, readStoredSession, serialiseSession } from "@/lib/session-expiry";

const read = (...p: string[]) => readFileSync(path.join(__dirname, "..", ...p), "utf8");
const gate = (role: "client" | "lawyer" | "admin" | null, over: Partial<{ ready: boolean; expiredRole: "client" | "lawyer" | "admin" | null }> = {}) =>
  gateOutcome({ portal: "admin", role, ready: over.ready ?? true, expiredRole: over.expiredRole ?? null });

describe("the redirect on /admin (mock mode)", () => {
  it("waits for the stored session before deciding anything", () => {
    expect(gate(null, { ready: false })).toBe("wait");
  });

  it("sends someone who never signed in to /admin-login, keeping where they were going", () => {
    expect(gate(null)).toBe("redirect-to-sign-in");
    expect(signInHref("admin", "/admin")).toBe("/admin-login?next=%2Fadmin");
    expect(signInHref("admin", "/admin?tab=issues")).toBe("/admin-login?next=%2Fadmin%3Ftab%3Dissues");
  });

  it("opens the page for the mock admin role only", () => {
    expect(gate("admin")).toBe("render");
  });

  it("shows the 'isn't available to your account' screen to a client or an advocate, with no redirect", () => {
    expect(gate("client")).toBe("not-authorised");
    expect(gate("lawyer")).toBe("not-authorised");
    expect(read("components/shared/portal-gate.tsx")).toContain("This page isn&apos;t available to your account".replace("&apos;", "'"));
  });

  it("says a team session ended, with the team sign-in page", () => {
    expect(gate(null, { expiredRole: "admin" })).toBe("session-ended");
    expect(PORTAL_PATHS.admin).toEqual({ signIn: "/admin-login", home: "/admin", name: "admin" });
  });

  it("does not change where the client and advocate portals send people", () => {
    expect(signInHref("client", "/documents")).toBe("/login");
    expect(signInHref("lawyer", "/queue")).toBe("/advocate-login");
  });

  it("goes through the gate from the admin layout, and leaves backend mode as it was, with a TODO", () => {
    expect(read("app/(admin)/layout.tsx")).toContain("<AdminGate>");
    const g = read("components/shared/admin-gate.tsx");
    expect(g).toContain("backendDataEnabled()) return <>{children}</>");
    expect(g).toContain("TODO(backend)");
  });
});

describe("the mock team sign-in", () => {
  it("accepts admin / admin and nothing else", () => {
    expect(mockCredentialsAccepted("admin", "admin")).toBe(true);
    expect(mockCredentialsAccepted("admin", "wrong")).toBe(false);
    expect(mockCredentialsAccepted("someone", "admin")).toBe(false);
    expect(mockCredentialsAccepted("", "")).toBe(false);
  });

  it("keeps a stored admin session and reads it back", () => {
    const now = Date.now();
    expect(readStoredSession(serialiseSession("admin", now), now)).toEqual({ state: "active", role: "admin", startedAt: now });
  });

  it("goes to /admin, or to an address inside /admin, and nowhere else", () => {
    expect(safeAdminNext(null)).toBe("/admin");
    expect(safeAdminNext("/admin")).toBe("/admin");
    expect(safeAdminNext("/admin?tab=issues")).toBe("/admin?tab=issues");
    expect(safeAdminNext("/admin/reports")).toBe("/admin/reports");
    for (const bad of ["/queue", "//evil.example", "https://evil.example", "/administrator", "/admin\\evil", "admin"]) {
      expect(safeAdminNext(bad), bad).toBe("/admin");
    }
  });

  it("is a page with the heading, line, Mock chip and note it was asked for, set to noindex and not linked", () => {
    const page = read("app/(public)/admin-login/page.tsx");
    expect(page).toContain('title="Team sign in"');
    expect(page).toContain('intro="For Vidhataa operations staff only."');
    expect(page).toContain("Mock sign-in. Real admin access needs an admin role on the server.");
    expect(page).toContain("setRole(\"admin\")");
    expect(page).toContain("MAX_ATTEMPTS");
    expect(page).not.toContain("—");
    expect(read("app/(public)/admin-login/layout.tsx")).toContain("index: false");
    for (const f of ["app/sitemap.ts", "app/robots.ts", "components/marketing/site-header.tsx"]) {
      expect(read(f), f).not.toContain("admin-login");
    }
  });
});
