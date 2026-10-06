-- Migration: Add target audience fields to materials table
-- Run this once against school_db

USE school_db;

-- 1. Make class_id nullable (admin uploads may not target a specific class)
ALTER TABLE materials
  MODIFY COLUMN class_id INT NULL;

-- 2. Add targeting columns
ALTER TABLE materials
  ADD COLUMN target_audience ENUM('all', 'teachers', 'students') NOT NULL DEFAULT 'all'
    AFTER title,
  ADD COLUMN target_teacher_id INT NULL
    AFTER target_audience,
  ADD COLUMN target_grade VARCHAR(50) NULL
    AFTER target_teacher_id,
  ADD COLUMN target_class_id INT NULL
    AFTER target_grade;

-- 3. Add foreign keys for the new nullable reference columns
ALTER TABLE materials
  ADD CONSTRAINT fk_materials_target_teacher
    FOREIGN KEY (target_teacher_id) REFERENCES users(id)   ON DELETE SET NULL,
  ADD CONSTRAINT fk_materials_target_class
    FOREIGN KEY (target_class_id)   REFERENCES classes(id) ON DELETE SET NULL;

-- 4. Back-fill existing rows:
--    All pre-existing materials were teacher/class-scoped, so treat them
--    as targeting the specific section students of their class.
UPDATE materials
SET
  target_audience  = 'students',
  target_class_id  = class_id
WHERE target_audience = 'all'
  AND class_id IS NOT NULL;
