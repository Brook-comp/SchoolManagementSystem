/**
 * Extracts the numeric portion from a grade string.
 * "Grade 9" → 9,  "Grade 10" → 10,  "Grade 12A" → 12
 * Falls back to Infinity so unknown grades sort last.
 */
export function gradeToNumber(gradeName: string): number {
  const match = gradeName.match(/\d+/);
  return match ? parseInt(match[0], 10) : Infinity;
}

/**
 * Comparator for grade names — sorts numerically ascending.
 * "Grade 9" < "Grade 10" < "Grade 11" < "Grade 12"
 */
export function compareGrades(a: string, b: string): number {
  const diff = gradeToNumber(a) - gradeToNumber(b);
  if (diff !== 0) return diff;
  return a.localeCompare(b); // tie-break alphabetically
}

/**
 * Comparator for objects that have a `name` (grade) and `section` field.
 * Sections are compared by character code point so the sort is strictly
 * alphabetical (A < B < C …) regardless of locale or collation settings.
 */
export function compareClassObjects<T extends { name: string; section: string }>(
  a: T,
  b: T
): number {
  const gradeDiff = compareGrades(a.name, b.name);
  if (gradeDiff !== 0) return gradeDiff;
  // Compare section letter-by-letter by Unicode code point (locale-independent)
  return compareSections(a.section, b.section);
}

/**
 * Compare two section identifiers strictly by Unicode code point order.
 * Guarantees A < B < C < … < Z regardless of runtime locale.
 */
export function compareSections(a: string, b: string): number {
  const ua = a.toUpperCase();
  const ub = b.toUpperCase();
  for (let i = 0; i < Math.max(ua.length, ub.length); i++) {
    const ca = ua.charCodeAt(i) || 0;
    const cb = ub.charCodeAt(i) || 0;
    if (ca !== cb) return ca - cb;
  }
  return 0;
}

/**
 * Sorts an array of grade name strings numerically then alphabetically.
 */
export function sortGradeNames(names: string[]): string[] {
  return [...names].sort(compareGrades);
}
