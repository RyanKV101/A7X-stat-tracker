import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    // /profile/setup (#16) became the edit page in #17; the query string (?welcome=1) is kept.
    return [{ source: "/profile/setup", destination: "/profile/edit", permanent: true }];
  },
  images: {
    // Album covers from Spotify (seeded in #8).
    remotePatterns: [{ protocol: "https", hostname: "i.scdn.co", pathname: "/image/**" }],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
