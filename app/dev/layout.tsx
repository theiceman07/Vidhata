import { notFound } from "next/navigation";
import { devPagesEnabled } from "@/lib/devOnly";

/**
 * The /dev pages are galleries and fixtures for building the product, not part of it. They answer
 * only under `next dev` (NODE_ENV "development"); any other build answers them with a 404, whatever
 * the preview flag says. (robots.txt also asks crawlers to skip /dev, which keeps nobody out.)
 */
export default function DevLayout({ children }: { children: React.ReactNode }) {
  if (!devPagesEnabled()) notFound();
  return children;
}
