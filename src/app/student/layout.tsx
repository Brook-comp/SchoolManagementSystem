import { getAuthUser } from "@/lib/auth";
import { query }       from "@/lib/db";
import { redirect }    from "next/navigation";
import StudentPortalLayout from "@/components/StudentPortalLayout";

export default async function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = getAuthUser();
  if (!user || user.role !== "student") redirect("/login");

  let avatarUrl: string | null = null;
  try {
    const rows = await query<{ avatar_url: string | null }[]>(
      "SELECT avatar_url FROM users WHERE id = ? LIMIT 1",
      [user.id]
    );
    avatarUrl = rows[0]?.avatar_url ?? null;
  } catch {
    avatarUrl = null;
  }

  return (
    <StudentPortalLayout userName={user.name} avatarUrl={avatarUrl}>
      {children}
    </StudentPortalLayout>
  );
}
