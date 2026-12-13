import { getAuthUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import SuperSettingsClient from "./SuperSettingsClient";

export const dynamic = "force-dynamic";

export default async function SuperSettingsPage() {
  const user = getAuthUser();
  if (!user || user.role !== "super_admin") redirect("/login");

  return <SuperSettingsClient />;
}
