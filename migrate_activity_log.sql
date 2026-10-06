-- ─────────────────────────────────────────────────────────────────────────────
-- migrate_activity_log.sql
-- Creates the activity_log table that drives the Notifications feed.
-- Safe to run multiple times (CREATE TABLE IF NOT EXISTS).
-- ─────────────────────────────────────────────────────────────────────────────
USE school_db;

CREATE TABLE IF NOT EXISTS activity_log (
  id         INT AUTO_INCREMENT PRIMARY KEY,

  -- Who did the action (FK to users; NULL if the actor was deleted)
  actor_id   INT          DEFAULT NULL,
  actor_name VARCHAR(255) NOT NULL,               -- snapshot so deletes don't erase history

  -- What they did
  action     VARCHAR(100) NOT NULL,               -- e.g. "registered_student"
  label      VARCHAR(500) NOT NULL,               -- human-readable sentence fragment

  -- Optional: which record was affected
  target_type VARCHAR(50)  DEFAULT NULL,          -- e.g. "user", "announcement", "grade"
  target_id   INT          DEFAULT NULL,

  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_created_at (created_at DESC)
);
