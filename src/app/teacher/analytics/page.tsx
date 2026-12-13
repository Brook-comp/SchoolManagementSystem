import { getAuthUser } from "@/lib/auth";
import { query }       from "@/lib/db";
import TeacherAnalyticsClient from "@/components/TeacherAnalyticsClient";

/**
 * Teacher Analytics page — server component wrapper.
 *
 * Reads the authenticated teacher's ID and homeroom_class_id from the DB
 * server-side and passes them as props to the client component.
 *
 * homeroomClassId is non-null when the teacher is assigned as a homeroom
 * teacher; the client uses it to lock the section filter to that class and
 * hide cross-section comparison charts.
 */
export const dynamic = "force-dynamic";

export default async function TeacherAnalyticsPage() {
  const user = getAuthUser();

  // Layout-level auth guard should prevent this, but guard defensively.
  if (!user) return null;

  // Fetch the teacher's homeroom class ID from the DB.
  // Returns null if the teacher is not a homeroom teacher.
  let homeroomClassId: number | null = null;
  try {
    const rows = await query<{ homeroom_class_id: number | null }[]>(
      "SELECT homeroom_class_id FROM teacher_profiles WHERE user_id = ? LIMIT 1",
      [user.id]
    );
    homeroomClassId = rows[0]?.homeroom_class_id ?? null;
  } catch {
    // Profile row may not exist yet — leave null, client falls back to normal mode.
  }

  return (
    <TeacherAnalyticsClient
      teacherId={user.id}
      homeroomClassId={homeroomClassId}
    />
  );
}
