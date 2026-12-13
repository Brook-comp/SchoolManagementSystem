export interface User {
  id: number;
  name: string;
  username: string;
  role: "admin" | "teacher" | "student" | "super_admin";
  created_at?: string;
}

export interface StudentProfile {
  id?: number;
  user_id?: number;
  first_name: string;
  middle_name: string;
  last_name: string;
  gender: "male" | "female";
  class_id: number | null;
  roll_number?: number | null;
  guardian_name: string;
  guardian_relationship: "father" | "mother" | "guardian";
  guardian_phone_primary: string;
  guardian_phone_secondary: string;
  subcity_address: string;
  emergency_contact_phone: string;
  // joined fields
  class_name?: string;
  class_section?: string;
}

export interface Class {
  id: number;
  name: string;
  section: string;
  max_capacity: number;
  enrolled?: number;
  is_full?: boolean;
  homeroom_teacher?: string | null;
}

export interface TeacherProfile {
  id?: number;
  user_id?: number;
  first_name: string;
  middle_name: string;
  gender: "male" | "female";
  phone: string;
  qualification: string;
  teacher_type: string;
  homeroom_class_id: number | null;
  homeroom_class_name?: string | null;
  homeroom_class_section?: string | null;
}

export interface Subject {
  id: number;
  subject_name: string;
  subject_code: string;
  grade_level: string | null;
}

export interface TeacherAssignment {
  id: number;
  teacher_id: number;
  class_id: number;
  subject_id: number;
  teacher_name?: string;
  class_name?: string;
  section?: string;
  subject_name?: string;
}

export interface Grade {
  id: number;
  student_id: number;
  class_id: number;
  subject_id: number;
  test_mark: number;
  exam_mark: number;
  total: number;
  average: number;
  rank: number;
  semester: "1" | "2";
  student_name?: string;
  subject_name?: string;
}

export interface Material {
  id: number;
  teacher_id: number;
  class_id: number;
  file_path: string;
  title: string;
  uploaded_at?: string;
  class_name?: string;
  section?: string;
}

export interface Announcement {
  id: number;
  title: string;
  content: string;
  target_role: "all" | "teacher" | "student";
  created_at?: string;
  file_path?: string | null;
}
