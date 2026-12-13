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

  let body: { class_id?: number; semester?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { class_id } = body;
  const semester = body.semester === "2" ? "2" : body.semester === "yearly" ? "yearly" : "1";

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

    // ── 3. Verify ranks computed for this semester ───────────────────────────
    const semestersToCheck = semester === "yearly" ? ["1", "2"] : [semester];

    for (const sem of semestersToCheck) {
      const ranksRows = await query<RanksComputedRow[]>(
        `SELECT COUNT(DISTINCT student_id) > 0 AS has_ranks
         FROM grades WHERE class_id = ? AND semester = ? AND average > 0`,
        [class_id, sem]
      );
      if (!ranksRows.length || !ranksRows[0].has_ranks) {
        return NextResponse.json(
          { error: `Cannot publish: ranks have not been computed for Semester ${sem}. Run 'Calculate Ranks' first.` },
          { status: 400 }
        );
      }
    }

    // ── 4. Already published guard ────────────────────────────────────────────
    if (semester === "yearly") {
      // Both semesters must have been individually published first
      for (const sem of ["1", "2"]) {
        const semPub = await query<{ cnt: number }[]>(
          `SELECT COUNT(*) AS cnt FROM grades WHERE class_id=? AND semester=? AND COALESCE(status,'draft')='published'`,
          [class_id, sem]
        );
        if (Number(semPub[0]?.cnt ?? 0) === 0) {
          return NextResponse.json(
            { error: `Cannot publish yearly: Semester ${sem} has not been published yet. Publish each semester first.` },
            { status: 400 }
          );
        }
      }
    } else {
      const alreadyPublished = await query<{ cnt: number }[]>(
        `SELECT COUNT(*) AS cnt FROM grades WHERE class_id=? AND semester=? AND COALESCE(status,'draft')='published'`,
        [class_id, semester]
      );
      if (Number(alreadyPublished[0]?.cnt ?? 0) > 0) {
        return NextResponse.json(
          { error: `Semester ${semester} report cards for this class have already been published.` },
          { status: 400 }
        );
      }
    }

    // ── 5. Publish ────────────────────────────────────────────────────────────
    if (semester !== "yearly") {
      await query(
        `UPDATE grades SET status = 'published'
         WHERE class_id = ? AND semester = ? AND COALESCE(status,'draft') IN ('draft','submitted')`,
        [class_id, semester]
      );
    }
    // For yearly: individual semesters are already published; just update classes.status
    await query(
      "UPDATE classes SET status = 'published', published_at = NOW() WHERE id = ?",
      [class_id]
    );

    const publishedAt = new Date().toISOString().slice(0, 19).replace("T", " ");
    const classLabel  = `${classData.name} – Sec ${classData.section}`;
    const semLabel    = semester === "yearly" ? "Yearly Cumulative" : semester === "1" ? "Semester I" : "Semester II";

    // ── 6. Activity log ──────────────────────────────────────────────────────
    await logActivity({
      actorId:    user.id,
      actorName:  user.name,
      action:     "published_report_cards",
      label:      `Published ${semLabel} report cards for ${classLabel} to students & parents`,
      targetType: "class",
      targetId:   class_id,
    });

    return NextResponse.json({ success: true, published_at: publishedAt, semester });

  } catch (err) {
    console.error("[publish] handler error:", (err as Error).message);
    return NextResponse.json(
      { error: "Failed to publish report cards. Please try again." },
      { status: 500 }
    );
  }
}
