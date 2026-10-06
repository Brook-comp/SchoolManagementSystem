-- ─────────────────────────────────────────────────────────────────────────────
-- Migration: assessment_configs
-- Purpose : Stores per-teacher, per-class, per-subject, per-semester dynamic
--           CA/Final weight configurations.
--
-- Rules enforced at the API layer:
--   ca_percentage + final_percentage MUST equal 100
--   Once grades are recorded for the session the row is locked (is_locked = 1)
-- ─────────────────────────────────────────────────────────────────────────────

USE school_db;

-- ── assessment_configs ────────────────────────────────────────────────────────
-- One row per (teacher_id, class_id, subject_id, semester, academic_year).
-- ca_components is a JSON array of objects:
--   [{ "key": "quiz", "label": "Quiz", "max": 10 },
--    { "key": "assignment", "label": "Assignment", "max": 20 }, ...]
-- The sum of component "max" values MUST equal ca_percentage (enforced in API).
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS assessment_configs (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  teacher_id      INT         NOT NULL,
  class_id        INT         NOT NULL,
  subject_id      INT         NOT NULL,
  semester        ENUM('1','2') NOT NULL,
  academic_year   VARCHAR(9)  NOT NULL DEFAULT '2024-2025',

  -- Overall split (must sum to 100)
  ca_percentage   DECIMAL(5,2) NOT NULL DEFAULT 50.00,
  final_percentage DECIMAL(5,2) NOT NULL DEFAULT 50.00,

  -- JSON breakdown of the CA portion, e.g.
  -- [{"key":"quiz","label":"Quiz","max":10},
  --  {"key":"assignment","label":"Assignment","max":20},
  --  {"key":"mid","label":"Mid-Exam","max":20}]
  ca_components   JSON NOT NULL,

  -- Locked once grades exist for this session; weight editing is forbidden
  is_locked       TINYINT(1) NOT NULL DEFAULT 0,

  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  UNIQUE KEY uq_config (teacher_id, class_id, subject_id, semester, academic_year),

  FOREIGN KEY (teacher_id)  REFERENCES users(id)    ON DELETE CASCADE,
  FOREIGN KEY (class_id)    REFERENCES classes(id)  ON DELETE CASCADE,
  FOREIGN KEY (subject_id)  REFERENCES subjects(id) ON DELETE CASCADE
);

-- ── grades: add per-component columns (idempotent ALTERs) ────────────────────
-- We persist each CA component separately so the gradebook can reload them
-- without lossy reverse-splitting.  New columns default to NULL so existing
-- rows are unaffected.
ALTER TABLE grades
  ADD COLUMN IF NOT EXISTS quiz_mark       DECIMAL(5,2) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS assignment_mark DECIMAL(5,2) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS mid_mark        DECIMAL(5,2) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS extra_marks     JSON DEFAULT NULL;
-- extra_marks stores additional dynamic columns as {"key": value, ...}

-- ── grades: add UNIQUE KEY required by ON DUPLICATE KEY UPDATE ───────────────
-- Only add if it doesn't already exist (MySQL doesn't support IF NOT EXISTS
-- for indexes, so we use a stored procedure pattern).
SET @uq_exists = (
  SELECT COUNT(*)
  FROM   information_schema.TABLE_CONSTRAINTS
  WHERE  TABLE_SCHEMA = DATABASE()
    AND  TABLE_NAME   = 'grades'
    AND  CONSTRAINT_NAME = 'uq_grade_entry'
    AND  CONSTRAINT_TYPE = 'UNIQUE'
);

SET @sql = IF(
  @uq_exists = 0,
  'ALTER TABLE grades ADD UNIQUE KEY uq_grade_entry (student_id, class_id, subject_id, semester)',
  'SELECT ''uq_grade_entry already exists'' AS info'
);

PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
