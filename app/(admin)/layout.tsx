import { notFound } from "next/navigation";
import { AdminGate } from "@/components/shared/admin-gate";
import { adminAccess } from "@/lib/config/admin";

/**
 * The admin area. The backend has no admin role and no MFA is turned on, so this door is
 * closed (404) everywhere except a development server. See .local-patches/admin-page1.md.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  if (adminAccess() !== "development-preview") notFound();
  return (
    <div className="min-h-screen bg-paper">
      <AdminGate>{children}</AdminGate>
    </div>
  );
}
