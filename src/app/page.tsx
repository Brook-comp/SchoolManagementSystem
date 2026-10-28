import { redirect } from "next/navigation";
import { getAuthUser } from "@/lib/auth";

export default function HomePage() {
  const user = getAuthUser();
  if (!user) redirect("/login");

  if (user.role === "super_admin") redirect("/admin");
  if (user.role === "admin") redirect("/admin");
  if (user.role === "teacher") redirect("/teacher");
  if (user.role === "student") redirect("/student");

  redirect("/login");
}
