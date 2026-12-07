import { signOut as signOutOfBackend } from "@/lib/api/auth";
import { backendDataEnabled } from "@/lib/api/source";
import { clearTabData } from "@/lib/tab-data";

/** What ending a session does, whether the person signed out or the time ran out. */
export function endSession(): void {
  clearTabData();
  // Also end the real Supabase session; a failure there must not keep the person signed in here.
  if (backendDataEnabled()) void signOutOfBackend().catch(() => {});
}
