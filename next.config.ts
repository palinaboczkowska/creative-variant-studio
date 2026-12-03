import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Builds a small self-contained server in .next/standalone for the Docker image.
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
