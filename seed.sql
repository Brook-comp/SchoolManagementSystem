-- ============================================================
-- SEED DATA for School Management System
-- Run this in phpMyAdmin after importing schema.sql
-- ============================================================

USE school_db;

-- ── Admin user (password: admin123) ──────────────────────────
INSERT IGNORE INTO users (name, username, password, role)
VALUES ('Admin', 'admin', '$2a$12$1439hVct9o35jtKETlIvoOVMmJ/8bpPdlPMQ0/kRfwl8sROkJyQX2', 'admin');

-- ── Sample Classes ────────────────────────────────────────────
INSERT IGNORE INTO classes (name, section) VALUES
  ('Grade 9',  'A'),
  ('Grade 9',  'B'),
  ('Grade 9',  'C'),
  ('Grade 10', 'A'),
  ('Grade 10', 'B'),
  ('Grade 11', 'A'),
  ('Grade 11', 'B'),
  ('Grade 12', 'A'),
  ('Grade 12', 'B');

-- ── Sample Subjects ───────────────────────────────────────────
INSERT IGNORE INTO subjects (subject_name, subject_code) VALUES
  ('Mathematics',         'MATH101'),
  ('English Language',    'ENG101'),
  ('Physics',             'PHY101'),
  ('Chemistry',           'CHEM101'),
  ('Biology',             'BIO101'),
  ('History',             'HIST101'),
  ('Geography',           'GEO101'),
  ('Amharic',             'AMH101'),
  ('Civics & Ethics',     'CIV101'),
  ('Physical Education',  'PE101');

-- ── Sample Teacher (password: teacher123) ────────────────────
INSERT IGNORE INTO users (name, username, password, role)
VALUES ('Ato Kebede Alemu', 'kebede.alemu', '$2a$12$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'teacher');

-- ── Sample Student (password: student123) ────────────────────
INSERT IGNORE INTO users (name, username, password, role)
VALUES ('Abebe Tadesse', 'abebe.tadesse', '$2a$12$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'student');
