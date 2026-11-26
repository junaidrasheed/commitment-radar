import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Recorded runs are read from disk by /api/recorded/[id]; include them in the deployment trace.
  outputFileTracingIncludes: { "/api/recorded/*": ["./data/recorded/**"] },
};

export default nextConfig;
