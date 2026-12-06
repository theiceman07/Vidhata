import { notFound } from "next/navigation";
import { demoEnabled } from "@/lib/api/source";

/** Everything under /demo exists only in a demo build. */
export default function DemoLayout({ children }: { children: React.ReactNode }) {
  if (!demoEnabled()) notFound();
  return <main className="mx-auto w-full max-w-4xl px-5 py-8">{children}</main>;
}
