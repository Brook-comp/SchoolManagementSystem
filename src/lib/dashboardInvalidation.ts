/**
 * src/lib/dashboardInvalidation.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Lightweight in-process store that tracks the last time a teacher's dashboard
 * data was invalidated (i.e. grades were saved or submitted).
 *
 * WHY NOT fetch("/api/…")?
 * ─────────────────────────
 * Calling a relative URL via fetch() inside a Next.js Route Handler runs on
 * the server (Node.js). Node's built-in fetch requires ABSOLUTE URLs — a
 * relative path throws:
 *   TypeError: Only absolute URLs are supported
 * This TypeError, if unhandled, produces a 500 response.
 *
 * The solution is to update the store directly in-process. The dashboard
 * client polls GET /api/teacher/dashboard-invalidate, which reads from this
 * same module, so the result is identical without any HTTP round-trip.
 *
 * USAGE (in any Route Handler):
 *   import { invalidateDashboard } from "@/lib/dashboardInvalidation";
 *   invalidateDashboard(teacherId, "grades_saved");
 */

// ── Singleton guard (survives Next.js HMR re-evaluations) ─────────────────────
declare global {
  // eslint-disable-next-line no-var
  var _dashboardInvalidationStore: Map<number, number> | undefined;
}

const store: Map<number, number> =
  globalThis._dashboardInvalidationStore ??
  (globalThis._dashboardInvalidationStore = new Map<number, number>());

/**
 * Record that the dashboard for `teacherId` needs to be refreshed.
 * Stores the current Unix timestamp (ms).
 * Always synchronous — never throws.
 */
export function invalidateDashboard(teacherId: number, trigger?: string): void {
  store.set(teacherId, Date.now());
  if (process.env.NODE_ENV !== "production") {
    console.log(
      `[dashboardInvalidation] teacher ${teacherId} invalidated` +
      (trigger ? ` (trigger: ${trigger})` : "")
    );
  }
}

/**
 * Return the timestamp (ms) of the last invalidation for `teacherId`,
 * or 0 if never invalidated.
 */
export function getLastInvalidation(teacherId: number): number {
  return store.get(teacherId) ?? 0;
}
