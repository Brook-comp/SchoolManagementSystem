import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { hashPassword, getAuthUser } from "@/lib/auth";
import { compareGrades } from "@/lib/sort";
import { generateUniqueUsername } from "@/lib/username-generator";
import { logActivity } from "@/lib/activityLog";

/**
 * Reassign roll numbers for students in a specific class
 * based on alphabetical order by first_name
 */
async function reassignRollNumbers(classId: number) {
  try {
    // Get all students in the specified class, ordered alphabetically by first_name
    const students = await query<{ id: number; first_name: string }[]>(
      `SELECT id, first_name 
       FROM student_profiles 
       WHERE class_id = ? 
       ORDER BY first_name ASC`,
      [classId]
    );

    // Reassign roll numbers sequentially (1, 2, 3, ...)
    for (let i = 0; i < students.length; i++) {
      await query(
        `UPDATE student_profiles SET roll_number = ? WHERE id = ?`,
        [i + 1, students[i].id]
      );
    }
  } catch (error) {
    console.error("Error reassigning roll numbers:", error);
  }
}

export async function GET() {
  try {
    // Safely get auth user with proper error handling
    const user = getAuthUser();
    if (!user || user.role !== "admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    // Typed accumulator declarations — no `any`
    type UserRow           = { id: number; name: string; username: string; role: string; created_at: string };
    type AssignmentRow     = { teacher_id: number; summary: string };
    type TeacherProfileRow = {
      user_id: number; first_name: string; middle_name: string | null;
      gender: string; phone: string | null;
      qualification: string | null; teacher_type: string | null;
      homeroom_class_id: number | null;
      homeroom_class_name: string | null;
      homeroom_class_section: string | null;
    };
    type StudentProfileRow = {
      user_id: number;
      first_name: string; middle_name: string; last_name: string;
      gender: string;
      class_id: number | null;
      class_name: string | null;
      class_section: string | null;
      roll_number: number | null;
      guardian_name: string;
      guardian_relationship: string;
      guardian_phone_primary: string;
      guardian_phone_secondary: string | null;
      subcity_address: string | null;
      emergency_contact_phone: string | null;
    };

    let users:             UserRow[]           = [];
    let teacherAssignments: AssignmentRow[]    = [];
    let teacherProfiles:   TeacherProfileRow[] = [];
    let profiles:          StudentProfileRow[] = [];

    try {
      // Get users with defensive fallback
      const usersResult = await query<UserRow[]>(
        "SELECT id, name, username, role, created_at FROM users ORDER BY role, name"
      );
      users = Array.isArray(usersResult) ? usersResult : [];
    } catch (error) {
      console.error("[admin/users] Error fetching users:", error);
      users = [];
    }

    try {
      // Teacher assignment summaries with defensive SQL
      const assignmentsResult = await query<AssignmentRow[]>(`
        SELECT ta.teacher_id,
               GROUP_CONCAT(
                 DISTINCT CONCAT(COALESCE(c.name, ''), ' ', COALESCE(c.section, ''), ' - ', COALESCE(s.subject_name, ''))
                 ORDER BY
                   CAST(REGEXP_REPLACE(COALESCE(c.name, '0'),'[^0-9]','') AS UNSIGNED) ASC,
                   c.section ASC,
                   s.subject_name ASC
                 SEPARATOR ' | '
               ) AS summary
        FROM teacher_assignments ta
        LEFT JOIN classes  c ON ta.class_id   = c.id
        LEFT JOIN subjects s ON ta.subject_id = s.id
        WHERE ta.teacher_id IS NOT NULL
        GROUP BY ta.teacher_id
      `);
      teacherAssignments = Array.isArray(assignmentsResult) ? assignmentsResult : [];
    } catch (error) {
      console.error("[admin/users] Error fetching teacher assignments:", error);
      teacherAssignments = [];
    }

    try {
      // Teacher profiles with safe joins
      const teacherProfilesResult = await query<TeacherProfileRow[]>(`
        SELECT tp.*, 
               COALESCE(c.name, '') AS homeroom_class_name, 
               COALESCE(c.section, '') AS homeroom_class_section
        FROM teacher_profiles tp
        LEFT JOIN classes c ON tp.homeroom_class_id = c.id
        WHERE tp.user_id IS NOT NULL
      `);
      teacherProfiles = Array.isArray(teacherProfilesResult) ? teacherProfilesResult : [];
    } catch (error) {
      console.error("[admin/users] Error fetching teacher profiles:", error);
      teacherProfiles = [];
    }

    try {
      // Student profiles + class info with defensive joins
      const profilesResult = await query<StudentProfileRow[]>(`
        SELECT sp.*,
               COALESCE(c.name, '') AS class_name,
               COALESCE(c.section, '') AS class_section
        FROM student_profiles sp
        LEFT JOIN classes c ON sp.class_id = c.id
        WHERE sp.user_id IS NOT NULL
      `);
      profiles = Array.isArray(profilesResult) ? profilesResult : [];
    } catch (error) {
      console.error("[admin/users] Error fetching student profiles:", error);
      profiles = [];
    }

    // Create safe maps with null checks
    const assignmentMap = new Map(
      teacherAssignments
        .filter(a => a.teacher_id != null && a.summary != null)
        .map(a => [a.teacher_id, a.summary])
    );

    const teacherProfileMap = new Map(
      teacherProfiles
        .filter(t => t.user_id != null)
        .map(t => [t.user_id, t])
    );

    const profileMap = new Map(
      profiles
        .filter(p => p.user_id != null)
        .map(p => [p.user_id, p])
    );

    // Safely enrich user data
    const enriched = users
      .filter(u => u && u.id != null)
      .map(u => {
        const profile = profileMap.get(u.id) || null;
        const classInfo = profile?.class_name
          ? `${profile.class_name} — Section ${profile.class_section ?? ""}`.trim()
          : null;
        
        return {
          ...u,
          assignments:    assignmentMap.get(u.id) || null,
          class_info:     classInfo,
          class_id:       profile?.class_id      ?? null,
          class_name:     profile?.class_name    ?? null,
          class_section:  profile?.class_section ?? null,
          profile:        profile ?? null,
          teacher_profile: teacherProfileMap.get(u.id) ?? null,
        };
      });

    // Sort students by grade (numeric) then section, others by name
    enriched.sort((a, b) => {
      try {
        if (a.role === "student" && b.role === "student") {
          const gradeDiff = compareGrades(a.class_name ?? "", b.class_name ?? "");
          if (gradeDiff !== 0) return gradeDiff;
          return (a.class_section ?? "").localeCompare(b.class_section ?? "");
        }
        return (a.name ?? "").localeCompare(b.name ?? "");
      } catch (error) {
        console.error("[admin/users] Error in sorting:", error);
        return 0;
      }
    });

    return NextResponse.json(enriched);
    
  } catch (error) {
    console.error("[admin/users] Unexpected error in GET:", error);
    return NextResponse.json(
      { error: "Failed to fetch users" }, 
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const authUser = getAuthUser();
  if (!authUser || authUser.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  let { name, username, password, role } = body as {
    name?: string; username?: string; password?: string; role?: string;
  };

  if (!name || !password || !role) {
    return NextResponse.json({ error: "Name, password, and role are required" }, { status: 400 });
  }

  try {
    // Generate unique username automatically for students and teachers
    if (role === "student" || role === "teacher") {
      const { first_name, middle_name, last_name } = body as {
        first_name?: string; middle_name?: string; last_name?: string;
      };
      if (!first_name) {
        return NextResponse.json({ error: "First name is required for username generation" }, { status: 400 });
      }
      try {
        username = role === "student"
          ? await generateUniqueUsername(first_name, last_name as string)
          : await generateUniqueUsername(first_name, middle_name as string);
      } catch {
        return NextResponse.json({ error: "Failed to generate unique username" }, { status: 500 });
      }
    } else {
      if (!username) {
        return NextResponse.json({ error: "Username is required for admin users" }, { status: 400 });
      }
    }

    if (!/^[a-zA-Z0-9_]{3,30}$/.test(username as string)) {
      return NextResponse.json({ error: "Generated username is invalid" }, { status: 400 });
    }

    const existing = await query<{ id: number }[]>(
      "SELECT id FROM users WHERE username = ?", [username]
    );
    if (existing.length) {
      return NextResponse.json({ error: "Username is already taken" }, { status: 409 });
    }

    const hashed = await hashPassword(password);
    const result = await query<{ insertId: number }>(
      "INSERT INTO users (name, username, password, role) VALUES (?, ?, ?, ?)",
      [name, username, hashed, role]
    );
    const newUserId = result.insertId;

    if (role === "student") {
      const {
        first_name, middle_name, last_name, gender, grade,
        guardian_name, guardian_relationship,
        guardian_phone_primary, guardian_phone_secondary,
        subcity_address, emergency_contact_phone,
      } = body as Record<string, string | undefined>;

      if (!first_name || !last_name || !gender || !guardian_name || !guardian_phone_primary) {
        await query("DELETE FROM users WHERE id = ?", [newUserId]);
        return NextResponse.json({ error: "Student profile fields are incomplete" }, { status: 400 });
      }

      let assignedClassId: number | null = null;

      if (grade) {
        const sections = await query<{ id: number; section: string; enrolled: number; max_capacity: number }[]>(
          `SELECT c.id, c.section, c.max_capacity,
                  COUNT(sp.id) AS enrolled
           FROM classes c
           LEFT JOIN student_profiles sp ON sp.class_id = c.id
           WHERE c.name = ?
           GROUP BY c.id
           ORDER BY BINARY c.section ASC`,
          [grade]
        );

        const available = sections.find(s => s.enrolled < s.max_capacity);
        if (!available) {
          await query("DELETE FROM users WHERE id = ?", [newUserId]);
          return NextResponse.json(
            { error: `All sections for ${grade} are full. Please increase capacity or add a new section.` },
            { status: 409 }
          );
        }
        assignedClassId = available.id;
      }

      try {
        await query(
          `INSERT INTO student_profiles
             (user_id, first_name, middle_name, last_name, gender, class_id,
              guardian_name, guardian_relationship,
              guardian_phone_primary, guardian_phone_secondary,
              subcity_address, emergency_contact_phone)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
          [
            newUserId,
            first_name, middle_name || null, last_name, gender,
            assignedClassId,
            guardian_name, guardian_relationship || "guardian",
            guardian_phone_primary, guardian_phone_secondary || null,
            subcity_address || null, emergency_contact_phone || null,
          ]
        );
      } catch (profileErr) {
        // Roll back the user row so we don't leave orphaned records
        await query("DELETE FROM users WHERE id = ?", [newUserId]).catch(() => {});
        throw profileErr;
      }

      if (assignedClassId) {
        await reassignRollNumbers(assignedClassId);
      }
    }

    if (role === "teacher") {
      const {
        first_name, middle_name, gender, phone,
        qualification, teacher_type, homeroom_class_id,
        assignments,
      } = body as {
        first_name?: string; middle_name?: string; gender?: string;
        phone?: string; qualification?: string; teacher_type?: string;
        homeroom_class_id?: number;
        assignments?: { class_id: number; subject_id: number }[];
      };

      if (first_name && gender) {
        try {
          await query(
            `INSERT INTO teacher_profiles
               (user_id, first_name, middle_name, gender, phone, qualification, teacher_type, homeroom_class_id)
             VALUES (?,?,?,?,?,?,?,?)`,
            [
              newUserId,
              first_name, middle_name || null, gender,
              phone || null, qualification || null, teacher_type || null,
              homeroom_class_id || null,
            ]
          );
        } catch (profileErr) {
          await query("DELETE FROM users WHERE id = ?", [newUserId]).catch(() => {});
          throw profileErr;
        }
      }

      if (Array.isArray(assignments) && assignments.length > 0) {
        for (const a of assignments) {
          if (!a.class_id || !a.subject_id) continue;
          const ex = await query<{ id: number }[]>(
            "SELECT id FROM teacher_assignments WHERE teacher_id=? AND class_id=? AND subject_id=?",
            [newUserId, a.class_id, a.subject_id]
          );
          if (!ex.length) {
            await query(
              "INSERT INTO teacher_assignments (teacher_id, class_id, subject_id) VALUES (?,?,?)",
              [newUserId, a.class_id, a.subject_id]
            );
          }
        }
      }
    }

    // ── Activity log ──────────────────────────────────────────────────────────
    const actorName = authUser.name || authUser.username;
    if (role === "student") {
      const { first_name, last_name, grade } = body as { first_name?: string; last_name?: string; grade?: string };
      const fullName = [first_name, last_name].filter(Boolean).join(" ");
      await logActivity({
        actorId: authUser.id, actorName,
        action:  "registered_student",
        label:   `Registered student ${fullName}${grade ? ` · ${grade}` : ""}`,
        targetType: "user", targetId: newUserId,
      });
    } else if (role === "teacher") {
      const { first_name, middle_name } = body as { first_name?: string; middle_name?: string };
      const fullName = [first_name, middle_name].filter(Boolean).join(" ") || (name as string);
      await logActivity({
        actorId: authUser.id, actorName,
        action:  "registered_teacher",
        label:   `Registered teacher ${fullName}`,
        targetType: "user", targetId: newUserId,
      });
    } else {
      await logActivity({
        actorId: authUser.id, actorName,
        action:  "registered_admin",
        label:   `Registered admin account ${name}`,
        targetType: "user", targetId: newUserId,
      });
    }

    return NextResponse.json({ success: true }, { status: 201 });

  } catch (err) {
    const e = err as Error & { code?: string };
    console.error("[admin/users POST]", e.message);
    // Surface duplicate-entry errors as a 409 to the UI
    if (e.code === "ER_DUP_ENTRY") {
      return NextResponse.json({ error: "A user with that username already exists." }, { status: 409 });
    }
    return NextResponse.json(
      { error: "Failed to create user. Please try again." },
      { status: 500 }
    );
  }
}
