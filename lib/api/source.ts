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
 * Whether the chat page and the chat panel are shown at all. Off unless NEXT_PUBLIC_VIDHATA_CHAT=1, so a
 * build without the flag (the demo, production) has no way into chat, whatever the data source is.
 * Until the real conversational pipeline is wired, the backend answers from a keyword stub.
 */
export function chatSurfaceEnabled(): boolean {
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
 * The demo build and the test environment only: the report sections on the review screen, the
 * test-data banner, the unverified-rule badges and the saved outputs screen. Off unless
 * NEXT_PUBLIC_VIDHATA_DEMO=1. Never set it on production.
 */
export function demoEnabled(): boolean {
  return process.env.NEXT_PUBLIC_VIDHATA_DEMO === "1";
}

/**
 * Whether the draft page calls the real POST /documents/{id}/draft. Off unless
 * NEXT_PUBLIC_VIDHATA_DRAFT=1 (and backend mode is on), so the mock stays the default
 * until the Drafting Agent is live on the server.
 */
export function draftBackendEnabled(): boolean {
  return process.env.NEXT_PUBLIC_VIDHATA_DRAFT === "1";
}
