"use client";

import { PortalGate } from "@/components/shared/portal-gate";
import { backendDataEnabled } from "@/lib/api/source";

/**
 * The door to /admin, in the preview only.
 *
 * Mock mode: a session must be the mock "admin" role (set by /admin-login). Nobody signed in goes
 * to /admin-login?next=..., and a client or advocate sees "This page isn't available to your account".
 * That is presentation, like every preview role (SECURITY-PREVIEW.md): it protects nothing.
 *
 * Backend mode: TODO(backend). The server has no admin role yet (user_role is startup_user or
 * lawyer), so there is nothing real to check and this does NOT pretend to. It keeps the behaviour
 * it had: the page opens, and app/(admin)/layout.tsx still answers 404 anywhere but a development
 * server. When the backend adds an admin role, check it from the verified token here (and on every
 * admin route on the server) instead of rendering the children unchecked.
 */
export function AdminGate({ children }: { children: React.ReactNode }) {
  if (backendDataEnabled()) return <>{children}</>;
  return <PortalGate portal="admin">{children}</PortalGate>;
}
