import { getAuthUser } from "@/lib/auth";
import { query }       from "@/lib/db";
import { redirect }    from "next/navigation";
import AdminPortalLayout from "@/components/AdminPortalLayout";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = getAuthUser();
  if (!user || (user.role !== "admin" && user.role !== "super_admin")) redirect("/login");

  // Fetch avatar safely (column may not exist on first run)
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
    <AdminPortalLayout userName={user.name} avatarUrl={avatarUrl} role={user.role as "admin" | "super_admin"}>
      {children}
    </AdminPortalLayout>
  );
}
