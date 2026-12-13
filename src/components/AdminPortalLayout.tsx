"use client";

import { useState } from "react";
import AdminSidebar from "./AdminSidebar";
import AdminHeader  from "./AdminHeader";

interface Props {
  children:   React.ReactNode;
  userName:   string;
  avatarUrl?: string | null;
  role?:      "admin" | "super_admin";
}

export default function AdminPortalLayout({ children, userName, avatarUrl, role }: Props) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="h-screen overflow-hidden portal-bg">

      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar - Absolutely Fixed */}
      <div
        className={`fixed inset-y-0 left-0 z-50 w-64 transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <AdminSidebar userName={userName} avatarUrl={avatarUrl} role={role} />
      </div>

      {/* Main content area - With left margin to accommodate fixed sidebar */}
      <div className="h-full lg:ml-64 flex flex-col overflow-hidden">
        <AdminHeader
          onMenuToggle={() => setSidebarOpen(!sidebarOpen)}
          userName={userName}
        />
        <main className="flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
