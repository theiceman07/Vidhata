// Where the browser connects, for the report-only policy. The same defaults as lib/api/backend.ts.
function origin(url) {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

const connectSources = [
  "'self'",
  origin(process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000"),
  origin(process.env.NEXT_PUBLIC_SUPABASE_URL),
  // Presigned file uploads and downloads: S3 in Mumbai, path or bucket-name address (docs/storage).
  "https://s3.ap-south-1.amazonaws.com",
  "https://*.s3.ap-south-1.amazonaws.com",
].filter(Boolean);

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Enforced: only the site's own pages may frame it, no plugins, no rewritten base address.
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'" },
  // Not enforced: violations are only reported (to the browser console; there is no collector).
  { key: "Content-Security-Policy-Report-Only", value: `script-src 'self'; connect-src ${connectSources.join(" ")}` },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Next writes a NEXT_PUBLIC_ value into the code only when the variable is set. This one must be
  // written in even when it is not, so the preview's sample sign-in is dropped from the bundle
  // (lib/mock/auth.mock.ts).
  env: {
    NEXT_PUBLIC_VIDHATA_PREVIEW_MODE: process.env.NEXT_PUBLIC_VIDHATA_PREVIEW_MODE ?? "",
  },
  // vidhataa.com is the public address. The Vercel preview address serves
  // the same pages and must keep working (backend CORS, runbooks), so it is
  // not redirected; it is kept out of search results instead.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          ...securityHeaders,
        ],
      },
      {
        source: "/:path*",
        has: [{ type: "host", value: "vidhata-pi.vercel.app" }],
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
    ];
  },
};

export default nextConfig;
