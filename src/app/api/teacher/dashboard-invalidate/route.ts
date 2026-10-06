import { NextRequest, NextResponse } from "next/server";
import { getAuthUser }          from "@/lib/auth";
import { invalidateDashboard, getLastInvalidation } from "@/lib/dashboardInvalidation";

/**
 * POST /api/teacher/dashboard-invalidate
 * ─────────────────────────────────────────────────────────────────────────────
 * Manually trigger a dashboard invalidation (e.g. from a client action).
 * Grade-save and grade-submit routes call invalidateDashboard() directly
 * in-process, so they never need to POST here — this endpoint exists for
 * any future client-driven invalidation or manual testing.
 */

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let trigger: string | undefined;
  try {
    const body = await req.json();
    trigger = (body as { trigger?: string }).trigger;
  } catch {
    // Body is optional — ignore parse errors
  }

  invalidateDashboard(user.id, trigger);

  return NextResponse.json({
    success:   true,
    timestamp: getLastInvalidation(user.id),
    message:   "Dashboard state invalidated successfully",
  });
}

/**
 * GET /api/teacher/dashboard-invalidate?last_check=<timestamp_ms>
 * ─────────────────────────────────────────────────────────────────────────────
 * Client dashboard polls this every 30 s. Returns { should_refresh: true }
 * when grades were saved/submitted after `last_check`.
 */
export async function GET(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const lastCheck       = parseInt(req.nextUrl.searchParams.get("last_check") ?? "0", 10);
  const lastInvalidation = getLastInvalidation(user.id);

  return NextResponse.json({
    should_refresh:    lastInvalidation > lastCheck,
    last_invalidation: lastInvalidation,
    current_timestamp: Date.now(),
  });
}
