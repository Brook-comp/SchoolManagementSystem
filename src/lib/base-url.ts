/**
 * src/lib/base-url.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Centralised base-URL resolver for both server-side and client-side code.
 *
 * Priority order (first defined wins):
 *   1. NEXT_PUBLIC_APP_URL  — explicitly set production URL (recommended)
 *   2. NEXTAUTH_URL         — legacy / NextAuth compat
 *   3. VERCEL_URL           — auto-injected by Vercel (not set on VPS, ignored)
 *   4. Empty string         — Next.js relative-URL safe on same-origin requests
 *
 * USAGE:
 *   // Server component or API route — absolute URL not needed for same-origin
 *   import { getBaseUrl } from "@/lib/base-url";
 *   const url = `${getBaseUrl()}/api/some-route`;
 *
 * NOTE: Client-side fetch with a relative path (e.g. "/api/foo") always works
 * in the browser without a base URL. Only server-side fetch() REQUIRES an
 * absolute URL on Node ≥18. On a single-server VPS deployment where the
 * Next.js app is the only service, keep all server-side data fetching in
 * Server Components via direct DB/lib calls rather than self-fetching HTTP.
 */

/**
 * Returns the absolute base URL of the application (no trailing slash).
 * Safe to call on both server and client.
 */
export function getBaseUrl(): string {
  // Explicit production URL — always prefer this on VPS
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  }

  // NextAuth compat — typically set to the same value
  if (process.env.NEXTAUTH_URL) {
    return process.env.NEXTAUTH_URL.replace(/\/$/, "");
  }

  // Vercel auto-injection (not present on VPS — ignored gracefully)
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }

  // Browser: use window.location.origin (relative paths work automatically)
  if (typeof window !== "undefined") {
    return window.location.origin;
  }

  // Server with no env var: return empty string so relative paths like
  // "/api/foo" work in same-process calls. If you need absolute URLs on the
  // server, set NEXT_PUBLIC_APP_URL in your .env.
  return "";
}

/**
 * Build an absolute API URL for server-side fetch() calls.
 * Throws a descriptive error in production if no base URL is configured.
 *
 * @example
 *   const data = await fetch(apiUrl("/api/academic-calendar/years")).then(r => r.json());
 */
export function apiUrl(path: string): string {
  const base = getBaseUrl();

  if (!base && process.env.NODE_ENV === "production") {
    throw new Error(
      `[base-url] Cannot build absolute API URL for "${path}". ` +
      `Set NEXT_PUBLIC_APP_URL in your .env (e.g. https://your-domain.com).`
    );
  }

  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return base ? `${base}${cleanPath}` : cleanPath;
}
