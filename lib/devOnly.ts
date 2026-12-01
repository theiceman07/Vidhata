/**
 * The /dev pages are galleries and fixtures for building the product. They answer only under
 * `next dev`: any other NODE_ENV ("production", "test", or anything unset) is a 404. This is the
 * one test both app/dev/layout.tsx and each /dev page use, so a page cannot be reached by being
 * opened by its own address if the layout is ever bypassed.
 */
export function devPagesEnabled(env: string | undefined = process.env.NODE_ENV): boolean {
  return env === "development";
}
