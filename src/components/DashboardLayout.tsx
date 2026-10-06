import Sidebar from "./Sidebar";

interface DashboardLayoutProps {
  children: React.ReactNode;
  role: "admin" | "teacher" | "student";
  userName: string;
}

export default function DashboardLayout({
  children,
  role,
  userName,
}: DashboardLayoutProps) {
  return (
    // Full-viewport flex container — never taller than the screen
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar — fixed width, full height, never scrolls with content */}
      <aside className="flex-shrink-0 w-64 h-screen overflow-y-auto sticky top-0">
        <Sidebar role={role} userName={userName} />
      </aside>

      {/* Main content — scrolls independently */}
      <main className="flex-1 overflow-y-auto bg-gray-50">
        <div className="p-8">{children}</div>
      </main>
    </div>
  );
}
