const LOCAL_URL = "http://localhost:3000";

function withProtocol(host: string): string {
  return host.startsWith("http") ? host : `https://${host}`;
}

function isLocalUrl(url: string): boolean {
  return /^(https?:\/\/)?(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/|$)/i.test(url.trim());
}

/**
 * Absolute base URL of the running app, without a trailing slash.
 * Used for metadata, auth redirects and links in emails.
 *
 * 1. `NEXT_PUBLIC_SITE_URL` when set (production domain, local dev); a localhost value is ignored
 *    on Vercel
 * 2. On Vercel production: the project's production domain
 * 3. On Vercel previews: the stable branch URL (e.g. the `Development` alias),
 *    falling back to the unique deployment URL
 * 4. `http://localhost:3000`
 *
 * The NEXT_PUBLIC_VERCEL_* vars are system env vars Vercel exposes to Next.js
 * automatically. They're read literally so Next.js can inline them.
 */
function resolveSiteUrl(): string {
  // On Vercel a localhost value is always a mistake (e.g. copied from `.env.local`); it would put
  // localhost links in the verification emails, so fall through to Vercel's own URLs instead.
  const onVercel = Boolean(process.env.NEXT_PUBLIC_VERCEL_ENV);
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit && !(onVercel && isLocalUrl(explicit))) return withProtocol(explicit);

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
