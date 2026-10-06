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
      className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white hover:border-blue-600 transition-colors"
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
          <h1 className="text-2xl font-bold">Announcements</h1>
          <p className="text-secondary text-sm mt-1">School-wide updates and notices</p>
        </div>
        {announcements.length > 0 && (
          <span className="bg-yellow-100 text-yellow-800 text-sm font-semibold px-3 py-1 rounded-full">
            {announcements.length} notice{announcements.length !== 1 ? "s" : ""}
          </span>
        )}
      </div>

      {loading ? (
        <div className="card text-center py-12 text-secondary">
          <div className="text-3xl mb-2">⏳</div>Loading…
        </div>
      ) : announcements.length === 0 ? (
        <div className="card text-center py-16 text-secondary">
          <div className="text-5xl mb-4">📢</div>
          <p className="font-medium">No announcements yet</p>
          <p className="text-sm mt-1">Check back later for updates from your school</p>
        </div>
      ) : (
        <div className="space-y-4">
          {announcements.map((a, i) => (
            <div key={a.id} className={`card border-l-4 ${i === 0 ? "border-primary" : "border-gray-200"}`}>
              <div className="flex justify-between items-start gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1.5">
                    {i === 0 && (
                      <span className="bg-primary text-white text-xs font-bold px-2 py-0.5 rounded-full">
                        NEW
                      </span>
                    )}
                    <h3 className="font-semibold text-base">{a.title}</h3>
                  </div>
                  <p className="text-secondary text-sm leading-relaxed">{a.content}</p>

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
