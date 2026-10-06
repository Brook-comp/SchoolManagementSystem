/**
 * GET /api/teacher/homeroom
 * ─────────────────────────────────────────────────────────────────────────────
 * Returns the homeroom class details + full student roster with parent contacts
 * for the authenticated teacher.
 *
 * 403  if the teacher has no homeroom assignment.
 * 200  { class, students }
 */
import { NextResponse }  from "next/server";
import { query }         from "@/lib/db";
import { getAuthUser }   from "@/lib/auth";

export const dynamic = "force-dynamic";

interface HomeroomRow {
  homeroom_class_id:  number | null;
  homeroom_class_name: string | null;
  homeroom_section:    string | null;
}

interface StudentRow {
  user_id:                  number;
  name:                     string;           // from users.name
  first_name:               string;
  middle_name:              string | null;
  last_name:                string;
  gender:                   string;
  roll_number:              number | null;
  guardian_name:            string;
  guardian_relationship:    string;
  guardian_phone_primary:   string;
  guardian_phone_secondary: string | null;
  subcity_address:          string | null;
  emergency_contact_phone:  string | null;
}

export async function GET() {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const profileRows = await query<HomeroomRow[]>(`
      SELECT tp.homeroom_class_id,
             c.name    AS homeroom_class_name,
             c.section AS homeroom_section
      FROM   teacher_profiles tp
      LEFT JOIN classes c ON c.id = tp.homeroom_class_id
      WHERE  tp.user_id = ?
      LIMIT  1
    `, [user.id]);

    const profile = profileRows[0] ?? null;

    if (!profile?.homeroom_class_id) {
      return NextResponse.json(
        { error: "You are not assigned as a homeroom teacher for any class." },
        { status: 403 }
      );
    }

    const classId = profile.homeroom_class_id;

    const students = await query<StudentRow[]>(`
      SELECT
        sp.user_id,
        u.name,
        sp.first_name,
        sp.middle_name,
        sp.last_name,
        sp.gender,
        sp.roll_number,
        sp.guardian_name,
        sp.guardian_relationship,
        sp.guardian_phone_primary,
        sp.guardian_phone_secondary,
        sp.subcity_address,
        sp.emergency_contact_phone
      FROM   student_profiles sp
      JOIN   users u ON u.id = sp.user_id
      WHERE  sp.class_id = ?
      ORDER  BY sp.roll_number ASC, sp.first_name ASC
    `, [classId]);

    return NextResponse.json({
      class: {
        id:      classId,
        name:    profile.homeroom_class_name,
        section: profile.homeroom_section,
      },
      students: Array.isArray(students) ? students : [],
    });
  } catch (err) {
    console.error("[teacher/homeroom GET]", err);
    return NextResponse.json({ error: "Failed to load homeroom data" }, { status: 500 });
  }
}
