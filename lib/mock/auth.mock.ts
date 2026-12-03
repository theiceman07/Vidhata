// Mock fixture only — never an auth mechanism. The pair is compiled in only when
// NEXT_PUBLIC_VIDHATA_PREVIEW_MODE is "1" at build time. The comparison has to stay inline: Next
// writes the variable's value in here (next.config.mjs gives it one even when unset), and the
// minifier then drops the strings from any other build.
export const MOCK_PREVIEW_CREDENTIALS: { username: string; password: string } | null =
  process.env.NEXT_PUBLIC_VIDHATA_PREVIEW_MODE === "1"
    ? {
        username: "admin",
        password: "admin",
      }
    : null;
