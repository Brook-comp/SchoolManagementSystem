"use client";
import { useEffect, useState } from "react";
import { Announcement } from "@/lib/types";

// ─── File helpers ─────────────────────────────────────────────────────────────

const FILE_ICONS: Record<string, string> = {
  pdf: "📕", doc: "📘", docx: "📘",
  xls: "📗", xlsx: "📗",
  png: "🖼️", jpg: "🖼️", jpeg: "🖼️", webp: "🖼️",
};

function fileIcon(p: string): string {
  const ext = p.split(".").pop()?.toLowerCase() ?? "";
  return FILE_ICONS[ext] ?? "📎";
}
function fileName(p: string): string {
  return decodeURIComponent(p.split("/").pop() ?? p).replace(/^\d+_/, "");
}

function AttachmentBadge({ filePath }: { filePath: string }) {
  return (
    <a
      href={filePath}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 transition-colors"
    >
      {fileIcon(filePath)} {fileName(filePath)} — Download
    </a>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function StudentAnnouncementsPage() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading,       setLoading]       = useState(true);

  useEffect(() => {
    fetch("/api/student/announcements")
      .then(r => r.json())
      .then(d => { setAnnouncements(Array.isArray(d) ? d : []); setLoading(false); });
  }, []);

  function timeAgo(dateStr: string): string {
    const diff = Date.now() - new Date(dateStr).getTime();
    const days = Math.floor(diff / 86400000);
    if (days === 0) return "Today";
    if (days === 1) return "Yesterday";
    if (days < 7)  return `${days} days ago`;
    return new Date(dateStr).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: "var(--card-text)" }}>Announcements</h1>
          <p className="text-sm mt-1" style={{ color: "var(--card-muted)" }}>School-wide updates and notices</p>
        </div>
        {announcements.length > 0 && (
          <span className="bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-sm font-semibold px-3 py-1 rounded-full">
            {announcements.length} notice{announcements.length !== 1 ? "s" : ""}
          </span>
        )}
      </div>

      {loading ? (
        <div className="dk-card text-center py-12" style={{ color: "var(--card-muted)" }}>
          <div className="text-3xl mb-2">⏳</div>Loading…
        </div>
      ) : announcements.length === 0 ? (
        <div className="dk-card text-center py-16" style={{ color: "var(--card-muted)" }}>
          <div className="text-5xl mb-4">📢</div>
          <p className="font-medium" style={{ color: "var(--card-text)" }}>No announcements yet</p>
          <p className="text-sm mt-1">Check back later for updates from your school</p>
        </div>
      ) : (
        <div className="space-y-4">
          {announcements.map((a, i) => (
            <div key={a.id} className={`dk-card border-l-4 ${i === 0 ? "border-emerald-600" : "border-gray-200 dark:border-white/10"}`}>
              <div className="flex justify-between items-start gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1.5">
                    {i === 0 && (
                      <span className="bg-emerald-600 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                        NEW
                      </span>
                    )}
                    <h3 className="font-semibold text-base" style={{ color: "var(--card-text)" }}>{a.title}</h3>
                  </div>
                  <p className="text-sm leading-relaxed" style={{ color: "var(--card-muted)" }}>{a.content}</p>

                  {/* Attachment badge */}
                  {a.file_path && (
                    <div className="mt-2.5">
                      <AttachmentBadge filePath={a.file_path} />
                    </div>
                  )}
                </div>
                <div className="text-xs text-gray-400 whitespace-nowrap shrink-0 mt-1">
                  {timeAgo(a.created_at!)}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
