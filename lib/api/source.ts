/**
 * Which data the app reads. The mock layer is the default, so a build with no setting behaves
 * exactly as before. Set NEXT_PUBLIC_VIDHATA_DATA=backend to read the real FastAPI backend.
 */
export function backendDataEnabled(): boolean {
  return process.env.NEXT_PUBLIC_VIDHATA_DATA === "backend";
}

/**
 * Whether questions go to the backend's chat endpoint (POST /documents/{id}/chat). Off unless
 * NEXT_PUBLIC_VIDHATA_CHAT=1, so production keeps the local agent until the flag is set there.
 */
export function chatBackendEnabled(): boolean {
  return process.env.NEXT_PUBLIC_VIDHATA_CHAT === "1";
}

/**
 * Whether a started draft shows the "Upload your contract" step. The SRD defers Path 2 (reviewing a
 * contract the client already has), so production hides it. Set NEXT_PUBLIC_VIDHATA_UPLOAD=1 to
 * test the upload and review path against the backend.
 */
export function uploadPathEnabled(): boolean {
  return process.env.NEXT_PUBLIC_VIDHATA_UPLOAD === "1";
}

/**
 * Which sign-in providers the client sign-in page offers, from NEXT_PUBLIC_VIDHATA_OAUTH_PROVIDERS
 * ("google"; Microsoft/azure sign-in was removed, 27 Nov 2026). Empty by default: a provider is listed only once it is
 * enabled in the Supabase project, because Supabase answers an unenabled one with a bare JSON
 * error page. Backend mode only.
 */
export function signInProviders(): "google"[] {
  if (!backendDataEnabled()) return [];
  const raw = process.env.NEXT_PUBLIC_VIDHATA_OAUTH_PROVIDERS ?? "";
  const wanted = raw.split(",").map((p) => p.trim().toLowerCase());
  return (["google"] as const).filter((p) => wanted.includes(p));
}

/**
 * Whether the draft page calls the real POST /documents/{id}/draft. Off unless
 * NEXT_PUBLIC_VIDHATA_DRAFT=1 (and backend mode is on), so the mock stays the default
 * until the Drafting Agent is live on the server.
 */
export function draftBackendEnabled(): boolean {
  return process.env.NEXT_PUBLIC_VIDHATA_DRAFT === "1";
}
