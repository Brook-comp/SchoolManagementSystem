import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { comparePassword, signToken, cookieSecure } from "@/lib/auth";
import { User } from "@/lib/types";

interface SchoolSettings {
  isSuspended: number;
  licenseExpiryDate: string | null;
}

export async function POST(req: NextRequest) {
  try {
    const { username, password } = await req.json();
    if (!username || !password) {
      return NextResponse.json(
        { error: "Username and password are required" },
        { status: 400 }
      );
    }

    const users = await query<(User & { password: string })[]>(
      "SELECT * FROM users WHERE username = ? LIMIT 1",
      [username]
    );

    if (!users.length) {
      return NextResponse.json(
        { error: "Invalid username or password" },
        { status: 401 }
      );
    }

    const user = users[0];
    const valid = await comparePassword(password, user.password);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid username or password" },
        { status: 401 }
      );
    }

    const token = signToken({
      id: user.id,
      username: user.username,
      role: user.role,
      name: user.name,
    });

    // Check system suspension for non-super_admin users
    let isSuspended = false;
    if (user.role !== "super_admin") {
      try {
        const settings = await query<SchoolSettings[]>(
          "SELECT isSuspended, licenseExpiryDate FROM school_settings LIMIT 1"
        );
        if (settings.length) {
          const s = settings[0];
          const expired =
            s.licenseExpiryDate != null &&
            new Date(s.licenseExpiryDate) < new Date();
          isSuspended = s.isSuspended === 1 || expired;
        }
      } catch {
        // school_settings table may not exist yet — silently continue
      }
    }

    const response = NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        role: user.role,
      },
    });

    const cookieOpts = {
      httpOnly: true,
      secure: cookieSecure,
      sameSite: "lax" as const,
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
    };

    response.cookies.set("auth_token", token, cookieOpts);

    // Set suspension flag as a non-httpOnly cookie so middleware can read it
    response.cookies.set("sys_suspended", isSuspended ? "1" : "0", {
      ...cookieOpts,
      httpOnly: false,
    });

    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[LOGIN ERROR]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
