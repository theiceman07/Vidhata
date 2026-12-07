import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// QA 4.1: /robots.txt used to 404. Portal routes carry client/advocate
// data behind a (non-existent) auth layer — Disallow them regardless, so
// nothing there is indexable even while auth doesn't exist yet.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/pricing", "/login", "/advocate-login", "/terms", "/privacy"],
      disallow: [
        "/documents",
        "/new",
        "/queue",
        "/profile",
        "/review",
        "/dev",
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
