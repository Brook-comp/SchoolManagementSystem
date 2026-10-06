"use client";

/**
 * TeacherFilterContext
 *
 * Single source of truth for the teacher portal's class/section filter.
 * The header dropdowns write here; the dashboard reads here to scope fetches.
 *
 * Initial state: "all" — the dashboard uses SSR data for the first paint.
 * After that every change triggers a DB re-fetch in the dashboard client.
 */

import {
  createContext,
  useContext,
  useState,
  useMemo,
  useCallback,
  type ReactNode,
} from "react";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Course {
  id:      number;
  name:    string;
  section: string;
}

interface TeacherFilterState {
  /** All courses assigned to this teacher. */
  courses: Course[];

  /**
   * Currently selected class ID as a string, or "all".
   * This is the single value that drives every downstream fetch.
   */
  selectedClassId: string;

  /** The Course object matching selectedClassId, or null when "all". */
  selectedCourse: Course | null;

  /**
   * Human-readable label used in the "Showing stats for:" badge.
   * e.g. "Grade 11 – Sec A" or "All Classes".
   */
  filterLabel: string;

  /** Update the active filter. Pass "all" to reset to aggregate view. */
  setSelectedClassId: (id: string) => void;
}

// ─── Context ──────────────────────────────────────────────────────────────────

const TeacherFilterContext = createContext<TeacherFilterState | null>(null);

// ─── Provider ─────────────────────────────────────────────────────────────────

export function TeacherFilterProvider({
  courses,
  children,
}: {
  courses: Course[];
  children: ReactNode;
}) {
  // Always start on "all" — the dashboard's SSR initialStats already covers
  // this state so no extra fetch is needed on first paint.
  const [selectedClassId, setSelectedClassIdRaw] = useState<string>("all");

  const setSelectedClassId = useCallback((id: string) => {
    setSelectedClassIdRaw(id);
  }, []);

  const selectedCourse = useMemo(
    () => courses.find(c => String(c.id) === selectedClassId) ?? null,
    [courses, selectedClassId]
  );

  const filterLabel = useMemo(() => {
    if (selectedClassId === "all" || !selectedCourse) return "All Classes";
    return `${selectedCourse.name} – Sec ${selectedCourse.section}`;
  }, [selectedClassId, selectedCourse]);

  const value = useMemo<TeacherFilterState>(
    () => ({
      courses,
      selectedClassId,
      selectedCourse,
      filterLabel,
      setSelectedClassId,
    }),
    [courses, selectedClassId, selectedCourse, filterLabel, setSelectedClassId]
  );

  return (
    <TeacherFilterContext.Provider value={value}>
      {children}
    </TeacherFilterContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useTeacherFilter(): TeacherFilterState {
  const ctx = useContext(TeacherFilterContext);
  if (!ctx) {
    throw new Error(
      "useTeacherFilter must be used inside <TeacherFilterProvider>. " +
      "Wrap your teacher layout with <TeacherFilterProvider courses={courses}>."
    );
  }
  return ctx;
}
