import { query } from "@/lib/db";

/**
 * Clean a string to be username-compatible:
 * - Convert to lowercase
 * - Remove spaces, dots, and special characters
 * - Keep only letters and numbers
 */
function cleanForUsername(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]/g, '') // Remove all non-alphanumeric characters
    .replace(/\s+/g, ''); // Remove any remaining spaces
}

/**
 * Check if a username already exists in the database
 */
async function isUsernameExists(username: string): Promise<boolean> {
  try {
    const result = await query<{ count: number }[]>(
      "SELECT COUNT(*) as count FROM users WHERE username = ?",
      [username]
    );
    return result[0].count > 0;
  } catch (error) {
    console.error("Error checking username:", error);
    return true; // Assume exists on error for safety
  }
}

/**
 * Generate a unique username based on names
 * Pattern Priority:
 * 1. firstname + fathername (e.g., "gebruayele")
 * 2. firstname + fathername + grandfathername (e.g., "gebruayelemantegbot")
 * 3. firstname + fathername + 2-digit number (e.g., "gebruayele01")
 */
export async function generateUniqueUsername(
  firstName: string,
  middleName?: string,
  lastName?: string
): Promise<string> {
  const cleanFirst = cleanForUsername(firstName);
  const cleanMiddle = middleName ? cleanForUsername(middleName) : '';
  const cleanLast = lastName ? cleanForUsername(lastName) : '';

  if (!cleanFirst) {
    throw new Error("First name is required for username generation");
  }

  // Pattern 1: firstname + fathername
  let baseUsername = cleanFirst;
  if (cleanMiddle) {
    baseUsername += cleanMiddle;
  }

  // Check if base username is available
  if (!(await isUsernameExists(baseUsername))) {
    return baseUsername;
  }

  // Pattern 2: firstname + fathername + grandfathername
  if (cleanLast) {
    const extendedUsername = baseUsername + cleanLast;
    if (!(await isUsernameExists(extendedUsername))) {
      return extendedUsername;
    }
  }

  // Pattern 3: firstname + fathername + 2-digit number
  for (let i = 1; i <= 99; i++) {
    const numberedUsername = baseUsername + i.toString().padStart(2, '0');
    if (!(await isUsernameExists(numberedUsername))) {
      return numberedUsername;
    }
  }

  // Fallback: add timestamp if all else fails
  const timestamp = Date.now().toString().slice(-4);
  const fallbackUsername = baseUsername + timestamp;
  
  // Final check - if this also exists, return it anyway (extremely unlikely)
  return fallbackUsername;
}

/**
 * Generate username preview (same logic but without database checks)
 * Used for real-time preview in forms
 */
export function generateUsernamePreview(
  firstName: string,
  middleName?: string,
  lastName?: string
): string {
  const cleanFirst = cleanForUsername(firstName);
  const cleanMiddle = middleName ? cleanForUsername(middleName) : '';
  
  if (!cleanFirst) {
    return '';
  }

  // Show the base pattern as preview
  let preview = cleanFirst;
  if (cleanMiddle) {
    preview += cleanMiddle;
  }
  
  return preview;
}