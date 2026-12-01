/**
 * Admin dashboard settings and access rule.
 *
 * The backend has no admin role (user_role is startup_user or lawyer only) and no MFA is
 * turned on (see .local-patches/admin-page1.md). Until both exist the admin pages are reachable
 * only under `next dev`, and they read no real data. This is not a sign-in: it is a closed door.
 */

/** A document unclaimed for longer than this is highlighted in the pull queue. The admin can change it on the page. */
export const DEFAULT_QUEUE_LIMIT_HOURS = 24;

/** A document in under_ai_review for longer than this is shown as stuck. */
export const STUCK_AI_REVIEW_MINUTES = 10;

export type AdminAccess = "development-preview" | "closed";

/**
 * The one rule for who may open /admin. No token claim can carry "admin" today, so the only
 * way in is a development server. Any other NODE_ENV is closed (the route answers 404).
 */
export function adminAccess(env: string | undefined = process.env.NODE_ENV): AdminAccess {
  return env === "development" ? "development-preview" : "closed";
}
