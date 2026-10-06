import { getAuthUser } from "@/lib/auth";
import { query }       from "@/lib/db";
import { CalendarDays } from "lucide-react";

export const dynamic = "force-dynamic";

interface AssignmentRow {
  class_name:    string;
  section:       string;
  subject_name:  string;
  student_count: number;
}

interface SessionRow {
  semester: string;
  year:     string;
}

export default async function SchedulePage() {
  const user = getAuthUser();
  if (!user) return null;

  let assignments: AssignmentRow[] = [];
  let sessionRows: SessionRow[]    = [];

  try {
    [assignments, sessionRows] = await Promise.all([
      query<AssignmentRow[]>(`
        SELECT
          c.name   AS class_name,
          c.section,
          s.subject_name,
          (SELECT COUNT(*) FROM student_profiles sp WHERE sp.class_id = c.id) AS student_count,
          CAST(REGEXP_REPLACE(c.name, '[^0-9]', '') AS UNSIGNED) AS grade_num
        FROM teacher_assignments ta
        JOIN classes  c ON ta.class_id   = c.id
        JOIN subjects s ON ta.subject_id = s.id
        WHERE ta.teacher_id = ?
        ORDER BY grade_num ASC, c.section ASC, s.subject_name ASC
      `, [user.id]),

      query<SessionRow[]>(
        "SELECT semester, year FROM academic_sessions WHERE is_active = 1 ORDER BY id DESC LIMIT 1"
      ).catch(() => [] as SessionRow[]),
    ]);
  } catch (err) {
    console.error("[teacher/schedule] DB error:", (err as Error).message);
    // assignments and sessionRows remain empty arrays — page renders safely
  }

  const session = sessionRows[0]
    ? `${sessionRows[0].semester} · ${sessionRows[0].year}`
    : "";

  // Group by class for a cleaner layout
  const grouped = assignments.reduce<Record<string, AssignmentRow[]>>((acc, row) => {
    const key = `${row.class_name} – Section ${row.section}`;
    (acc[key] ??= []).push(row);
    return acc;
  }, {});

  return (
    <div className="space-y-6 max-w-4xl">

      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold" style={{ color: "var(--card-text)" }}>
          Class Schedule
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--card-muted)" }}>
          Your assigned classes &amp; subjects{session ? ` · ${session}` : ""}
        </p>
      </div>

      {/* Stats strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        {[
          { label: "Total Assignments", value: assignments.length },
          { label: "Classes",           value: Object.keys(grouped).length },
          { label: "Students (total)",  value: assignments.reduce((s, a) => s + Number(a.student_count), 0) },
        ].map(({ label, value }) => (
          <div
            key={label}
            className="dk-card p-4 text-center"
          >
            <p className="text-2xl font-bold" style={{ color: "var(--card-text)" }}>{value}</p>
            <p className="text-xs mt-0.5" style={{ color: "var(--card-muted)" }}>{label}</p>
          </div>
        ))}
      </div>

      {/* Assignment table */}
      <div className="dk-card overflow-hidden p-0">
        {/* Card header */}
        <div
          className="px-6 py-4 flex items-center gap-2"
          style={{ borderBottom: "1px solid var(--card-border)" }}
        >
          <CalendarDays className="w-4 h-4 text-emerald-500" />
          <span className="font-semibold text-sm" style={{ color: "var(--card-text)" }}>
            All Assigned Subjects
          </span>
          <span
            className="ml-auto text-xs font-semibold px-2.5 py-1 rounded-full"
            style={{ background: "rgba(16,185,129,0.12)", color: "#34d399" }}
          >
            {assignments.length} subject{assignments.length !== 1 ? "s" : ""}
          </span>
        </div>

        {assignments.length === 0 ? (
          <div className="text-center py-16" style={{ color: "var(--card-muted)" }}>
            <CalendarDays className="w-10 h-10 mx-auto mb-3 opacity-40" />
            <p className="text-sm">No classes assigned yet</p>
            <p className="text-xs mt-1 opacity-70">Ask your admin to assign you to a class</p>
          </div>
        ) : (
          /* Group blocks */
          Object.entries(grouped).map(([classLabel, rows]) => (
            <div key={classLabel} style={{ borderBottom: "1px solid var(--card-border)" }}>
              {/* Class group header */}
              <div
                className="px-6 py-2.5 flex items-center gap-2"
                style={{ background: "var(--hover-bg)", borderBottom: "1px solid var(--card-border)" }}
              >
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 text-xs font-bold"
                  style={{ background: "rgba(16,185,129,0.15)", color: "#34d399" }}
                >
                  {rows[0].section}
                </div>
                <span className="text-sm font-semibold" style={{ color: "var(--card-text)" }}>
                  {classLabel}
                </span>
                <span className="text-xs ml-1" style={{ color: "var(--card-muted)" }}>
                  · {rows[0].student_count} student{rows[0].student_count !== 1 ? "s" : ""}
                </span>
              </div>

              {/* Subject rows */}
              {rows.map((a, i) => (
                <div
                  key={i}
                  className="dk-hover flex items-center gap-4 px-6 py-3.5"
                >
                  {/* Subject dot */}
                  <div
                    className="w-2 h-2 rounded-full flex-shrink-0"
                    style={{ background: "#34d399" }}
                  />

                  {/* Subject name */}
                  <p className="flex-1 text-sm font-medium" style={{ color: "var(--card-text)" }}>
                    {a.subject_name}
                  </p>

                  {/* Status badge */}
                  <span
                    className="text-xs font-semibold px-2.5 py-1 rounded-full"
                    style={{
                      background:  "rgba(16,185,129,0.12)",
                      color:       "#34d399",
                      border:      "1px solid rgba(16,185,129,0.25)",
                    }}
                  >
                    Active
                  </span>
                </div>
              ))}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
