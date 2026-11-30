import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep standalone output for self-hosted/Docker builds; let Vercel use its native Next.js output
  output: process.env.VERCEL ? undefined : "standalone",
  typescript: {
    ignoreBuildErrors: false,
  },
  reactStrictMode: true,
};

export default nextConfig;
