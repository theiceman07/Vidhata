import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// QA 4.1: /sitemap.xml used to 404. Only marketing pages — the portal
// carries client/advocate data and is Disallow'd in robots.ts.
export default function sitemap(): MetadataRoute.Sitemap {
  const base = SITE_URL;
  const now = new Date();
  return [
    { url: `${base}/`, lastModified: now, priority: 1 },
    { url: `${base}/pricing`, lastModified: now, priority: 0.8 },
    { url: `${base}/sample`, lastModified: now, priority: 0.6 },
    { url: `${base}/contracts`, lastModified: now, priority: 0.6 },
    { url: `${base}/scope`, lastModified: now, priority: 0.5 },
    { url: `${base}/security`, lastModified: now, priority: 0.5 },
  ];
}
