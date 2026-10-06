-- ─────────────────────────────────────────────────────────────────────────────
-- Migration: grades — submission handover columns
-- Compatible with: MySQL 5.7+, MySQL 8+, MariaDB 10.3+
--
-- NOTE: Run this via the companion JS runner instead of executing directly,
--       because the idempotency guards (IF NOT EXISTS for FK constraints) are
--       implemented in JavaScript to support both MySQL and MariaDB:
--
--         node migrate_grades_submission.js
--
-- If you must run SQL directly, execute each ALTER TABLE statement separately
-- and skip any that have already been applied.
-- ─────────────────────────────────────────────────────────────────────────────

USE school_db;

-- ── 1. Extend grades.status ENUM ─────────────────────────────────────────────
--   draft → submitted → published
ALTER TABLE grades
  MODIFY COLUMN status
    ENUM('draft', 'submitted', 'published') NOT NULL DEFAULT 'draft'
    COMMENT 'draft = saved by subject teacher; submitted = sent to homeroom; published = homeroom finalised';

-- ── 2. Add submitted_at audit column ─────────────────────────────────────────
ALTER TABLE grades
  ADD COLUMN submitted_at DATETIME DEFAULT NULL
    COMMENT 'UTC timestamp when subject teacher clicked Send to Homeroom';

-- ── 3. Add submitted_by column (separate from FK — required by MariaDB) ──────
ALTER TABLE grades
  ADD COLUMN submitted_by INT DEFAULT NULL
    COMMENT 'users.id of the subject teacher who submitted this grade row';

-- ── 4. Add FK constraint (separate statement — MariaDB compatible) ────────────
ALTER TABLE grades
  ADD CONSTRAINT fk_grades_submitted_by
    FOREIGN KEY (submitted_by) REFERENCES users(id) ON DELETE SET NULL;
