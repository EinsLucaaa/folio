import type { NextConfig } from "next";

const developmentEval = process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";

// Strict by design. Scripts and styles come from this origin only (Next.js needs inline bootstrap scripts and styles),
// nothing is framed, nothing posts anywhere else. Documentation may embed images from any https address.
const policy = `default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self' data: https:; media-src 'self' https:; font-src 'self' data:; object-src 'none'; script-src 'self' 'unsafe-inline'${developmentEval}; style-src 'self' 'unsafe-inline'; worker-src 'self'; connect-src 'self'; manifest-src 'self'`;

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: ["127.0.0.1"],
  poweredByHeader: false,
  devIndicators: false,
  agentRules: false,
  async rewrites() {
    // `/guide/setup.md` is the Markdown of `/guide/setup`.
    return { beforeFiles: [{ source: "/:path+.md", destination: "/raw/:path+" }], afterFiles: [], fallback: [] };
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Content-Security-Policy", value: policy },
        ],
      },
      {
        // The admin area, the setup wizard and the API are never cached or indexed.
        source: "/:area(admin|setup|api)/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store, max-age=0" }, { key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default nextConfig;
