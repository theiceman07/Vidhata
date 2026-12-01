import type { Metadata } from "next";
import { adminAccess } from "@/lib/config/admin";
import { notFound } from "next/navigation";
import Link from "next/link";
import { BrandLogo } from "@/components/shared/brand-logo";
import { Icon } from "@/components/shared/icon";
import { AdminOperationsView } from "@/components/domain/admin-operations";

export const metadata: Metadata = { title: "Operations", robots: { index: false, follow: false } };

export default function AdminOperationsPage() {
  // Checked here as well as in the layout, so the page cannot be reached on its own.
  if (adminAccess() !== "development-preview") notFound();
  return (
    <main className="w-full px-4 pb-6 md:px-8">
      {/* 1. Top bar: where this is, and the way out. */}
      <div className="-mx-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-2.5 md:-mx-8 md:px-8">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <Link
            href="/"
            aria-label="Vidhataa home"
            className="inline-flex min-h-9 items-center rounded-control text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <BrandLogo size="sm" />
          </Link>
          <span aria-hidden className="h-4 w-px bg-line" />
          <p className="text-meta text-muted-fg">Admin · development preview</p>
        </div>
        <Link
          href="/dashboard"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line px-4 text-meta font-medium text-ink transition-colors hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Icon name="arrow_back" size={18} />
          Back to workspace
        </Link>
      </div>
      {/* 2 and 3. The title band and its note are drawn by the view, which owns the refresh state. */}
      <div className="mt-4">
        <AdminOperationsView />
      </div>
    </main>
  );
}
