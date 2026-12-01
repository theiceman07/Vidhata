import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { adminAccess } from "@/lib/config/admin";

// Not linked from the site, and not for search engines.
export const metadata: Metadata = { title: "Team sign in", robots: { index: false, follow: false } };

/** The team sign-in is a closed door like /admin: it answers 404 anywhere but a development server. */
export default function AdminLoginLayout({ children }: { children: React.ReactNode }) {
  if (adminAccess() !== "development-preview") notFound();
  return children;
}
