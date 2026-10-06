import { getAuthUser } from "@/lib/auth";
import { query }       from "@/lib/db";
import { redirect }    from "next/navigation";
import TeacherPortalLayout from "@/components/TeacherPortalLayout";

export default async function TeacherLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") redirect("/login");

  let avatarUrl:  string | null = null;
  let department: string | null = null;
  let courses: { id: number; name: string; section: string }[] = [];

  try {
    const [profileRows, assignmentRows, subjectRows] = await Promise.all([
      // avatar_url — always exists
      query<{ avatar_url: string | null }[]>(
        "SELECT avatar_url FROM users WHERE id = ? LIMIT 1",
        [user.id]
      ),

      // Courses for the header filter
      query<{ class_id: number; class_name: string; section: string }[]>(`
        SELECT DISTINCT ta.class_id, c.name AS class_name, c.section
        FROM   teacher_assignments ta
        JOIN   classes c ON ta.class_id = c.id
        WHERE  ta.teacher_id = ?
        ORDER BY c.name, c.section
      `, [user.id]),

      // First assigned subject — used as department fallback
      query<{ subject_name: string }[]>(`
        SELECT s.subject_name
        FROM   teacher_assignments ta
        JOIN   subjects s ON ta.subject_id = s.id
        WHERE  ta.teacher_id = ?
        ORDER BY ta.id ASC
        LIMIT 1
      `, [user.id]),
    ]);

    avatarUrl = profileRows[0]?.avatar_url ?? null;

    courses = assignmentRows.map((r) => ({
      id:      r.class_id,
      name:    r.class_name,
      section: r.section,
    }));

    // Try to read department from teacher_profiles — the column may not exist
    // yet if the migration hasn't been run, so we isolate it in its own try block.
    let rawDept = "";
    try {
      const deptRows = await query<{ department: string | null }[]>(
        "SELECT department FROM teacher_profiles WHERE user_id = ? LIMIT 1",
        [user.id]
      );
      rawDept = deptRows[0]?.department?.trim() ?? "";
    } catch {
      // Column doesn't exist yet — fall through to subject fallback
    }

    const subjectName = subjectRows[0]?.subject_name?.trim() ?? "";

    // Resolution: explicit dept → "<Subject> Department" → null (hide row)
    department = rawDept
      || (subjectName ? `${subjectName} Department` : "")
      || null;

  } catch {
    // Outer catch: DB entirely unreachable — safe defaults already set above
  }

  return (
    <TeacherPortalLayout
      userName={user.name}
      avatarUrl={avatarUrl}
      department={department}
      courses={courses}
    >
      {children}
    </TeacherPortalLayout>
  );
}
