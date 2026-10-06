/**
 * POST /api/teacher/homeroom/announce
 * ─────────────────────────────────────────────────────────────────────────────
 * Publishes an announcement targeted to the students in this teacher's
 * homeroom class.  Reuses the existing announcements table.
 *
 * Body: { title: string; content: string }
 */
import { NextRequest, NextResponse } from "next/server";
import { query }                     from "@/lib/db";
import { getAuthUser }               from "@/lib/auth";
import { logActivity }               from "@/lib/activityLog";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  // Confirm teacher has a homeroom class
  const profile = await query<{ homeroom_class_id: number | null; class_name?: string; section?: string }[]>(`
    SELECT tp.homeroom_class_id,
           c.name    AS class_name,
           c.section AS section
    FROM   teacher_profiles tp
    LEFT JOIN classes c ON c.id = tp.homeroom_class_id
    WHERE  tp.user_id = ?
    LIMIT  1
  `, [user.id]);

  if (!profile[0]?.homeroom_class_id) {
    return NextResponse.json({ error: "No homeroom class assigned." }, { status: 403 });
  }

  let body: { title?: string; content?: string };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const title   = (body.title   ?? "").trim();
  const content = (body.content ?? "").trim();
  if (!title)   return NextResponse.json({ error: "Title is required."   }, { status: 400 });
  if (!content) return NextResponse.json({ error: "Content is required." }, { status: 400 });

  // Insert as a student-targeted announcement
  await query(
    `INSERT INTO announcements (title, content, target_role) VALUES (?, ?, 'student')`,
    [title, content]
  );

  const classLabel = `${profile[0].class_name ?? ""} – Sec ${profile[0].section ?? ""}`;
  await logActivity({
    actorId:    user.id,
    actorName:  user.name,
    action:     "published_announcement",
    label:      `Homeroom teacher posted "${title}" to ${classLabel}`,
    targetType: "announcement",
  });

  return NextResponse.json({ success: true }, { status: 201 });
}
