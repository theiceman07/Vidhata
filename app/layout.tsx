import { SkipLink } from "@/components/shared/skip-link";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import { FONT_VARIABLES } from "./fonts";
import { SessionProvider } from "@/lib/session";
import { Toaster } from "@/components/ui/sonner";
import { ConsentBanner } from "@/components/shared/consent-banner";
import { MATERIAL_SYMBOLS_HREF } from "@/components/shared/icon";
import { hexOf } from "@/lib/palette";
import { SITE_NAME, SITE_URL } from "@/lib/site";

// QA 4.1: every route used to share one <title>/description with no
// robots.txt or sitemap.xml. metadataBase + a title template let each
// route (app/(public)/*) set its own unique metadata below; see
// app/robots.ts and app/sitemap.ts for the crawler files.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
  title: {
    default: "Vidhataa · AI-drafted, advocate-verified contracts for India",
    template: "%s · Vidhataa",
  },
  description:
    "Vidhataa drafts contracts for Indian startups and MSMEs, screens them against Indian statute, and a named advocate signs off on every finding before you sign.",
  openGraph: {
    title: "Vidhataa · AI-drafted, advocate-verified contracts for India",
    description:
      "Vidhataa drafts contracts for Indian startups and MSMEs, screens them against Indian statute, and a named advocate signs off on every finding before you sign.",
    siteName: SITE_NAME,
    url: SITE_URL,
    locale: "en_IN",
    type: "website",
  },
  // The card image itself comes from app/opengraph-image.tsx and
  // app/twitter-image.tsx.
  twitter: {
    card: "summary_large_image",
    title: "Vidhataa · AI-drafted, advocate-verified contracts for India",
    description:
      "Vidhataa drafts contracts for Indian startups and MSMEs, screens them against Indian statute, and a named advocate signs off on every finding before you sign.",
  },
};

// The browser chrome takes the accent: the one colour the product uses,
// shown where the product meets the operating system.
export const viewport: Viewport = {
  themeColor: hexOf("bg-canvas", "light"),
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // Browser extensions write attributes onto <html> (the screenshot shows
    // data-qb-installed) before React hydrates. Suppress the mismatch on this
    // element only; it does not reach the children.
    <html
      lang="en"
      className={`${FONT_VARIABLES} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Material Symbols Outlined, subset to the names the product
            uses. See components/shared/icon.tsx. */}
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href={MATERIAL_SYMBOLS_HREF} />
      </head>
      {/* The column is what keeps a short page's footer at the bottom.
          Children stretch to it by default, but a child that centres
          itself with `mx-auto` would otherwise shrink to its own content
          width — which is how every section on the landing page ended up
          narrower than the canvas it was given. `items-stretch` is the
          default; `[&>*]:w-full` is what holds it against auto margins.
          The rule sits on an inner column, not on body: menus, popovers
          and tooltips mount straight into body, and a full-width
          positioning wrapper throws them to the left edge. */}
      <body className="relative flex min-h-full flex-col">
        <SkipLink />
        <SessionProvider>
          <div className="flex flex-1 flex-col [&>*]:w-full">{children}</div>
          {/* Top centre, below the preview banner: a toast sits over the
              corner a decision was just taken in, and in the workspace that
              corner holds the next decision's buttons. */}
          <Toaster position="top-center" offset={44} mobileOffset={44} />
          <ConsentBanner />
        </SessionProvider>
      </body>
    </html>
  );
}
