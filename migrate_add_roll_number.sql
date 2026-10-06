-- Add roll_number column to student_profiles table
ALTER TABLE student_profiles 
ADD COLUMN roll_number INT DEFAULT NULL AFTER class_id,
ADD INDEX idx_class_roll (class_id, roll_number);

-- Update existing students with initial roll numbers based on alphabetical order by first_name
SET @row_num = 0;
SET @prev_class_id = '';

UPDATE student_profiles sp1
JOIN (
  SELECT 
    id,
    class_id,
    @row_num := CASE 
      WHEN @prev_class_id = class_id THEN @row_num + 1 
      ELSE 1 
    END AS new_roll_number,
    @prev_class_id := class_id
  FROM student_profiles 
  WHERE class_id IS NOT NULL
  ORDER BY class_id, first_name ASC
) sp2 ON sp1.id = sp2.id
SET sp1.roll_number = sp2.new_roll_number;