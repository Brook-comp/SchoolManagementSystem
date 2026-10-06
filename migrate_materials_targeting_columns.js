/**
 * migrate_materials_targeting_columns.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Adds targeting columns to the materials table (idempotent – safe to re-run).
 *
 * Changes:
 *   1. materials.class_id          → make nullable (was NOT NULL)
 *   2. materials.target_audience   → ENUM('all','teachers','students') DEFAULT 'all'
 *   3. materials.target_teacher_id → INT NULL FK → users(id)
 *   4. materials.target_grade      → VARCHAR(20) NULL
 *   5. materials.target_class_id   → INT NULL FK → classes(id)
 *
 * Run: node migrate_materials_targeting_columns.js
 */

const mysql = require('mysql2/promise');
const fs    = require('fs');

fs.readFileSync('.env.local', 'utf8').split('\n').forEach(l => {
  const idx = l.indexOf('=');
  if (idx < 0) return;
  const k = l.slice(0, idx).trim();
  const v = l.slice(idx + 1).trim().replace(/^"|"$/g, '').replace(/^'|'$/g, '');
  if (k && !k.startsWith('#')) process.env[k] = v;
});

(async () => {
  const conn = await mysql.createConnection({
    host:     process.env.DB_HOST     || 'localhost',
    user:     process.env.DB_USER     || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME     || 'school_db',
    port:     Number(process.env.DB_PORT || 3306),
    multipleStatements: true,
  });

  console.log('Connected to:', process.env.DB_NAME);

  // Helper: check if a column exists
  async function hasColumn(table, col) {
    const [rows] = await conn.execute(
      `SELECT COUNT(*) AS cnt FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
      [table, col]
    );
    return rows[0].cnt > 0;
  }

  // ── 1. Make class_id nullable ─────────────────────────────────────────────
  console.log('\n[1] Making materials.class_id nullable…');
  try {
    await conn.execute(
      `ALTER TABLE materials MODIFY COLUMN class_id INT(11) NULL DEFAULT NULL`
    );
    console.log('    ✅ class_id is now nullable');
  } catch (e) {
    console.log('    ⚠️  Skipped (already nullable or error):', e.sqlMessage ?? e.message);
  }

  // ── 2. Add target_audience ────────────────────────────────────────────────
  if (!(await hasColumn('materials', 'target_audience'))) {
    console.log('\n[2] Adding materials.target_audience…');
    await conn.execute(
      `ALTER TABLE materials ADD COLUMN target_audience ENUM('all','teachers','students') NOT NULL DEFAULT 'all'`
    );
    console.log('    ✅ Added target_audience');
  } else {
    console.log('\n[2] target_audience already exists — skipping');
  }

  // ── 3. Add target_teacher_id ──────────────────────────────────────────────
  if (!(await hasColumn('materials', 'target_teacher_id'))) {
    console.log('\n[3] Adding materials.target_teacher_id…');
    await conn.execute(
      `ALTER TABLE materials ADD COLUMN target_teacher_id INT(11) NULL DEFAULT NULL`
    );
    // Add FK only if users table exists (it always does)
    try {
      await conn.execute(
        `ALTER TABLE materials ADD CONSTRAINT fk_mat_target_teacher
         FOREIGN KEY (target_teacher_id) REFERENCES users(id) ON DELETE SET NULL`
      );
      console.log('    ✅ Added target_teacher_id + FK');
    } catch (e) {
      console.log('    ✅ Added target_teacher_id (FK skipped:', e.sqlMessage ?? e.message, ')');
    }
  } else {
    console.log('\n[3] target_teacher_id already exists — skipping');
  }

  // ── 4. Add target_grade ───────────────────────────────────────────────────
  if (!(await hasColumn('materials', 'target_grade'))) {
    console.log('\n[4] Adding materials.target_grade…');
    await conn.execute(
      `ALTER TABLE materials ADD COLUMN target_grade VARCHAR(20) NULL DEFAULT NULL`
    );
    console.log('    ✅ Added target_grade');
  } else {
    console.log('\n[4] target_grade already exists — skipping');
  }

  // ── 5. Add target_class_id ────────────────────────────────────────────────
  if (!(await hasColumn('materials', 'target_class_id'))) {
    console.log('\n[5] Adding materials.target_class_id…');
    await conn.execute(
      `ALTER TABLE materials ADD COLUMN target_class_id INT(11) NULL DEFAULT NULL`
    );
    try {
      await conn.execute(
        `ALTER TABLE materials ADD CONSTRAINT fk_mat_target_class
         FOREIGN KEY (target_class_id) REFERENCES classes(id) ON DELETE SET NULL`
      );
      console.log('    ✅ Added target_class_id + FK');
    } catch (e) {
      console.log('    ✅ Added target_class_id (FK skipped:', e.sqlMessage ?? e.message, ')');
    }
  } else {
    console.log('\n[5] target_class_id already exists — skipping');
  }

  // ── 6. Verify final structure ─────────────────────────────────────────────
  console.log('\n[6] Final materials column list:');
  const [cols] = await conn.execute('SHOW COLUMNS FROM materials');
  cols.forEach(r => console.log(`    ${r.Field} | ${r.Type} | NULL:${r.Null} | Default:${r.Default}`));

  await conn.end();
  console.log('\n✅ Migration complete');
})().catch(e => {
  console.error('\n❌ FATAL:', e.message);
  process.exit(1);
});
