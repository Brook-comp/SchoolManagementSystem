/**
 * GET /api/notifications
 * ─────────────────────────────────────────────────────────────────────────────
 * Role-agnostic activity feed used by every portal (admin, teacher, student).
 * Identical query to /api/admin/notifications but accepts any authenticated
 * user — fixes the 403 errors that teacher/student headers were generating.
 */
import { NextResponse } from "next/server";
import { query }        from "@/lib/db";
import { getAuthUser }  from "@/lib/auth";

export const dynamic = "force-dynamic";

export interface NotificationRow {
  id:          number;
  actor_name:  string;
  action:      string;
  label:       string;
  target_type: string | null;
  target_id:   number | null;
  created_at:  string;
}

export async function GET() {
  // Any authenticated user may read the activity feed
  const user = getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const rows = await query<NotificationRow[]>(
      `SELECT id, actor_name, action, label, target_type, target_id, created_at
       FROM   activity_log
       ORDER  BY created_at DESC
       LIMIT  20`
    );

    const normalised = (Array.isArray(rows) ? rows : []).map(r => ({
      ...r,
      created_at:
        (r.created_at as unknown) instanceof Date
          ? (r.created_at as unknown as Date).toISOString()
          : String(r.created_at),
    }));

    return NextResponse.json(normalised);
  } catch (err) {
    console.error("[GET /api/notifications]", err);
    return NextResponse.json([]);
  }
}
