const LOCAL_URL = "http://localhost:3000";

function withProtocol(host: string): string {
  return host.startsWith("http") ? host : `https://${host}`;
}

/**
 * Absolute base URL of the running app, without a trailing slash.
 * Used for metadata, auth redirects and links in emails.
 *
 * 1. `NEXT_PUBLIC_SITE_URL` when set (production domain, local dev)
 * 2. On Vercel production: the project's production domain
 * 3. On Vercel previews: the stable branch URL (e.g. the `Development` alias),
 *    falling back to the unique deployment URL
 * 4. `http://localhost:3000`
 *
 * The NEXT_PUBLIC_VERCEL_* vars are system env vars Vercel exposes to Next.js
 * automatically. They're read literally so Next.js can inline them.
 */
function resolveSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return withProtocol(explicit);

  const productionHost = process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL;
  if (process.env.NEXT_PUBLIC_VERCEL_ENV === "production" && productionHost) {
    return withProtocol(productionHost);
  }

  const previewHost =
    process.env.NEXT_PUBLIC_VERCEL_BRANCH_URL ?? process.env.NEXT_PUBLIC_VERCEL_URL;
  if (previewHost) return withProtocol(previewHost);

  return LOCAL_URL;
}

export const siteUrl = resolveSiteUrl().replace(/\/+$/, "");
