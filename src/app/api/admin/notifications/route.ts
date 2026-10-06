/**
 * GET /api/admin/notifications
 * ─────────────────────────────────────────────────────────────────────────────
 * Returns the 20 most-recent activity_log rows for the admin notification feed.
 * Responds with an empty array (never mock data) when the table has no rows.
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
  created_at:  string;         // ISO string from MySQL
}

export async function GET() {
  const user = getAuthUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const rows = await query<NotificationRow[]>(
      `SELECT id, actor_name, action, label, target_type, target_id,
              created_at
       FROM   activity_log
       ORDER  BY created_at DESC
       LIMIT  20`
    );

    // Normalise the created_at to ISO string regardless of what mysql2 returns
    const normalised = (Array.isArray(rows) ? rows : []).map(r => ({
      ...r,
      created_at:
        // mysql2 may return a Date object or a string depending on the driver config
        (r.created_at as unknown) instanceof Date
          ? (r.created_at as unknown as Date).toISOString()
          : String(r.created_at),
    }));

    return NextResponse.json(normalised);
  } catch (err) {
    console.error("[GET /api/admin/notifications]", err);
    // Return empty feed on error — never expose stack traces to the client
    return NextResponse.json([]);
  }
}
