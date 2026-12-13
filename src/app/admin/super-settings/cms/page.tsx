import { getAuthUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import CMSClient from "./CMSClient";

/**
 * CMS (Content Management System) Page
 * Super Admin Only - Manages landing page content
 */
export const dynamic = "force-dynamic";

export default function CMSPage() {
  const user = getAuthUser();

  if (!user || user.role !== "super_admin") {
    redirect("/login");
  }

  return <CMSClient />;
}
