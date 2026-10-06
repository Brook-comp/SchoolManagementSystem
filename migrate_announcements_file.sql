-- Migration: add file_path column to announcements
-- Run this ONCE against your existing school_db database.
-- Safe to run multiple times (uses IF NOT EXISTS check via column test).

USE school_db;

ALTER TABLE announcements
  ADD COLUMN IF NOT EXISTS file_path VARCHAR(500) DEFAULT NULL
  AFTER target_role;
