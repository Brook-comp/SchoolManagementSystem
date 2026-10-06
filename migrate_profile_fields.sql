-- Migration: add email and avatar_url columns to users table
-- Run this once against school_db

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email      VARCHAR(255) DEFAULT NULL AFTER name,
  ADD COLUMN IF NOT EXISTS avatar_url VARCHAR(500) DEFAULT NULL AFTER email;
