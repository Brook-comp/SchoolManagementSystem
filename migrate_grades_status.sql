-- ─────────────────────────────────────────────────────────────────────────────
-- Migration: grades — add status column
-- Purpose : Tracks whether a grade row is a draft or has been published via
--           the homeroom teacher's report-card workflow.
--
-- Safe to run multiple times (MySQL IF NOT EXISTS guard).
-- ─────────────────────────────────────────────────────────────────────────────

USE school_db;

ALTER TABLE grades
  ADD COLUMN IF NOT EXISTS status
    ENUM('draft', 'published') NOT NULL DEFAULT 'draft'
    COMMENT 'draft = subject teacher saved; published = homeroom finalised';

-- Back-fill existing rows so they are not left with the implicit NULL
-- that would arise if the column was added without DEFAULT.
UPDATE grades SET status = 'draft' WHERE status IS NULL;
