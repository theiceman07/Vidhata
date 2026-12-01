"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthScreen } from "@/components/shared/auth-screen";
import { Icon } from "@/components/shared/icon";
import { PasswordInput } from "@/components/shared/password-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { backendDataEnabled } from "@/lib/api/source";
import { mockCredentialsAccepted } from "@/lib/auth/mock-credentials";
import { safeAdminNext } from "@/lib/portalGate";
import { useSession } from "@/lib/session";

const MAX_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 30;

/**
 * Team sign in (mock). The same shape as /advocate-login: a username, a password, five wrong tries
 * and a thirty-second lockout. A good sign-in sets the mock "admin" role in the preview session and
 * goes to /admin (or the ?next= address inside /admin). Nothing here is a real credential check:
 * the server has no admin role (see components/shared/admin-gate.tsx).
 */
export default function AdminLoginPage() {
  const router = useRouter();
  const { setRole } = useSession();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);

  const locked = lockedUntil !== null && Date.now() < lockedUntil;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (locked) return;
    if (mockCredentialsAccepted(username, password)) {
      setError("");
      // setRole overwrites any client or advocate role left in storage.
      setRole("admin");
      router.push(safeAdminNext(new URLSearchParams(window.location.search).get("next")));
      return;
    }
    setError("Those details do not match a team account.");
    setPassword("");
    const next = attempts + 1;
    setAttempts(next);
    if (next >= MAX_ATTEMPTS) {
      setLockedUntil(Date.now() + LOCKOUT_SECONDS * 1000);
      setAttempts(0);
    }
  }

  const mockChip = (
    <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-control border-2 border-dashed border-ink/60 bg-move-tint px-4 py-2.5">
      <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-dashed border-ink/60 bg-surface px-3 py-0.5 text-meta font-medium text-ink">
        <Icon name="description" size={18} />
        Mock
      </span>
      <span className="min-w-0 flex-1 text-meta font-medium text-ink">
        Mock sign-in. Real admin access needs an admin role on the server.
      </span>
    </div>
  );

  if (backendDataEnabled()) {
    // TODO(backend): no admin role exists on the server, so there is nothing real to sign in to.
    return (
      <AuthScreen portal="admin" title="Team sign in" intro="For Vidhataa operations staff only.">
        {mockChip}
        <p className="text-body text-ink">Team sign-in is not available yet.</p>
        <Button asChild className="mt-6 w-full">
          <Link href="/">Go to home</Link>
        </Button>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen portal="admin" title="Team sign in" intro="For Vidhataa operations staff only.">
      {mockChip}
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <div>
          <Label htmlFor="admin-username">Username</Label>
          <Input
            id="admin-username"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            aria-describedby={error ? "admin-login-error" : undefined}
          />
        </div>
        <div>
          <Label htmlFor="admin-password">Password</Label>
          <PasswordInput
            id="admin-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            aria-describedby={error ? "admin-login-error" : undefined}
          />
        </div>

        {error && (
          <p id="admin-login-error" role="alert" aria-live="polite" className="text-small text-ink">
            {error}
          </p>
        )}
        {locked && (
          <p role="alert" aria-live="polite" className="text-small text-ink">
            Too many attempts. Try again in {LOCKOUT_SECONDS} seconds.
          </p>
        )}

        <Button type="submit" size="lg" className="w-full" disabled={locked}>
          Sign in
        </Button>
      </form>
    </AuthScreen>
  );
}
