-- =============================================================================
-- database/schema.sql
-- School Management System — Complete Database Schema
-- -----------------------------------------------------------------------------
-- This is the single source of truth for the entire database structure.
-- It consolidates the original schema.sql plus every migration ever applied.
--
-- HOW TO USE (fresh install):
--   mysql -u root -p < database/schema.sql
--   mysql -u root -p < database/seed.sql
--
-- Safe to re-run: all statements use IF NOT EXISTS.
-- =============================================================================

CREATE DATABASE IF NOT EXISTS school_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE school_db;

-- =============================================================================
-- SECTION 1: USERS & AUTHENTICATION
-- =============================================================================

CREATE TABLE IF NOT EXISTS users (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(255) NOT NULL,
  email       VARCHAR(255) DEFAULT NULL,
  avatar_url  VARCHAR(500) DEFAULT NULL,
  username    VARCHAR(100) NOT NULL UNIQUE,
  password    VARCHAR(255) NOT NULL,
  role        ENUM('admin','teacher','student','super_admin') NOT NULL DEFAULT 'student',
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- SECTION 2: ACADEMIC STRUCTURE — Classes & Subjects
-- =============================================================================

CREATE TABLE IF NOT EXISTS classes (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  section       VARCHAR(10)  NOT NULL,
  max_capacity  INT          NOT NULL DEFAULT 40,
  -- Report-card publishing state
  grades_locked TINYINT(1)   NOT NULL DEFAULT 0
    COMMENT '1 = homeroom teacher has locked grades for this class',
  status        ENUM('draft','published') DEFAULT 'draft'
    COMMENT 'Report card publishing status',
  published_at  DATETIME DEFAULT NULL
    COMMENT 'UTC timestamp when report cards were published'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS subjects (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  subject_name  VARCHAR(100) NOT NULL,
  subject_code  VARCHAR(20)  NOT NULL UNIQUE,
  grade_level   VARCHAR(20)  DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- SECTION 3: TEACHER DATA
-- =============================================================================

CREATE TABLE IF NOT EXISTS teacher_profiles (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  user_id           INT          NOT NULL UNIQUE,
  first_name        VARCHAR(100) NOT NULL,
  middle_name       VARCHAR(100) DEFAULT NULL,
  gender            ENUM('male','female') NOT NULL,
  phone             VARCHAR(30)  DEFAULT NULL,
  qualification     VARCHAR(50)  DEFAULT NULL,
  teacher_type      VARCHAR(50)  DEFAULT NULL,
  department        VARCHAR(150) DEFAULT NULL
    COMMENT 'Faculty / department name; NULL = derive from assigned subject',
  homeroom_class_id INT          DEFAULT NULL,
  created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Which teacher teaches which subject in which class
CREATE TABLE IF NOT EXISTS teacher_assignments (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  teacher_id  INT NOT NULL,
  class_id    INT NOT NULL,
  subject_id  INT NOT NULL,
  FOREIGN KEY (teacher_id)  REFERENCES users(id)    ON DELETE CASCADE,
  FOREIGN KEY (class_id)    REFERENCES classes(id)  ON DELETE CASCADE,
  FOREIGN KEY (subject_id)  REFERENCES subjects(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- SECTION 4: STUDENT DATA
-- =============================================================================

CREATE TABLE IF NOT EXISTS student_profiles (
  id                       INT AUTO_INCREMENT PRIMARY KEY,
  user_id                  INT          NOT NULL UNIQUE,
  first_name               VARCHAR(100) NOT NULL,
  middle_name              VARCHAR(100) DEFAULT NULL,
  last_name                VARCHAR(100) NOT NULL,
  gender                   ENUM('male','female') NOT NULL,
  class_id                 INT          DEFAULT NULL,
  roll_number              INT          DEFAULT NULL,
  guardian_name            VARCHAR(255) NOT NULL,
  guardian_relationship    ENUM('father','mother','guardian') NOT NULL DEFAULT 'guardian',
  guardian_phone_primary   VARCHAR(30)  NOT NULL,
  guardian_phone_secondary VARCHAR(30)  DEFAULT NULL,
  subcity_address          VARCHAR(255) DEFAULT NULL,
  emergency_contact_phone  VARCHAR(30)  DEFAULT NULL,
  created_at               TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id)  REFERENCES users(id)   ON DELETE CASCADE,
  FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE SET NULL,
  INDEX idx_class_roll (class_id, roll_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- SECTION 5: GRADING
-- =============================================================================

-- Assessment weight config (CA vs Final split, per teacher/class/subject/semester)
CREATE TABLE IF NOT EXISTS assessment_configs (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  teacher_id       INT           NOT NULL,
  class_id         INT           NOT NULL,
  subject_id       INT           NOT NULL,
  semester         ENUM('1','2') NOT NULL,
  academic_year    VARCHAR(9)    NOT NULL DEFAULT '2024-2025',
  -- Overall split (ca_percentage + final_percentage must = 100, enforced in API)
  ca_percentage    DECIMAL(5,2)  NOT NULL DEFAULT 50.00,
  final_percentage DECIMAL(5,2)  NOT NULL DEFAULT 50.00,
  -- JSON array of CA components: [{"key":"quiz","label":"Quiz","max":10}, ...]
  ca_components    JSON          NOT NULL,
  -- Locked once grades exist for this session
  is_locked        TINYINT(1)    NOT NULL DEFAULT 0,
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_config (teacher_id, class_id, subject_id, semester, academic_year),
  FOREIGN KEY (teacher_id)  REFERENCES users(id)    ON DELETE CASCADE,
  FOREIGN KEY (class_id)    REFERENCES classes(id)  ON DELETE CASCADE,
  FOREIGN KEY (subject_id)  REFERENCES subjects(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Individual grade rows (one per student × class × subject × semester)
CREATE TABLE IF NOT EXISTS grades (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  student_id      INT           NOT NULL,
  class_id        INT           NOT NULL,
  subject_id      INT           NOT NULL,
  -- CA component marks (persisted individually for lossless reload)
  quiz_mark       DECIMAL(5,2)  DEFAULT NULL,
  assignment_mark DECIMAL(5,2)  DEFAULT NULL,
  mid_mark        DECIMAL(5,2)  DEFAULT NULL,
  extra_marks     JSON          DEFAULT NULL
    COMMENT 'Additional dynamic CA components stored as {"key": value, ...}',
  -- Legacy / computed columns
  test_mark       DECIMAL(5,2)  DEFAULT 0,
  exam_mark       DECIMAL(5,2)  DEFAULT 0,
  total           DECIMAL(5,2)  DEFAULT 0,
  average         DECIMAL(5,2)  DEFAULT 0,
  `rank`          INT           DEFAULT 0,
  semester        ENUM('1','2') NOT NULL,
  -- Workflow state
  status          ENUM('draft','submitted','published') NOT NULL DEFAULT 'draft'
    COMMENT 'draft=saved by teacher; submitted=sent to homeroom; published=finalised',
  submitted_at    DATETIME      DEFAULT NULL
    COMMENT 'UTC timestamp when subject teacher submitted this grade',
  submitted_by    INT           DEFAULT NULL
    COMMENT 'users.id of the subject teacher who submitted',
  UNIQUE KEY uq_grade_entry (student_id, class_id, subject_id, semester),
  FOREIGN KEY (student_id)   REFERENCES users(id)    ON DELETE CASCADE,
  FOREIGN KEY (class_id)     REFERENCES classes(id)  ON DELETE CASCADE,
  FOREIGN KEY (subject_id)   REFERENCES subjects(id) ON DELETE CASCADE,
  FOREIGN KEY (submitted_by) REFERENCES users(id)    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Homeroom summary totals per student per academic year (report card aggregates)
CREATE TABLE IF NOT EXISTS student_summaries (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  student_id         INT          NOT NULL,
  class_id           INT          NOT NULL,
  academic_year      VARCHAR(9)   NOT NULL,
  sem1_total         DECIMAL(7,2) DEFAULT NULL,
  sem1_avg           DECIMAL(5,2) DEFAULT NULL,
  sem1_rank          INT          DEFAULT NULL,
  sem1_subject_count INT          DEFAULT NULL,
  sem2_total         DECIMAL(7,2) DEFAULT NULL,
  sem2_avg           DECIMAL(5,2) DEFAULT NULL,
  sem2_rank          INT          DEFAULT NULL,
  sem2_subject_count INT          DEFAULT NULL,
  yearly_avg         DECIMAL(5,2) DEFAULT NULL,
  yearly_rank        INT          DEFAULT NULL,
  created_at         TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at         TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_summary (student_id, class_id, academic_year),
  FOREIGN KEY (student_id) REFERENCES users(id)   ON DELETE CASCADE,
  FOREIGN KEY (class_id)   REFERENCES classes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- SECTION 6: CONTENT — Materials, Announcements, News, Gallery, Site Settings
-- =============================================================================

-- Uploaded learning materials with audience targeting
CREATE TABLE IF NOT EXISTS materials (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  teacher_id        INT          NOT NULL,
  -- class_id is nullable: admin uploads may not target a specific class
  class_id          INT          DEFAULT NULL,
  file_path         VARCHAR(500) NOT NULL,
  file_size         BIGINT       DEFAULT NULL
    COMMENT 'File size in bytes',
  file_type         VARCHAR(100) DEFAULT NULL
    COMMENT 'MIME type or extension',
  title             VARCHAR(255) NOT NULL,
  -- Audience targeting
  target_audience   ENUM('all','teachers','students') NOT NULL DEFAULT 'all',
  target_teacher_id INT          DEFAULT NULL,
  target_grade      VARCHAR(50)  DEFAULT NULL,
  target_class_id   INT          DEFAULT NULL,
  description       TEXT         DEFAULT NULL,
  uploaded_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (teacher_id)        REFERENCES users(id)   ON DELETE CASCADE,
  FOREIGN KEY (class_id)          REFERENCES classes(id) ON DELETE SET NULL,
  CONSTRAINT fk_materials_target_teacher
    FOREIGN KEY (target_teacher_id) REFERENCES users(id)   ON DELETE SET NULL,
  CONSTRAINT fk_materials_target_class
    FOREIGN KEY (target_class_id)   REFERENCES classes(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS announcements (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  title       VARCHAR(255) NOT NULL,
  content     TEXT         NOT NULL,
  target_role ENUM('all','teacher','student') NOT NULL DEFAULT 'all',
  file_path   VARCHAR(500) DEFAULT NULL,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS news_items (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  title          VARCHAR(255) NOT NULL,
  content        TEXT         NOT NULL,
  excerpt        VARCHAR(500) DEFAULT NULL,
  category       VARCHAR(50)  DEFAULT 'news',
  featured_image VARCHAR(500) DEFAULT NULL,
  is_published   TINYINT(1)   DEFAULT 0,
  publish_date   DATE         DEFAULT NULL,
  display_order  INT          DEFAULT 0,
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by     INT DEFAULT NULL,
  updated_by     INT DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gallery_items (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  title         VARCHAR(255) NOT NULL,
  description   TEXT         DEFAULT NULL,
  image_url     VARCHAR(500) NOT NULL,
  category      VARCHAR(50)  DEFAULT 'other',
  display_order INT          DEFAULT 0,
  is_active     TINYINT(1)   DEFAULT 1,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by    INT DEFAULT NULL,
  updated_by    INT DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS academic_programs (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  title         VARCHAR(255) NOT NULL,
  description   TEXT         DEFAULT NULL,
  icon          VARCHAR(100) DEFAULT 'BookOpen',
  image_url     VARCHAR(500) DEFAULT NULL,
  grade_levels  VARCHAR(100) DEFAULT NULL,
  display_order INT          DEFAULT 0,
  is_active     TINYINT(1)   DEFAULT 1,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_by    INT DEFAULT NULL,
  updated_by    INT DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS site_settings (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  setting_key   VARCHAR(100) NOT NULL UNIQUE,
  setting_value TEXT         DEFAULT NULL,
  setting_type  ENUM('text','textarea','url','image','email','phone') DEFAULT 'text',
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by    INT DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- SECTION 7: AUDIT & NOTIFICATIONS
-- =============================================================================

-- Live activity feed (drives the Notifications panel)
CREATE TABLE IF NOT EXISTS activity_log (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  actor_id    INT          DEFAULT NULL,
  actor_name  VARCHAR(255) NOT NULL,
  action      VARCHAR(100) NOT NULL,
  label       VARCHAR(500) NOT NULL,
  target_type VARCHAR(50)  DEFAULT NULL
    COMMENT 'e.g. "user", "announcement", "grade"',
  target_id   INT          DEFAULT NULL,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_created_at (created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- CMS change audit trail
CREATE TABLE IF NOT EXISTS cms_audit_log (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  table_name  VARCHAR(100) NOT NULL,
  record_id   INT          NOT NULL,
  action      ENUM('create','update','delete') NOT NULL,
  old_value   TEXT         DEFAULT NULL,
  new_value   TEXT         DEFAULT NULL,
  changed_by  INT          NOT NULL,
  changed_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  ip_address  VARCHAR(45)  DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- END OF SCHEMA
-- =============================================================================
