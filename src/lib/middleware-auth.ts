/**
 * Lightweight JWT verification for Edge middleware.
 * Does NOT import jsonwebtoken or bcryptjs (Node.js only).
 * Uses manual base64 decode — sufficient for reading the payload.
 */

export interface TokenPayload {
  id: number;
  email: string;
  role: "admin" | "teacher" | "student" | "super_admin";
  name: string;
  exp?: number;
}

/**
 * Decode JWT payload without signature verification.
 * Signature is verified properly in API routes via jsonwebtoken.
 * In middleware we only need the role for routing — the API
 * routes enforce full verification before any data access.
 */
export function decodeToken(token: string): TokenPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;

    // base64url → base64 → decode
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const decoded = atob(padded);
    const payload = JSON.parse(decoded) as TokenPayload;

    // Check expiry
    if (payload.exp && payload.exp * 1000 < Date.now()) return null;

    return payload;
  } catch {
    return null;
  }
}
