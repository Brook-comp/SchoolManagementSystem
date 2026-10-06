import { getAuthUser } from "@/lib/auth";
import TeacherAnalyticsClient from "@/components/TeacherAnalyticsClient";

/**
 * Teacher Analytics page — server component wrapper.
 *
 * Reads the authenticated teacher's ID from the JWT cookie server-side
 * (the same pattern used by every other teacher page in this project)
 * and passes it as a prop to the client component for API calls.
 *
 * The teacher layout at src/app/teacher/layout.tsx already handles:
 *   - Auth guard (redirects to /login if unauthenticated or wrong role)
 *   - TeacherPortalLayout (sidebar, header, TeacherFilterContext)
 * so this page only needs to render the page-specific client shell.
 */
export const dynamic = "force-dynamic";

export default function TeacherAnalyticsPage() {
  const user = getAuthUser();

  // Layout-level auth guard should prevent this, but guard defensively.
  if (!user) return null;

  return <TeacherAnalyticsClient teacherId={user.id} />;
}
