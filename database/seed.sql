-- =============================================================================
-- database/seed.sql
-- School Management System — Sample / Default Seed Data
-- -----------------------------------------------------------------------------
-- Run this AFTER schema.sql on a fresh database, or re-run at any time —
-- every INSERT uses INSERT IGNORE or ON DUPLICATE KEY UPDATE so it is safe
-- to execute multiple times without producing duplicates or errors.
--
-- Dependency order:
--   users → classes → subjects → teacher_profiles → student_profiles
--        → teacher_assignments
--
-- Default passwords (bcrypt, 12 rounds):
--   admin     → admin123
--   teachers  → teacher123
--   students  → student123
-- =============================================================================

USE school_db;

-- =============================================================================
-- 1. USERS
-- =============================================================================

-- Super Admin account (password: SuperAdmin@1100)
INSERT IGNORE INTO users (name, username, password, role) VALUES
  ('Super Admin', 'superadmin',
   '$2a$12$GCsyux7/kCILG6WZhkdqQ.Z/Y2YeBaRae/n1g0Aw2YUyhcPThqIz6',
   'super_admin');

-- Admin account (password: admin123)
INSERT IGNORE INTO users (name, username, password, role) VALUES
  ('Admin', 'admin',
   '$2a$12$1439hVct9o35jtKETlIvoOVMmJ/8bpPdlPMQ0/kRfwl8sROkJyQX2',
   'admin');

-- Sample teachers (password: teacher123)
INSERT IGNORE INTO users (name, username, password, role) VALUES
  ('Ato Kebede Alemu',  'kebede.alemu',
   '$2a$12$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
   'teacher'),
  ('Demo Teacher',      'teacher1',
   '$2a$12$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
   'teacher');

-- Sample student (password: student123)
INSERT IGNORE INTO users (name, username, password, role) VALUES
  ('Abebe Tadesse', 'abebe.tadesse',
   '$2a$12$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
   'student');

-- =============================================================================
-- 2. CLASSES
-- =============================================================================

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

-- =============================================================================
-- 3. SUBJECTS
-- =============================================================================

INSERT IGNORE INTO subjects (subject_name, subject_code, grade_level) VALUES
  ('Mathematics',        'MATH101', NULL),
  ('English Language',   'ENG101',  NULL),
  ('Physics',            'PHY101',  NULL),
  ('Chemistry',          'CHEM101', NULL),
  ('Biology',            'BIO101',  NULL),
  ('History',            'HIST101', NULL),
  ('Geography',          'GEO101',  NULL),
  ('Amharic',            'AMH101',  NULL),
  ('Civics & Ethics',    'CIV101',  NULL),
  ('Physical Education', 'PE101',   NULL);

-- =============================================================================
-- 4. TEACHER PROFILES
-- =============================================================================

-- Ato Kebede Alemu
INSERT INTO teacher_profiles
  (user_id, first_name, middle_name, gender, phone, qualification, teacher_type)
SELECT id, 'Kebede', 'Alemu', 'male', NULL, NULL, 'subject'
FROM users WHERE username = 'kebede.alemu'
ON DUPLICATE KEY UPDATE first_name = VALUES(first_name);

-- Demo Teacher
INSERT INTO teacher_profiles
  (user_id, first_name, middle_name, gender, phone, qualification, teacher_type)
SELECT id, 'Demo', 'Teacher', 'male', '+251900000000', 'Bachelor''s Degree', 'subject'
FROM users WHERE username = 'teacher1'
ON DUPLICATE KEY UPDATE first_name = VALUES(first_name);

-- =============================================================================
-- 5. STUDENT PROFILE
-- =============================================================================

INSERT INTO student_profiles
  (user_id, first_name, middle_name, last_name, gender,
   class_id, guardian_name, guardian_relationship, guardian_phone_primary)
SELECT
  u.id, 'Abebe', NULL, 'Tadesse', 'male',
  c.id, 'Tadesse Kebede', 'father', '+251911000000'
FROM users u
JOIN classes c ON c.name = 'Grade 9' AND c.section = 'A'
WHERE u.username = 'abebe.tadesse'
ON DUPLICATE KEY UPDATE first_name = VALUES(first_name);

-- =============================================================================
-- END OF SEED DATA
-- =============================================================================
