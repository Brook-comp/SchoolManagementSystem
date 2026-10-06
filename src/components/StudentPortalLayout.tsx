"use client";

import { useState } from "react";
import StudentSidebar from "./StudentSidebar";
import StudentHeader  from "./StudentHeader";

interface Props {
  children:   React.ReactNode;
  userName:   string;
  avatarUrl?: string | null;
}

export default function StudentPortalLayout({ children, userName, avatarUrl }: Props) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="flex h-screen overflow-hidden portal-bg">

      {sidebarOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      <div className={`fixed lg:static inset-y-0 left-0 z-50 flex-shrink-0 transition-transform duration-300 ease-in-out lg:translate-x-0 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <StudentSidebar userName={userName} avatarUrl={avatarUrl} />
      </div>

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <StudentHeader onMenuToggle={() => setSidebarOpen(!sidebarOpen)} />
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-7">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
