import { NextResponse } from "next/server";
import { getAuthUser } from "./auth";

/**
 * Super Admin Authorization Guard
 * 
 * Verifies that the authenticated user has super_admin role.
 * Used for CMS and other super-admin-only operations.
 * 
 * @returns User object if authorized, otherwise throws/redirects
 */
export function requireSuperAdmin() {
  const user = getAuthUser();
  
  if (!user) {
    throw new Error("Unauthorized: Not authenticated");
  }
  
  if (user.role !== "super_admin") {
    throw new Error("Forbidden: Super Admin access required");
  }
  
  return user;
}

/**
 * Super Admin API Response Helper
 * Returns 403 Forbidden if user is not super admin
 */
export function superAdminOnly() {
  try {
    return requireSuperAdmin();
  } catch (error) {
    return null;
  }
}

/**
 * Super Admin Guard for API Routes
 * Returns NextResponse with 403 if not authorized
 */
export function guardSuperAdmin() {
  const user = superAdminOnly();
  
  if (!user) {
    return NextResponse.json(
      { error: "Forbidden: Super Admin access required" },
      { status: 403 }
    );
  }
  
  return user;
}
