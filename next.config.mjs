/** @type {import('next').NextConfig} */
const nextConfig = {
  // vidhataa.com is the public address. The Vercel preview address serves
  // the same pages and must keep working (backend CORS, runbooks), so it is
  // not redirected; it is kept out of search results instead.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Framing: only vidhataa.com's own pages may frame it. No site is
          // known to embed it (searched both repos, 2 Dec 2026); name any
          // site that does here before it ships. Replaces X-Frame-Options,
          // which cannot list other sites.
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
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
