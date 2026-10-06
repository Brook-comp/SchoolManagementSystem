-- ─────────────────────────────────────────────────────────────────────────────
-- migrate_report_card_publishing.sql
-- Adds status and published_at columns to classes table for report card publishing.
-- Safe to run multiple times (ALTER TABLE IF NOT EXISTS pattern).
-- ─────────────────────────────────────────────────────────────────────────────
USE school_db;

ALTER TABLE classes
  ADD COLUMN IF NOT EXISTS status      ENUM('draft', 'published') DEFAULT 'draft'   COMMENT 'Report card publishing status',
  ADD COLUMN IF NOT EXISTS published_at TIMESTAMP                DEFAULT NULL       COMMENT 'When report cards were published to students/parents';
