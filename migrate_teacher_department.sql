-- Migration: add department column to teacher_profiles
-- Run once: mysql -u root school_db < migrate_teacher_department.sql
--
-- department stores the instructor's faculty/department name
-- (e.g. "Natural Sciences", "Mathematics Department").
-- NULL means "not set" — the application falls back to the teacher's
-- primary assigned subject name in that case.

ALTER TABLE teacher_profiles
  ADD COLUMN IF NOT EXISTS department VARCHAR(150) DEFAULT NULL
    COMMENT 'Faculty / department name; NULL = derive from assigned subject'
    AFTER teacher_type;
