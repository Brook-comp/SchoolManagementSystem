import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { decodeToken } from "@/lib/middleware-auth";

const PUBLIC_PATHS = [
  "/landing",
  "/login",
  "/api/auth/login",
  "/api/auth/logout",
  "/api/public",
  "/suspended",
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow public paths
  if (
    pathname === "/" ||
    pathname === "/landing" ||
    PUBLIC_PATHS.some((p) => pathname.startsWith(p))
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get("auth_token")?.value;

  if (!token) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const user = decodeToken(token);
  if (!user) {
    const res = NextResponse.redirect(new URL("/login", request.url));
    res.cookies.delete("auth_token");
    return res;
  }

  // Super admin can access /admin routes freely (no suspension check)
  if (user.role === "super_admin") {
    // Only allow /admin paths for super_admin (same portal)
    if (!pathname.startsWith("/admin") && !pathname.startsWith("/api")) {
      return NextResponse.redirect(new URL("/admin/super-settings", request.url));
    }
    return NextResponse.next();
  }

  // Role-based path guards — redirect to correct portal if wrong role
  if (pathname.startsWith("/admin") && user.role !== "admin") {
    return NextResponse.redirect(new URL(`/${user.role}`, request.url));
  }
  if (pathname.startsWith("/teacher") && user.role !== "teacher") {
    return NextResponse.redirect(new URL(`/${user.role}`, request.url));
  }
  if (pathname.startsWith("/student") && user.role !== "student") {
    return NextResponse.redirect(new URL(`/${user.role}`, request.url));
  }

  // Pass a header so server components can check suspension from a cookie
  // (actual suspension check is done via API at the layout level, not at edge
  // because edge cannot query MySQL — we use a signed cookie set by login)
  const isSuspended = request.cookies.get("sys_suspended")?.value === "1";
  if (isSuspended && !pathname.startsWith("/suspended")) {
    return NextResponse.redirect(new URL("/suspended", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|uploads).*)"],
};
