import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";

const JWT_SECRET = (() => {
  const secret = process.env.JWT_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error(
      "[auth] JWT_SECRET environment variable is not set. " +
      "Set a long, random string in your .env before starting the server."
    );
  }
  // Development convenience only — never reaches production because of the
  // guard above.
  return secret ?? "dev_fallback_secret_change_before_deploy";
})();

export interface TokenPayload {
  id: number;
  username: string;
  role: "admin" | "teacher" | "student" | "super_admin";
  name: string;
}

/**
 * Whether the `Secure` flag should be set on auth cookies.
 *
 * In a Docker/reverse-proxy setup the Node process sees plain HTTP even
 * though the browser speaks HTTPS to Nginx/Traefik.  We therefore check
 * both NODE_ENV *and* an explicit TRUST_PROXY=1 env var that you set when
 * running behind a TLS-terminating proxy.
 *
 *   Development  → false  (no HTTPS locally)
 *   Docker prod  → true   (set TRUST_PROXY=1 in your docker-compose.yml)
 */
export const cookieSecure =
  process.env.NODE_ENV === "production" ||
  process.env.TRUST_PROXY === "1";

export function signToken(payload: TokenPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: "7d" });
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as TokenPayload;
  } catch {
    return null;
  }
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function comparePassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/**
 * Read auth cookie and verify JWT.
 * Works in Server Components, Route Handlers, and Server Actions.
 */
export function getAuthUser(): TokenPayload | null {
  try {
    const cookieStore = cookies();
    const token = cookieStore.get("auth_token")?.value;
    if (!token) return null;
    return verifyToken(token);
  } catch (error) {
    console.error("[auth] Error getting auth user:", error);
    return null;
  }
}
