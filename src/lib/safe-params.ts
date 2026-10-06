/**
 * Safe parameter and data access utilities
 * Prevents runtime errors from undefined/null access
 */

/**
 * Safely get a number from URL search params
 */
export function getSafeNumber(
  searchParams: URLSearchParams | null, 
  key: string, 
  defaultValue: number | null = null
): number | null {
  if (!searchParams) return defaultValue;
  
  const value = searchParams.get(key);
  if (!value) return defaultValue;
  
  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? defaultValue : parsed;
}

/**
 * Safely get a string from URL search params
 */
export function getSafeString(
  searchParams: URLSearchParams | null, 
  key: string, 
  defaultValue: string = ""
): string {
  if (!searchParams) return defaultValue;
  return searchParams.get(key) ?? defaultValue;
}

/**
 * Safely get an ID from an object with null checks
 */
export function getSafeId(obj: any): number | null {
  if (!obj || typeof obj !== 'object') return null;
  
  const id = obj.id;
  if (typeof id === 'number') return id;
  if (typeof id === 'string') {
    const parsed = parseInt(id, 10);
    return isNaN(parsed) ? null : parsed;
  }
  
  return null;
}

/**
 * Safely get a string property from an object
 */
export function getSafeProperty(obj: any, key: string, fallback: string = ""): string {
  if (!obj || typeof obj !== 'object') return fallback;
  
  const value = obj[key];
  return typeof value === 'string' ? value : fallback;
}

/**
 * Safely get a role from an object
 */
export function getSafeRole(obj: any): 'admin' | 'teacher' | 'student' | null {
  const role = getSafeProperty(obj, 'role');
  if (role === 'admin' || role === 'teacher' || role === 'student') {
    return role;
  }
  return null;
}

/**
 * Type-safe array checker
 */
export function isSafeArray<T>(value: any): value is T[] {
  return Array.isArray(value);
}

/**
 * Safe navigation route builder with validation
 */
export function buildSafeRoute(
  basePath: string, 
  params: Record<string, string | number | null | undefined>
): string {
  // Use a dummy base so the URL constructor can parse relative paths.
  // The base is never used in the output — only pathname + search are returned.
  const DUMMY_BASE = "http://n";
  const url = new URL(basePath, DUMMY_BASE);
  
  Object.entries(params).forEach(([key, value]) => {
    if (value != null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  });
  
  return url.pathname + url.search;
}

/**
 * Defensive database result handler
 */
export function safeDatabaseResult<T>(
  result: any, 
  validator: (item: any) => item is T
): T[] {
  if (!isSafeArray(result)) {
    console.warn('Database result is not an array:', result);
    return [];
  }
  
  return result.filter(validator);
}

/**
 * Safe async operation wrapper
 */
export async function safeAsync<T>(
  operation: () => Promise<T>,
  fallback: T,
  errorContext: string = 'Unknown operation'
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    console.error(`[${errorContext}] Error:`, error);
    return fallback;
  }
}