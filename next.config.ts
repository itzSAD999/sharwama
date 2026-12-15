import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Hosted demo (Vercel sets VERCEL=1 at build): show "Demo PIN: 0000" on the staff login. Remove for the real trial.
  env: { NEXT_PUBLIC_DEMO_PIN: process.env.NEXT_PUBLIC_DEMO_PIN || (process.env.VERCEL ? "0000" : "") },
  async headers() {
    return [
      {
        // Receipt links carry a secret token: never leak it via Referer.
        source: "/r/:path*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};

export default nextConfig;
