import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

// ── GET single user ───────────────────────────────────────────────────────────
export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = getAuthUser();
  if (!auth || auth.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const users = await query<{ id: number; name: string; username: string; role: string; created_at: string }[]>(
    "SELECT id, name, username, role, created_at FROM users WHERE id = ?",
    [params.id]
  );
  if (!users.length) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const u = users[0];
  let profile = null;
  if (u.role === "student") {
    const rows = await query<Record<string, unknown>[]>(`
      SELECT sp.*, c.name AS class_name, c.section AS class_section
      FROM student_profiles sp
      LEFT JOIN classes c ON sp.class_id = c.id
      WHERE sp.user_id = ?
    `, [params.id]);
    profile = rows[0] || null;
  }
  if (u.role === "teacher") {
    const rows = await query<Record<string, unknown>[]>(
      "SELECT * FROM teacher_profiles WHERE user_id = ?",
      [params.id]
    );
    profile = rows[0] || null;
  }

  return NextResponse.json({ ...u, profile });
}

// ── DELETE user ───────────────────────────────────────────────────────────────
export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = getAuthUser();
  if (!auth || auth.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  await query("DELETE FROM users WHERE id = ?", [params.id]);
  return NextResponse.json({ success: true });
}

// ── PUT (edit) user ───────────────────────────────────────────────────────────
export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = getAuthUser();
  if (!auth || auth.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const body = await req.json();
  const { name, username, role } = body;

  if (!name || !username || !role) {
    return NextResponse.json({ error: "All fields required" }, { status: 400 });
  }

  // Username uniqueness check (exclude self)
  const existing = await query<{ id: number }[]>(
    "SELECT id FROM users WHERE username = ? AND id != ?",
    [username, params.id]
  );
  if (existing.length) {
    return NextResponse.json({ error: "Username is already taken" }, { status: 409 });
  }

  await query("UPDATE users SET name=?, username=?, role=? WHERE id=?", [
    name, username, role, params.id,
  ]);

  // ── Student profile update ──
  if (role === "student") {
    const {
      first_name, middle_name, last_name, gender, class_id,
      guardian_name, guardian_relationship,
      guardian_phone_primary, guardian_phone_secondary,
      subcity_address, emergency_contact_phone,
    } = body;

    // Validate class_id exists in the classes table (if provided)
    let validatedClassId: number | null = null;
    if (class_id != null && class_id !== "") {
      const classRows = await query<{ id: number }[]>(
        "SELECT id FROM classes WHERE id = ? LIMIT 1",
        [class_id]
      );
      if (!classRows.length) {
        return NextResponse.json(
          { error: `Class ID ${class_id} does not exist` },
          { status: 400 }
        );
      }
      validatedClassId = Number(class_id);
    }

    const exists = await query<{ id: number }[]>(
      "SELECT id FROM student_profiles WHERE user_id = ?", [params.id]
    );
    if (exists.length) {
      await query(`
        UPDATE student_profiles SET
          first_name=?, middle_name=?, last_name=?, gender=?, class_id=?,
          guardian_name=?, guardian_relationship=?,
          guardian_phone_primary=?, guardian_phone_secondary=?,
          subcity_address=?, emergency_contact_phone=?
        WHERE user_id=?`,
        [
          first_name, middle_name || null, last_name, gender, validatedClassId,
          guardian_name, guardian_relationship || "guardian",
          guardian_phone_primary, guardian_phone_secondary || null,
          subcity_address || null, emergency_contact_phone || null,
          params.id,
        ]
      );
    } else {
      await query(`
        INSERT INTO student_profiles
          (user_id, first_name, middle_name, last_name, gender, class_id,
           guardian_name, guardian_relationship,
           guardian_phone_primary, guardian_phone_secondary,
           subcity_address, emergency_contact_phone)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          params.id, first_name, middle_name || null, last_name,
          gender, validatedClassId,
          guardian_name, guardian_relationship || "guardian",
          guardian_phone_primary, guardian_phone_secondary || null,
          subcity_address || null, emergency_contact_phone || null,
        ]
      );
    }
  }

  // ── Teacher profile update ──
  if (role === "teacher") {
    const { first_name, middle_name, gender, phone, qualification, teacher_type, homeroom_class_id } = body;
    if (first_name && gender) {
      const exists = await query<{ id: number }[]>(
        "SELECT id FROM teacher_profiles WHERE user_id = ?", [params.id]
      );
      if (exists.length) {
        await query(
          `UPDATE teacher_profiles
           SET first_name=?, middle_name=?, gender=?, phone=?,
               qualification=?, teacher_type=?, homeroom_class_id=?
           WHERE user_id=?`,
          [
            first_name, middle_name || null, gender, phone || null,
            qualification || null, teacher_type || null,
            homeroom_class_id || null,
            params.id
          ]
        );
      } else {
        await query(
          `INSERT INTO teacher_profiles
            (user_id, first_name, middle_name, gender, phone, qualification, teacher_type, homeroom_class_id)
           VALUES (?,?,?,?,?,?,?,?)`,
          [
            params.id, first_name, middle_name || null, gender, phone || null,
            qualification || null, teacher_type || null, homeroom_class_id || null
          ]
        );
      }
    }
  }

  return NextResponse.json({ success: true });
}

// ── POST reset-password (handled in sub-route, kept here for completeness) ───
