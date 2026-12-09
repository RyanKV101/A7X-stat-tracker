import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    // Query strings are kept (?welcome=1, ?email=…). Browsers keep the #hash across a redirect;
    // old hashes like /account#listening-data are forwarded by `LegacyHashRedirect` (#37).
    return [
      // /profile/setup (#16) became the edit page in #17.
      { source: "/profile/setup", destination: "/profile/edit", permanent: true },
      // Account settings moved to /settings/<section> in #37. Not permanent, so it can change.
      { source: "/account", destination: "/settings/security", permanent: false },
      { source: "/settings", destination: "/settings/security", permanent: false },
    ];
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
