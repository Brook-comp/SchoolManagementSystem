#!/usr/bin/env node
// Load .env.local from the project root before anything else so that
// DB_HOST, DB_USER, DB_PASSWORD, and DB_NAME are available to db-config.js.
try {
  require("dotenv").config({ path: require("path").resolve(__dirname, "../.env.local") });
} catch { /* dotenv optional — system env vars used on VPS */ }

/**
 * scripts/seed_test_data.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Phase 6 — Production-Grade Test Data Seeder for Grade 10A
 *
 * Seeds a complete, relationally-consistent dataset for end-to-end testing of
 * the Ethiopian School Management System grading lifecycle:
 *
 *   Users          → 1 homeroom teacher + 5 subject teachers + 15 students
 *   Profiles       → teacher_profiles (with homeroom assignment) + student_profiles
 *   Class          → Grade 10 / Section A
 *   Subjects       → Mathematics, Physics, Chemistry, English, Biology
 *   Assignments    → each subject teacher assigned to Grade 10A for their subject
 *   Assessment cfg → blank (teachers configure weights via UI)
 *   Grades         → DRAFT placeholder rows for every student × subject × Sem 1
 *                    (status='draft', all marks = 0 so teachers can enter real data)
 *
 * Idempotency
 * ───────────
 *   Every INSERT uses INSERT IGNORE (for tables with UNIQUE keys) or an explicit
 *   SELECT-before-INSERT guard.  Run this script as many times as needed — it
 *   will skip already-existing records and never throw duplicate-key errors.
 *
 * Usage
 * ─────
 *   node scripts/seed_test_data.js
 *
 * Reads credentials from .env.local (local dev) or system environment (VPS).
 * ─────────────────────────────────────────────────────────────────────────────
 */

"use strict";

const mysql  = require("mysql2/promise");
const bcrypt = require("bcryptjs");
const { dbConfig } = require("./db-config");

// ─── Constants ────────────────────────────────────────────────────────────────

const BCRYPT_ROUNDS  = 12;
const DEFAULT_PASS   = "123456";
const ACADEMIC_YEAR  = "2024-2025";

// ─── Data definitions ─────────────────────────────────────────────────────────

// Homeroom teacher
const HOMEROOM_TEACHER = {
  name:       "መልኩ ገብሩ",
  username:   "melku_gebru",
  first_name: "መልኩ",
  middle_name:"ገብሩ",
  gender:     "male",
  phone:      "+251911000001",
  qualification: "Master's Degree",
  teacher_type:  "homeroom",
};

// Subject teachers — username maps to their subject
const SUBJECT_TEACHERS = [
  {
    name: "አለሙ ተስፋዬ",  username: "alemu_math",
    subject_code: "MATH101",
    first_name: "አለሙ", middle_name: "ተስፋዬ", gender: "male",
    phone: "+251911000002", qualification: "Bachelor's Degree", teacher_type: "subject",
  },
  {
    name: "ሰለሞን ሀይሌ", username: "solomon_phy",
    subject_code: "PHY101",
    first_name: "ሰለሞን", middle_name: "ሀይሌ", gender: "male",
    phone: "+251911000003", qualification: "Bachelor's Degree", teacher_type: "subject",
  },
  {
    name: "ሀና ብርሃን", username: "hana_chem",
    subject_code: "CHEM101",
    first_name: "ሀና", middle_name: "ብርሃን", gender: "female",
    phone: "+251911000004", qualification: "Bachelor's Degree", teacher_type: "subject",
  },
  {
    name: "ትዕግስት ደሳለኝ", username: "tigist_eng",
    subject_code: "ENG101",
    first_name: "ትዕግስት", middle_name: "ደሳለኝ", gender: "female",
    phone: "+251911000005", qualification: "Bachelor's Degree", teacher_type: "subject",
  },
  {
    name: "ዮሴፍ ታደሰ", username: "yosef_bio",
    subject_code: "BIO101",
    first_name: "ዮሴፍ", middle_name: "ታደሰ", gender: "male",
    phone: "+251911000006", qualification: "Bachelor's Degree", teacher_type: "subject",
  },
];

// Subjects that must exist (matches seed.sql codes)
const SUBJECTS = [
  { name: "Mathematics",      code: "MATH101", grade_level: "Grade 10" },
  { name: "Physics",          code: "PHY101",  grade_level: "Grade 10" },
  { name: "Chemistry",        code: "CHEM101", grade_level: "Grade 10" },
  { name: "English Language", code: "ENG101",  grade_level: "Grade 10" },
  { name: "Biology",          code: "BIO101",  grade_level: "Grade 10" },
];

// 15 Ethiopian students with full profile data
const STUDENTS = [
  { name: "አቤቤ ከበደ ሙሉጌታ",    username: "abebe_kebede",   first_name: "አቤቤ",    middle_name: "ከበደ",    last_name: "ሙሉጌታ",   gender: "male",   roll: 1,  guardian: "ከበደ ሙሉጌታ",   rel: "father", phone: "+251912100001", subcity: "ቦሌ" },
  { name: "ቤተልሄም ሀይሌ ጌታቸው",  username: "betlehem_haile", first_name: "ቤተልሄም", middle_name: "ሀይሌ",    last_name: "ጌታቸው",   gender: "female", roll: 2,  guardian: "ሀይሌ ጌታቸው",   rel: "father", phone: "+251912100002", subcity: "አቃቂ" },
  { name: "ዳዊት ተወልደ አበበ",    username: "dawit_tewolde", first_name: "ዳዊት",    middle_name: "ተወልደ",  last_name: "አበበ",     gender: "male",   roll: 3,  guardian: "ተወልደ አበበ",    rel: "father", phone: "+251912100003", subcity: "ልደታ" },
  { name: "ኤዘር አሰፋ ሀብቴ",     username: "ezer_asefa",    first_name: "ኤዘር",    middle_name: "አሰፋ",    last_name: "ሀብቴ",    gender: "male",   roll: 4,  guardian: "አሰፋ ሀብቴ",     rel: "father", phone: "+251912100004", subcity: "ቂርቆስ" },
  { name: "ፍሬህይወት ወልደ ሚካኤል", username: "frehy_wolde",  first_name: "ፍሬህይወት",middle_name: "ወልደ",    last_name: "ሚካኤል",   gender: "female", roll: 5,  guardian: "ወልደ ሚካኤል ዮሐንስ", rel: "father", phone: "+251912100005", subcity: "የካ" },
  { name: "ጊዮርጊስ ሙሉ ዘወልዲ",   username: "giyorgis_mulu", first_name: "ጊዮርጊስ", middle_name: "ሙሉ",     last_name: "ዘወልዲ",   gender: "male",   roll: 6,  guardian: "ሙሉ ዘወልዲ",     rel: "father", phone: "+251912100006", subcity: "ጉለሌ" },
  { name: "ሕይወት ፈቃዱ ጥላሁን",   username: "hiwot_fekadu",  first_name: "ሕይወት",   middle_name: "ፈቃዱ",   last_name: "ጥላሁን",   gender: "female", roll: 7,  guardian: "ፈቃዱ ጥላሁን",    rel: "father", phone: "+251912100007", subcity: "ሰሚት" },
  { name: "ኢዮብ ሽፈራው ደሳ",     username: "iyob_shiferaw", first_name: "ኢዮብ",    middle_name: "ሽፈራው",  last_name: "ደሳ",      gender: "male",   roll: 8,  guardian: "ሽፈራው ደሳ",     rel: "father", phone: "+251912100008", subcity: "ቦሌ" },
  { name: "ዮርዳኖስ ሰሎሞን ካሳ",   username: "yordanos_sol",  first_name: "ዮርዳኖስ",  middle_name: "ሰሎሞን",  last_name: "ካሳ",      gender: "female", roll: 9,  guardian: "ሰሎሞን ካሳ",      rel: "father", phone: "+251912100009", subcity: "ኮልፌ" },
  { name: "ካሊድ ሁሴን ሙሐመድ",    username: "khalid_hussein",first_name: "ካሊድ",    middle_name: "ሁሴን",   last_name: "ሙሐመድ",   gender: "male",   roll: 10, guardian: "ሁሴን ሙሐመድ",    rel: "father", phone: "+251912100010", subcity: "ቂርቆስ" },
  { name: "ሊዲያ ሳሙኤል አዲሱ",    username: "lidia_samuel",  first_name: "ሊዲያ",    middle_name: "ሳሙኤል",  last_name: "አዲሱ",    gender: "female", roll: 11, guardian: "ሳሙኤል አዲሱ",    rel: "father", phone: "+251912100011", subcity: "አቃቂ" },
  { name: "ሚካኤል ዮሐንስ ቶሌሳ",   username: "mikael_yohannes",first_name:"ሚካኤል",   middle_name: "ዮሐንስ",  last_name: "ቶሌሳ",    gender: "male",   roll: 12, guardian: "ዮሐንስ ቶሌሳ",    rel: "father", phone: "+251912100012", subcity: "ልደታ" },
  { name: "ናርዶስ ጌታቸው አደም",   username: "nardos_getachew",first_name:"ናርዶስ",   middle_name: "ጌታቸው",  last_name: "አደም",    gender: "female", roll: 13, guardian: "ጌታቸው አደም",    rel: "father", phone: "+251912100013", subcity: "ቦሌ" },
  { name: "ኦሊቨር ደሙ ፈቃዱ",     username: "oliver_demu",   first_name: "ኦሊቨር",   middle_name: "ደሙ",    last_name: "ፈቃዱ",    gender: "male",   roll: 14, guardian: "ደሙ ፈቃዱ",      rel: "father", phone: "+251912100014", subcity: "ጉለሌ" },
  { name: "ፍቅርተ ታምሩ ዳምጠ",    username: "fikrte_tamiru",first_name: "ፍቅርተ",   middle_name: "ታምሩ",   last_name: "ዳምጠ",    gender: "female", roll: 15, guardian: "ታምሩ ዳምጠ",     rel: "father", phone: "+251912100015", subcity: "የካ" },
];

// ─── Main seeder ──────────────────────────────────────────────────────────────

async function seed() {
  const conn = await mysql.createConnection(dbConfig);
  console.log(`\n[seed] ✅  Connected to ${dbConfig.database}.\n`);

  // Pre-compute password hash (all accounts share the same default)
  const pwHash = await bcrypt.hash(DEFAULT_PASS, BCRYPT_ROUNDS);
  console.log(`[seed] 🔐  Password hash computed (rounds=${BCRYPT_ROUNDS}).\n`);

  try {

    // ── 1. Ensure Grade 10 / Section A class exists ─────────────────────────
    console.log("── Step 1: Class ──────────────────────────────────────");
    await conn.execute(
      "INSERT IGNORE INTO classes (name, section, max_capacity) VALUES (?, ?, ?)",
      ["Grade 10", "A", 40]
    );
    const [[classRow]] = await conn.execute(
      "SELECT id FROM classes WHERE name = ? AND section = ? LIMIT 1",
      ["Grade 10", "A"]
    );
    const classId = classRow.id;
    console.log(`   Grade 10A → class_id = ${classId}`);

    // ── 2. Ensure subjects exist ─────────────────────────────────────────────
    console.log("\n── Step 2: Subjects ───────────────────────────────────");
    for (const s of SUBJECTS) {
      await conn.execute(
        `INSERT INTO subjects (subject_name, subject_code, grade_level)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE subject_name = VALUES(subject_name), grade_level = VALUES(grade_level)`,
        [s.name, s.code, s.grade_level]
      );
    }
    // Build subjectCode→id map
    const [subjectRows] = await conn.execute(
      `SELECT id, subject_code FROM subjects WHERE subject_code IN (${SUBJECTS.map(() => "?").join(",")})`,
      SUBJECTS.map(s => s.code)
    );
    const subjectMap = {};
    for (const r of subjectRows) subjectMap[r.subject_code] = r.id;
    SUBJECTS.forEach(s => console.log(`   ${s.code} → subject_id = ${subjectMap[s.code]}`));

    // ── 3. Homeroom teacher ──────────────────────────────────────────────────
    console.log("\n── Step 3: Homeroom Teacher ───────────────────────────");
    const homeroomId = await upsertUser(conn, HOMEROOM_TEACHER.name, HOMEROOM_TEACHER.username, pwHash, "teacher");
    await upsertTeacherProfile(conn, {
      user_id:           homeroomId,
      first_name:        HOMEROOM_TEACHER.first_name,
      middle_name:       HOMEROOM_TEACHER.middle_name,
      gender:            HOMEROOM_TEACHER.gender,
      phone:             HOMEROOM_TEACHER.phone,
      qualification:     HOMEROOM_TEACHER.qualification,
      teacher_type:      HOMEROOM_TEACHER.teacher_type,
      homeroom_class_id: classId,    // <── this is what makes them the homeroom teacher
    });
    console.log(`   ✅  Homeroom: ${HOMEROOM_TEACHER.username}  (user_id=${homeroomId}, homeroom_class_id=${classId})`);

    // ── 4. Subject teachers ──────────────────────────────────────────────────
    console.log("\n── Step 4: Subject Teachers & Assignments ─────────────");
    for (const t of SUBJECT_TEACHERS) {
      const teacherId = await upsertUser(conn, t.name, t.username, pwHash, "teacher");
      await upsertTeacherProfile(conn, {
        user_id:           teacherId,
        first_name:        t.first_name,
        middle_name:       t.middle_name,
        gender:            t.gender,
        phone:             t.phone,
        qualification:     t.qualification,
        teacher_type:      t.teacher_type,
        homeroom_class_id: null,
      });

      const subjectId = subjectMap[t.subject_code];
      if (!subjectId) throw new Error(`Subject not found for code: ${t.subject_code}`);

      // Idempotent assignment
      await conn.execute(
        `INSERT IGNORE INTO teacher_assignments (teacher_id, class_id, subject_id)
         VALUES (?, ?, ?)`,
        [teacherId, classId, subjectId]
      );

      console.log(`   ✅  ${t.username.padEnd(14)} → ${t.subject_code}  (user_id=${teacherId}, subject_id=${subjectId})`);
    }

    // ── 5. Students ──────────────────────────────────────────────────────────
    console.log("\n── Step 5: Students ───────────────────────────────────");
    const studentIds = [];
    for (const s of STUDENTS) {
      const userId = await upsertUser(conn, s.name, s.username, pwHash, "student");

      // Upsert student profile — class_id links them to Grade 10A
      await conn.execute(
        `INSERT INTO student_profiles
           (user_id, first_name, middle_name, last_name, gender, class_id,
            guardian_name, guardian_relationship, guardian_phone_primary,
            subcity_address, roll_number)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           first_name             = VALUES(first_name),
           middle_name            = VALUES(middle_name),
           last_name              = VALUES(last_name),
           gender                 = VALUES(gender),
           class_id               = VALUES(class_id),
           guardian_name          = VALUES(guardian_name),
           guardian_relationship  = VALUES(guardian_relationship),
           guardian_phone_primary = VALUES(guardian_phone_primary),
           subcity_address        = VALUES(subcity_address),
           roll_number            = VALUES(roll_number)`,
        [
          userId, s.first_name, s.middle_name ?? null, s.last_name,
          s.gender, classId,
          s.guardian, s.rel, s.phone, s.subcity, s.roll,
        ]
      );

      studentIds.push({ userId, roll: s.roll, name: s.username });
      console.log(`   ✅  Roll ${String(s.roll).padStart(2)} · ${s.username.padEnd(18)} (user_id=${userId})`);
    }

    // ── 6. Draft grade rows for Semester 1 ──────────────────────────────────
    //   One blank DRAFT row per student × subject for Sem 1.
    //   Marks are all 0 so teachers enter real data; status = 'draft'.
    //   Uses INSERT IGNORE with the uq_grade_entry unique key if it exists,
    //   otherwise checks before insert to stay idempotent.
    console.log("\n── Step 6: Draft grade placeholders (Sem 1) ───────────");

    // Detect whether the migration columns exist
    const [statusColRows] = await conn.execute(
      `SELECT COUNT(*) AS cnt FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'grades' AND COLUMN_NAME = 'status'`
    );
    const hasStatusCol = Number(statusColRows[0].cnt) > 0;

    // Detect whether the unique key exists (added by migrate_assessment_config.js)
    const [uqRows] = await conn.execute(
      `SELECT COUNT(*) AS cnt FROM information_schema.TABLE_CONSTRAINTS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'grades'
         AND CONSTRAINT_NAME = 'uq_grade_entry' AND CONSTRAINT_TYPE = 'UNIQUE'`
    );
    const hasUniqueKey = Number(uqRows[0].cnt) > 0;

    let inserted = 0, skipped = 0;
    for (const { userId } of studentIds) {
      for (const s of SUBJECTS) {
        const subjectId = subjectMap[s.code];

        // Always guard with SELECT first (handles both key and no-key installs)
        const [existRows] = await conn.execute(
          "SELECT id FROM grades WHERE student_id=? AND class_id=? AND subject_id=? AND semester='1' LIMIT 1",
          [userId, classId, subjectId]
        );
        if (existRows.length > 0) { skipped++; continue; }

        if (hasStatusCol) {
          await conn.execute(
            `INSERT INTO grades
               (student_id, class_id, subject_id, semester,
                test_mark, exam_mark, total, average, \`rank\`, status)
             VALUES (?, ?, ?, '1', 0, 0, 0, 0, 0, 'draft')`,
            [userId, classId, subjectId]
          );
        } else {
          await conn.execute(
            `INSERT INTO grades
               (student_id, class_id, subject_id, semester,
                test_mark, exam_mark, total, average, \`rank\`)
             VALUES (?, ?, ?, '1', 0, 0, 0, 0, 0)`,
            [userId, classId, subjectId]
          );
        }
        inserted++;
      }
    }
    console.log(`   ✅  ${inserted} draft row(s) inserted, ${skipped} already existed.`);

    // ── 7. Verification log ──────────────────────────────────────────────────
    console.log(`
╔══════════════════════════════════════════════════════════════════════╗
║          Grade 10A — Test Accounts Summary                          ║
╠══════════════════════════════════════════════════════════════════════╣
║  Default password for ALL accounts:  ${DEFAULT_PASS.padEnd(32)}║
╠══════════════════════════════════════════════════════════════════════╣
║  HOMEROOM TEACHER                                                   ║
║    ${HOMEROOM_TEACHER.username.padEnd(16)} │ ${HOMEROOM_TEACHER.name.padEnd(22)} │ homeroom teacher ║
╠══════════════════════════════════════════════════════════════════════╣
║  SUBJECT TEACHERS                                                   ║`);
    SUBJECT_TEACHERS.forEach(t => {
      const subjectLabel = SUBJECTS.find(s => s.code === t.subject_code)?.name ?? t.subject_code;
      console.log(`║    ${t.username.padEnd(16)} │ ${t.name.padEnd(22)} │ ${subjectLabel.padEnd(16)}║`);
    });
    console.log(`╠══════════════════════════════════════════════════════════════════════╣
║  STUDENTS (15)                                                      ║`);
    STUDENTS.forEach(s => {
      console.log(`║    Roll ${String(s.roll).padStart(2)} · ${s.username.padEnd(20)} │ ${s.name.padEnd(28)}║`);
    });
    console.log(`╚══════════════════════════════════════════════════════════════════════╝`);

    console.log(`\n[seed] 🎉  Seeding complete. Academic year: ${ACADEMIC_YEAR}  · Class: Grade 10A (id=${classId})\n`);

  } catch (err) {
    console.error("\n[seed] ❌  Seeding failed:", err.message);
    console.error(err.stack);
    process.exitCode = 1;
  } finally {
    await conn.end();
    console.log("[seed] Connection closed.");
  }
}

// ─── Helper functions ─────────────────────────────────────────────────────────

/**
 * Insert a user if the username does not exist; return their id either way.
 */
async function upsertUser(conn, name, username, pwHash, role) {
  // Try insert; ignore duplicate-username error
  await conn.execute(
    "INSERT IGNORE INTO users (name, username, password, role) VALUES (?, ?, ?, ?)",
    [name, username, pwHash, role]
  );
  const [[row]] = await conn.execute(
    "SELECT id FROM users WHERE username = ? LIMIT 1",
    [username]
  );
  return row.id;
}

/**
 * Insert or update a teacher_profile row.
 */
async function upsertTeacherProfile(conn, {
  user_id, first_name, middle_name, gender,
  phone, qualification, teacher_type, homeroom_class_id,
}) {
  await conn.execute(
    `INSERT INTO teacher_profiles
       (user_id, first_name, middle_name, gender, phone, qualification,
        teacher_type, homeroom_class_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       first_name        = VALUES(first_name),
       middle_name       = VALUES(middle_name),
       gender            = VALUES(gender),
       phone             = VALUES(phone),
       qualification     = VALUES(qualification),
       teacher_type      = VALUES(teacher_type),
       homeroom_class_id = VALUES(homeroom_class_id)`,
    [user_id, first_name, middle_name ?? null, gender,
     phone, qualification, teacher_type, homeroom_class_id]
  );
}

// ─── Entry point ──────────────────────────────────────────────────────────────

seed().catch(err => {
  console.error("[seed] Unhandled error:", err.message);
  process.exit(1);
});