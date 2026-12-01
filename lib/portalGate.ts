import { PORTAL_PATHS, type StoredRole } from "@/lib/session-expiry";

/**
 * What the door to a portal does, as a plain function so it can be tested. The same four cases the
 * PortalGate component documents: wait for the stored session, send someone who never signed in to
 * the portal's sign-in page, say a session ended, or refuse an account of another portal.
 */
export type GateOutcome = "wait" | "redirect-to-sign-in" | "render" | "session-ended" | "not-authorised";

export function gateOutcome(input: {
  portal: StoredRole;
  role: StoredRole | null;
  ready: boolean;
  expiredRole: StoredRole | null;
}): GateOutcome {
  if (!input.ready) return "wait";
  if (input.role === input.portal) return "render";
  if (input.role === null) return input.expiredRole ? "session-ended" : "redirect-to-sign-in";
  return "not-authorised";
}

/** The sign-in address for a portal. The admin one keeps where the person was going (?next=). */
export function signInHref(portal: StoredRole, pathAndQuery: string): string {
  const base = PORTAL_PATHS[portal].signIn;
  return portal === "admin" ? `${base}?next=${encodeURIComponent(pathAndQuery)}` : base;
}

/**
 * Where /admin-login goes after a good sign-in: the ?next= address if it is inside /admin, otherwise
 * /admin. Anything else (another site, a protocol-relative address, another part of the app) is ignored.
 */
export function safeAdminNext(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return "/admin";
  return raw === "/admin" || /^\/admin([/?#]|$)/.test(raw) ? raw : "/admin";
}
