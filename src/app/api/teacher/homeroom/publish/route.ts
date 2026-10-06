/**
 * POST /api/teacher/homeroom/publish
 * ─────────────────────────────────────────────────────────────────────────────
 * Publishes report cards for a homeroom class to students and parents.
 *
 * Body: { class_id: number }
 *
 * Guards:
 *   1. Teacher must be the homeroom teacher for the class
 *   2. Grades must be locked (grades_locked = 1)
 *   3. Ranks must have been computed (at least one student has average > 0)
 *   4. Class must not already be published
 *
 * On success:
 *   - Updates classes.status = 'published', classes.published_at = NOW()
 *   - Logs activity as "published_report_cards"
 *   - Returns 200 { success: true, published_at }
 */
import { NextRequest, NextResponse } from "next/server";
import { query }       from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import { logActivity } from "@/lib/activityLog";

export const dynamic = "force-dynamic";

interface HomeroomRow      { homeroom_class_id: number | null }
interface ClassRow         { grades_locked: number; name: string; section: string; status: string; published_at: string | null }
interface RanksComputedRow { has_ranks: number }

export async function POST(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: { class_id?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { class_id } = body;
  if (!class_id || typeof class_id !== "number") {
    return NextResponse.json({ error: "class_id (number) is required" }, { status: 400 });
  }

  try {
    // ── 1. Confirm homeroom teacher ──────────────────────────────────────────
    const profileRows = await query<HomeroomRow[]>(
      "SELECT homeroom_class_id FROM teacher_profiles WHERE user_id = ? LIMIT 1",
      [user.id]
    );
    if (!profileRows.length || profileRows[0].homeroom_class_id !== class_id) {
      return NextResponse.json(
        { error: "You are not the homeroom teacher for this class." },
        { status: 403 }
      );
    }

    // ── 2. Fetch class + verify locked ───────────────────────────────────────
    const classRows = await query<ClassRow[]>(
      `SELECT grades_locked, name, section, status, published_at
       FROM classes WHERE id = ? LIMIT 1`,
      [class_id]
    );
    if (!classRows.length) {
      return NextResponse.json({ error: "Class not found." }, { status: 404 });
    }
    const classData = classRows[0];

    if (!classData.grades_locked) {
      return NextResponse.json(
        { error: "Cannot publish report cards: grades are not locked. Please lock grades first." },
        { status: 400 }
      );
    }

    // ── 3. Verify ranks computed ─────────────────────────────────────────────
    const ranksRows = await query<RanksComputedRow[]>(
      `SELECT COUNT(DISTINCT student_id) > 0 AS has_ranks
       FROM grades
       WHERE class_id = ? AND average > 0`,
      [class_id]
    );
    if (!ranksRows.length || !ranksRows[0].has_ranks) {
      return NextResponse.json(
        { error: "Cannot publish report cards: ranks have not been computed yet. Run 'Calculate Semester / Yearly Ranks' first." },
        { status: 400 }
      );
    }

    // ── 4. Already published guard ───────────────────────────────────────────
    if (classData.status === "published") {
      return NextResponse.json(
        { error: "Report cards for this class have already been published.", published_at: classData.published_at },
        { status: 400 }
      );
    }

    // ── 5. Publish ───────────────────────────────────────────────────────────
    await query(
      "UPDATE classes SET status = 'published', published_at = NOW() WHERE id = ?",
      [class_id]
    );

    const publishedAt = new Date().toISOString().slice(0, 19).replace("T", " ");
    const classLabel  = `${classData.name} – Sec ${classData.section}`;

    // ── 6. Activity log ──────────────────────────────────────────────────────
    await logActivity({
      actorId:    user.id,
      actorName:  user.name,
      action:     "published_report_cards",
      label:      `Published report cards for ${classLabel} to students & parents`,
      targetType: "class",
      targetId:   class_id,
    });

    return NextResponse.json({ success: true, published_at: publishedAt });

  } catch (err) {
    console.error("[publish] handler error:", (err as Error).message);
    return NextResponse.json(
      { error: "Failed to publish report cards. Please try again." },
      { status: 500 }
    );
  }
}
