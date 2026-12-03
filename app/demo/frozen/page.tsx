import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shared/page-header";
import { listFrozen } from "@/lib/demo/frozenFiles";

export const metadata: Metadata = { title: "Saved demo outputs", robots: { index: false, follow: false } };

export default function FrozenListPage() {
  const files = listFrozen();
  return (
    <>
      <PageHeader title="Saved demo outputs" description="Read only. Saved when this demo was built, so these pages do not depend on the live service." />
      {files.length === 0 ? (
        <p className="mt-6 text-body text-ink">No saved outputs in this build.</p>
      ) : (
        <ul className="mt-6 space-y-2">
          {files.map(({ slot, output }) => (
            <li key={slot} className="rounded-card bg-surface p-4">
              <Link href={`/demo/frozen/${slot}`} className="link text-body">
                {slot}
              </Link>
              <p className="text-meta text-muted-fg">
                {output ? `${output.file} · ${output.contractType}` : "This file could not be read."}
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
