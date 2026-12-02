// The one public address of the site. Canonical tags, sitemap.xml,
// robots.txt and social cards all point here, so search engines credit
// vidhataa.com and not the Vercel preview address that serves the same
// pages (see next.config.mjs for the noindex header on that host).
export const SITE_URL = "https://vidhataa.com";
export const SITE_NAME = "Vidhataa";
const CARD_ALT = "Vidhataa. AI drafts. Advocates decide.";

// One call per public page: its title, description and canonical path,
// repeated into the Open Graph and Twitter cards so a shared link shows
// that page and not the homepage. A page that sets openGraph replaces the
// root one, so the card images from app/opengraph-image.tsx and
// app/twitter-image.tsx are named again here.
export function pageMetadata({
  title,
  description,
  path,
}: {
  title: string;
  description: string;
  path: string;
}) {
  const fullTitle = `${title} · ${SITE_NAME}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title: fullTitle,
      description,
      url: path,
      siteName: SITE_NAME,
      locale: "en_IN",
      type: "website" as const,
      images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: CARD_ALT }],
    },
    twitter: {
      card: "summary_large_image" as const,
      title: fullTitle,
      description,
      images: [{ url: "/twitter-image", width: 1200, height: 630, alt: CARD_ALT }],
    },
  };
}
