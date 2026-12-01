import { getSupabaseClient } from "@/lib/auth/supabaseClient";
import { portalOfAccessToken } from "@/lib/auth/role";
import type { StoredRole } from "@/lib/session-expiry";

/**
 * Sign-in against the real Supabase project. The session (and its token) stays inside the
 * Supabase client; only the email leaves this module.
 */
export async function signInWithPassword(email: string, password: string): Promise<{ email: string }> {
  const { data, error } = await getSupabaseClient().auth.signInWithPassword({ email, password });
  if (error || !data.user) throw new Error("Sign-in failed. Check the email and password.");
  return { email: data.user.email ?? email };
}

/** The same words for a wrong password, an unknown account and an account of the other portal. */
export const NO_SUCH_ACCOUNT = "Those details do not match an account.";

/**
 * Sign in to one portal. An account that belongs to the other portal (or has no role) is signed
 * straight out again and refused with the same message as a wrong password, so the form cannot
 * be used to find out which accounts exist.
 */
export async function signInToPortal(email: string, password: string, portal: Exclude<StoredRole, "admin">): Promise<void> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.session) throw new Error(NO_SUCH_ACCOUNT);
  if (portalOfAccessToken(data.session.access_token) !== portal) {
    await supabase.auth.signOut();
    throw new Error(NO_SUCH_ACCOUNT);
  }
}

/** Thrown by signUpClient when the Supabase project has sign-ups switched off. */
export const SIGNUPS_CLOSED = "Sign-ups are currently closed.";

export class SignupsClosedError extends Error {
  constructor() {
    super(SIGNUPS_CLOSED);
    this.name = "SignupsClosedError";
  }
}

/**
 * Register a client account. The name and company travel as user metadata. Supabase answers an
 * address that is already registered the same way as a new one, so the caller says "check your
 * email" either way and the form cannot be used to find out which accounts exist.
 */
export async function signUpClient(input: {
  fullName: string;
  email: string;
  company: string;
  password: string;
}): Promise<void> {
  const { error } = await getSupabaseClient().auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      data: { full_name: input.fullName, company: input.company },
      emailRedirectTo: `${window.location.origin}/auth/callback`,
    },
  });
  if (!error) return;
  const e = error as { code?: string; message?: string };
  if (e.code === "signup_disabled" || /signups? (not allowed|are disabled|disabled)/i.test(e.message ?? "")) {
    throw new SignupsClosedError();
  }
  if (e.code === "weak_password") throw new Error("That password is too weak. Use a longer one with a mix of characters.");
  if (e.code === "over_email_send_rate_limit" || e.code === "over_request_rate_limit") {
    throw new Error("Too many attempts. Wait a few minutes and try again.");
  }
  throw new Error("We couldn't create the account. Check the details and try again.");
}

export async function signOut(): Promise<void> {
  await getSupabaseClient().auth.signOut();
}

export type SignInProvider = "google";

/** Which provider the person chose, so the callback can name it. sessionStorage. */
export const PROVIDER_KEY = "vidhata-signin-provider";

/**
 * Google sign-in for an existing client account. The browser leaves for the provider and comes
 * back to /auth/callback, which finishes the sign-in (finishProviderSignIn).
 */
export async function signInWithProvider(provider: SignInProvider): Promise<void> {
  try {
    window.sessionStorage.setItem(PROVIDER_KEY, provider);
  } catch {
    // Storage unavailable: the callback assumes Google for the label only.
  }
  const { error } = await getSupabaseClient().auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
    },
  });
  if (error) throw new Error("Couldn't reach the sign-in provider. Try again, or use your email and password.");
}

export type ProviderSignInResult =
  | { kind: "client" }
  /** No account behind that address (backend migration 24 gives it no role). Already signed out. */
  | { kind: "no-account"; name?: string; email?: string }
  | { kind: "failed" };

/**
 * After the provider sends the browser back. Supabase reads the code in the URL itself; this waits
 * for the session and decides where the person goes. An advocate account, or an account with no
 * role, is signed straight out: provider sign-in is for the client portal, and a user with no role
 * is someone who has not been invited yet.
 */
export async function finishProviderSignIn(): Promise<ProviderSignInResult> {
  const supabase = getSupabaseClient();
  const url = new URL(window.location.href);
  const code = url.searchParams.get("code");
  if (url.searchParams.get("error")) return { kind: "failed" };

  let session = (await supabase.auth.getSession()).data.session;
  if (!session && code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return { kind: "failed" };
    session = data.session;
  }
  if (!session) return { kind: "failed" };

  if (portalOfAccessToken(session.access_token) === "client") return { kind: "client" };

  const meta = (session.user.user_metadata ?? {}) as Record<string, unknown>;
  const name = typeof meta.full_name === "string" ? meta.full_name : typeof meta.name === "string" ? meta.name : undefined;
  const email = session.user.email ?? undefined;
  await supabase.auth.signOut();
  return { kind: "no-account", name, email };
}
