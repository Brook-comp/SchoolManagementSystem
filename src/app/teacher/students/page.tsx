"use client";

import { useEffect, useMemo, useState } from "react";
import { useTeacherFilter } from "@/context/TeacherFilterContext";
import { Users, Search, Phone, AlertCircle } from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Student {
  user_id:                 number;
  name:                    string;
  first_name:              string | null;
  last_name:               string | null;
  gender:                  "male" | "female";
  class_id:                number;
  class_name:              string;
  section:                 string;
  guardian_name:           string;
  guardian_relationship:   string;
  guardian_phone_primary:  string;
  emergency_contact_phone: string | null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function displayName(s: Student): string {
  if (s.first_name && s.last_name) return `${s.first_name} ${s.last_name}`;
  return s.name;
}

function registrationNo(userId: number): string {
  return `STU-${String(userId).padStart(5, "0")}`;
}

// ─── Gender badge ─────────────────────────────────────────────────────────────

function GenderBadge({ gender }: { gender: "male" | "female" }) {
  const isFemale = gender === "female";
  return (
    <span
      className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full capitalize"
      style={{
        background: isFemale ? "rgba(236,72,153,0.12)" : "rgba(56,189,248,0.12)",
        color:      isFemale ? "#f472b6"                : "#38bdf8",
        border:     `1px solid ${isFemale ? "rgba(236,72,153,0.25)" : "rgba(56,189,248,0.25)"}`,
      }}
    >
      {isFemale ? "♀" : "♂"} {gender}
    </span>
  );
}

// ─── Status badge (always Active/Enrolled for now) ────────────────────────────

function StatusBadge() {
  return (
    <span
      className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full"
      style={{
        background: "rgba(34,197,94,0.12)",
        color:      "#4ade80",
        border:     "1px solid rgba(34,197,94,0.25)",
      }}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-green-400 inline-block" />
      Enrolled
    </span>
  );
}

// ─── Skeleton row ─────────────────────────────────────────────────────────────

function SkeletonRow() {
  return (
    <tr className="animate-pulse">
      {[40, 160, 90, 120, 140, 90, 80].map((w, i) => (
        <td key={i} className="px-4 py-3.5">
          <div
            className="h-3.5 rounded"
            style={{ width: w, background: "var(--card-border)" }}
          />
        </td>
      ))}
    </tr>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function StudentDirectoryPage() {
  const { selectedClassId, filterLabel } = useTeacherFilter();

  const [students, setStudents] = useState<Student[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState<string | null>(null);
  const [search,   setSearch]   = useState("");

  // ── Fetch whenever the header filter changes ───────────────────────────────
  useEffect(() => {
    setLoading(true);
    setError(null);

    const params = new URLSearchParams();
    if (selectedClassId !== "all") params.set("class_id", selectedClassId);

    fetch(`/api/teacher/students?${params.toString()}`)
      .then(async res => {
        if (!res.ok) throw new Error(`Server error (${res.status})`);
        return res.json() as Promise<Student[]>;
      })
      .then(data => {
        setStudents(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch(err => {
        setError(err.message ?? "Failed to load students");
        setLoading(false);
      });
  }, [selectedClassId]);

  // Reset search when scope changes so stale text doesn't hide results
  useEffect(() => { setSearch(""); }, [selectedClassId]);

  // ── Client-side search (by name or registration number) ───────────────────
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter(s =>
      displayName(s).toLowerCase().includes(q) ||
      registrationNo(s.user_id).toLowerCase().includes(q) ||
      String(s.user_id).includes(q)
    );
  }, [students, search]);

  // ── Derived counts ─────────────────────────────────────────────────────────
  const maleCount   = students.filter(s => s.gender === "male").length;
  const femaleCount = students.filter(s => s.gender === "female").length;

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-5">

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1
            className="text-2xl font-bold flex items-center gap-2"
            style={{ color: "var(--card-text)" }}
          >
            <Users className="w-6 h-6 text-emerald-500" />
            Student Directory
          </h1>
          <p className="text-sm mt-0.5" style={{ color: "var(--card-muted)" }}>
            {selectedClassId === "all"
              ? "All students across your assigned classes"
              : `Students enrolled in ${filterLabel}`}
          </p>
        </div>

        {/* Count badges */}
        {!loading && students.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className="text-xs font-semibold px-3 py-1.5 rounded-full"
              style={{
                background: "rgba(16,185,129,0.10)",
                color:      "#34d399",
                border:     "1px solid rgba(16,185,129,0.25)",
              }}
            >
              {students.length} student{students.length !== 1 ? "s" : ""}
            </span>
            <span
              className="text-xs font-semibold px-3 py-1.5 rounded-full"
              style={{
                background: "rgba(56,189,248,0.10)",
                color:      "#38bdf8",
                border:     "1px solid rgba(56,189,248,0.25)",
              }}
            >
              ♂ {maleCount}
            </span>
            <span
              className="text-xs font-semibold px-3 py-1.5 rounded-full"
              style={{
                background: "rgba(236,72,153,0.10)",
                color:      "#f472b6",
                border:     "1px solid rgba(236,72,153,0.25)",
              }}
            >
              ♀ {femaleCount}
            </span>
          </div>
        )}
      </div>

      {/* ── Search bar ──────────────────────────────────────────────────── */}
      <div className="relative max-w-sm">
        <Search
          className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
          style={{ color: "var(--card-muted)" }}
        />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search by name or student ID…"
          className="w-full pl-9 pr-4 py-2 text-sm rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-colors"
          style={{
            background:  "var(--card-bg)",
            border:      "1px solid var(--card-border)",
            color:       "var(--card-text)",
          }}
          aria-label="Search students"
        />
        {search && (
          <button
            onClick={() => setSearch("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold transition-colors"
            style={{ color: "var(--card-muted)" }}
            aria-label="Clear search"
          >
            ✕
          </button>
        )}
      </div>

      {/* ── Error state ─────────────────────────────────────────────────── */}
      {error && !loading && (
        <div
          className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm"
          style={{
            background: "rgba(239,68,68,0.08)",
            border:     "1px solid rgba(239,68,68,0.25)",
            color:      "#fca5a5",
          }}
          role="alert"
        >
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
          <button
            onClick={() => window.location.reload()}
            className="ml-auto text-xs font-semibold underline"
          >
            Retry
          </button>
        </div>
      )}

      {/* ── Main table card ──────────────────────────────────────────────── */}
      <div className="dk-card overflow-hidden p-0 rounded-xl">

        {/* Table header */}
        <div
          className="px-5 py-3.5 flex items-center gap-2"
          style={{ borderBottom: "1px solid var(--card-border)" }}
        >
          <Users className="w-4 h-4 text-emerald-500" />
          <span className="font-semibold text-sm" style={{ color: "var(--card-text)" }}>
            {loading
              ? "Loading…"
              : search
              ? `${filtered.length} of ${students.length} student${students.length !== 1 ? "s" : ""}`
              : `${students.length} student${students.length !== 1 ? "s" : ""} · ${filterLabel}`}
          </span>
        </div>

        {/* Loading skeleton */}
        {loading ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead style={{ borderBottom: "1px solid var(--card-border)" }}>
                <tr>
                  {["Reg. No.", "Full Name", "Gender", "Class", "Guardian", "Contact", "Status"].map(h => (
                    <th
                      key={h}
                      className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-wide"
                      style={{ color: "var(--card-muted)" }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="dk-divide">
                {Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} />)}
              </tbody>
            </table>
          </div>
        ) : students.length === 0 && !error ? (
          /* Empty state */
          <div className="text-center py-20" style={{ color: "var(--card-muted)" }}>
            <Users className="w-12 h-12 mx-auto mb-4 opacity-25" />
            <p className="text-base font-semibold" style={{ color: "var(--card-text)" }}>
              No students found
            </p>
            <p className="text-sm mt-1 max-w-xs mx-auto">
              {selectedClassId === "all"
                ? "No students are enrolled in any of your assigned classes yet."
                : `No students are enrolled in ${filterLabel} yet.`}
            </p>
          </div>
        ) : filtered.length === 0 ? (
          /* Search no-results */
          <div className="text-center py-16" style={{ color: "var(--card-muted)" }}>
            <Search className="w-10 h-10 mx-auto mb-3 opacity-25" />
            <p className="text-sm font-semibold" style={{ color: "var(--card-text)" }}>
              No results for &ldquo;{search}&rdquo;
            </p>
            <p className="text-xs mt-1">Try a different name or student ID</p>
          </div>
        ) : (
          /* Data table */
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[700px]">
              <thead style={{ borderBottom: "1px solid var(--card-border)" }}>
                <tr style={{ background: "var(--hover-bg)" }}>
                  {[
                    "Reg. No.",
                    "Full Name",
                    "Gender",
                    "Class / Section",
                    "Guardian",
                    "Emergency Contact",
                    "Status",
                  ].map(h => (
                    <th
                      key={h}
                      className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-wide whitespace-nowrap"
                      style={{ color: "var(--card-muted)" }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="dk-divide">
                {filtered.map(s => (
                  <tr
                    key={s.user_id}
                    className="dk-hover transition-colors"
                  >
                    {/* Registration No. */}
                    <td className="px-4 py-3.5">
                      <span
                        className="font-mono text-xs font-semibold px-2 py-0.5 rounded"
                        style={{
                          background: "var(--hover-bg)",
                          color:      "var(--card-muted)",
                          border:     "1px solid var(--card-border)",
                        }}
                      >
                        {registrationNo(s.user_id)}
                      </span>
                    </td>

                    {/* Full name + initials avatar */}
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
                          style={{
                            background: s.gender === "female"
                              ? "rgba(236,72,153,0.15)"
                              : "rgba(56,189,248,0.15)",
                            color: s.gender === "female" ? "#f472b6" : "#38bdf8",
                          }}
                        >
                          {displayName(s).charAt(0).toUpperCase()}
                        </div>
                        <span
                          className="font-medium whitespace-nowrap"
                          style={{ color: "var(--card-text)" }}
                        >
                          {displayName(s)}
                        </span>
                      </div>
                    </td>

                    {/* Gender */}
                    <td className="px-4 py-3.5">
                      <GenderBadge gender={s.gender} />
                    </td>

                    {/* Class / Section */}
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className="text-xs font-semibold px-2 py-0.5 rounded"
                          style={{
                            background: "rgba(99,102,241,0.12)",
                            color:      "#a5b4fc",
                            border:     "1px solid rgba(99,102,241,0.25)",
                          }}
                        >
                          {s.class_name}
                        </span>
                        <span
                          className="text-xs font-semibold px-2 py-0.5 rounded"
                          style={{
                            background: "rgba(16,185,129,0.10)",
                            color:      "#34d399",
                            border:     "1px solid rgba(16,185,129,0.20)",
                          }}
                        >
                          Sec {s.section}
                        </span>
                      </div>
                    </td>

                    {/* Guardian */}
                    <td className="px-4 py-3.5">
                      <p
                        className="text-xs font-medium whitespace-nowrap"
                        style={{ color: "var(--card-text)" }}
                      >
                        {s.guardian_name}
                      </p>
                      <p
                        className="text-[11px] mt-0.5 capitalize"
                        style={{ color: "var(--card-muted)" }}
                      >
                        {s.guardian_relationship}
                      </p>
                    </td>

                    {/* Emergency contact */}
                    <td className="px-4 py-3.5">
                      <a
                        href={`tel:${s.guardian_phone_primary}`}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold transition-colors"
                        style={{ color: "#34d399" }}
                        onMouseEnter={e => ((e.currentTarget as HTMLAnchorElement).style.color = "#6ee7b7")}
                        onMouseLeave={e => ((e.currentTarget as HTMLAnchorElement).style.color = "#34d399")}
                      >
                        <Phone className="w-3 h-3" />
                        {s.guardian_phone_primary}
                      </a>
                      {s.emergency_contact_phone && (
                        <a
                          href={`tel:${s.emergency_contact_phone}`}
                          className="flex items-center gap-1.5 text-[11px] mt-0.5 transition-colors"
                          style={{ color: "var(--card-muted)" }}
                          onMouseEnter={e => ((e.currentTarget as HTMLAnchorElement).style.color = "#94a3b8")}
                          onMouseLeave={e => ((e.currentTarget as HTMLAnchorElement).style.color = "var(--card-muted)")}
                        >
                          <Phone className="w-2.5 h-2.5" />
                          {s.emergency_contact_phone}
                        </a>
                      )}
                    </td>

                    {/* Status */}
                    <td className="px-4 py-3.5">
                      <StatusBadge />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Footer row */}
            <div
              className="px-5 py-3 flex items-center justify-between text-xs"
              style={{
                borderTop: "1px solid var(--card-border)",
                color:     "var(--card-muted)",
              }}
            >
              <span>
                {filtered.length} student{filtered.length !== 1 ? "s" : ""}
                {search ? ` matching "${search}"` : ` in ${filterLabel}`}
              </span>
              <span className="flex items-center gap-3">
                <span>♂ {maleCount} male</span>
                <span>♀ {femaleCount} female</span>
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
