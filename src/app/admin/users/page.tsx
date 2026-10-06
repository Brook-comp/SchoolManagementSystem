"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Class, StudentProfile, TeacherProfile as TeacherProfileType } from "@/lib/types";
import { sortGradeNames } from "@/lib/sort";

/**
 * Client-side username preview generator (no database checks)
 * Clean a string to be username-compatible and generate preview
 */
function generateUsernamePreview(firstName: string, middleName?: string): string {
  const cleanFirst = firstName
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]/g, '')
    .replace(/\s+/g, '');
  
  const cleanMiddle = middleName 
    ? middleName.toLowerCase().trim().replace(/[^a-z0-9]/g, '').replace(/\s+/g, '') 
    : '';
  
  if (!cleanFirst) return '';
  
  return cleanFirst + cleanMiddle;
}

// ─── Types ───────────────────────────────────────────────────────────────────
type Role = "admin" | "teacher" | "student";
type Tab  = "all" | Role;

interface TeacherProfile {
  user_id: number;
  first_name: string;
  middle_name: string | null;
  gender: string;
  phone: string | null;
  qualification: string | null;
  teacher_type: string | null;
  homeroom_class_id: number | null;
  homeroom_class_name?: string | null;
  homeroom_class_section?: string | null;
}

interface EnrichedUser {
  id: number;
  name: string;
  username: string;
  role: Role;
  created_at: string;
  assignments: string | null;
  class_info: string | null;
  class_id: number | null;
  class_name: string | null;
  class_section: string | null;
  profile: StudentProfile | null;
  teacher_profile: TeacherProfileType | null;
}

// ─── Constants ───────────────────────────────────────────────────────────────
const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: "all",     label: "All Users", icon: "👥" },
  { key: "student", label: "Students",  icon: "🎓" },
  { key: "teacher", label: "Teachers",  icon: "👨‍🏫" },
  { key: "admin",   label: "Admins",    icon: "🛡️" },
];

const ROLE_COLORS: Record<Role, string> = {
  admin:   "bg-purple-100 text-purple-800",
  teacher: "bg-green-100 text-green-800",
  student: "bg-blue-100 text-blue-800",
};
const ROLE_BADGE: Record<Role, string> = {
  admin:   "border-purple-300 text-purple-700",
  teacher: "border-green-300 text-green-700",
  student: "border-blue-300 text-blue-700",
};

// ─── Username check hook ──────────────────────────────────────────────────────
type CheckState = "idle" | "checking" | "available" | "taken" | "invalid";

function useUsernameCheck(username: string, excludeId?: number | null) {
  const [state,   setState]   = useState<CheckState>("idle");
  const [message, setMessage] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const check = useCallback((val: string) => {
    if (!val || val.length < 3) { setState("idle"); setMessage(""); return; }
    setState("checking");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        const p = new URLSearchParams({ username: val });
        if (excludeId) p.set("exclude_id", String(excludeId));
        const res  = await fetch(`/api/admin/check-username?${p}`);
        const data = (await res.json()) as { available: boolean; error?: string };
        if (data.available) {
          setState("available");
          setMessage("✓ Username is available");
        } else {
          setState(data.error?.includes("taken") ? "taken" : "invalid");
          setMessage(data.error ?? "Username not available");
        }
      } catch { setState("idle"); setMessage(""); }
    }, 450);
  }, [excludeId]);

  useEffect(() => { check(username); }, [username, check]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  return { state, message };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
function EyeOpen() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none"
      viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.477 0 8.268 2.943 9.542 7-1.274 4.057-5.065 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
    </svg>
  );
}
function EyeOff() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none"
      viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.477 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
    </svg>
  );
}

function Field({ label, required, hint, error, children }: {
  label: string; required?: boolean; hint?: string;
  error?: string; children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">
        {label}
        {required && <span className="text-red-500 ml-0.5">*</span>}
        {hint && <span className="text-gray-400 font-normal text-xs ml-1">({hint})</span>}
      </label>
      {children}
      {error && <p className="text-red-600 text-xs mt-1 flex items-center gap-1"><span>⚠</span>{error}</p>}
    </div>
  );
}

// ─── UsernameField component ──────────────────────────────────────────────────
function UsernameField({
  value, onChange, excludeId, onValidityChange,
}: {
  value: string;
  onChange: (v: string) => void;
  excludeId?: number | null;
  onValidityChange?: (valid: boolean) => void;
}) {
  const { state, message } = useUsernameCheck(value, excludeId);

  useEffect(() => {
    if (onValidityChange) {
      onValidityChange(state === "available" || state === "idle");
    }
  }, [state, onValidityChange]);

  const statusColor =
    state === "available" ? "text-green-600" :
    state === "taken"     ? "text-red-600" :
    state === "invalid"  ? "text-orange-600" :
    state === "checking" ? "text-blue-500" :
    "text-gray-400";

  const borderClass =
    state === "available" ? "border-green-400 ring-1 ring-green-300" :
    state === "taken"     ? "border-red-400   ring-1 ring-red-300"   :
    state === "invalid"   ? "border-orange-400 ring-1 ring-orange-300" :
    "";

  return (
    <div>
      <div className="relative">
        <input
          className={`input-field font-mono pr-24 ${borderClass}`}
          placeholder="Enter username"
          value={value}
          onChange={e => onChange(e.target.value.trim().toLowerCase())}
          autoComplete="off"
          spellCheck={false}
          minLength={3}
          maxLength={30}
          required
        />
        <span className={`absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium ${statusColor}`}>
          {state === "checking" ? "checking…" :
           state === "available" ? "available ✓" :
           state === "taken"    ? "taken ✗" :
           state === "invalid"  ? "invalid" : ""}
        </span>
      </div>
      {message && state !== "idle" && state !== "checking" && (
        <p className={`text-xs mt-1 ${statusColor}`}>{message}</p>
      )}
    </div>
  );
}

// ─── Step bar ─────────────────────────────────────────────────────────────────
const STEPS = ["Academic & Account", "Parent / Guardian", "Address & Emergency"];

function StepBar({ step }: { step: number }) {
  return (
    <div className="flex items-center mb-6">
      {STEPS.map((label, i) => (
        <div key={i} className="flex items-center flex-1 last:flex-none">
          <div className="flex flex-col items-center">
            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold border-2 transition-colors ${
              i < step   ? "bg-emerald-600 border-emerald-600 text-white" :
              i === step ? "border-emerald-500 text-emerald-500" :
                           "border-white/20 text-white/30"
            }`} style={i < step || i === step ? undefined : { backgroundColor: "var(--card-bg)" }}>
              {i < step ? "✓" : i + 1}
            </div>
            <span className={`text-xs mt-1 text-center leading-tight ${
              i === step ? "text-emerald-400 font-semibold" : "font-normal"
            }`} style={{ maxWidth: 80, color: i === step ? undefined : "var(--card-muted)" }}>{label}</span>
          </div>
          {i < STEPS.length - 1 && (
            <div className={`flex-1 h-0.5 mb-5 mx-1 ${i < step ? "bg-emerald-500" : "bg-white/10"}`} />
          )}
        </div>
      ))}
    </div>
  );
}

// ─── Multi-step Student Modal ─────────────────────────────────────────────────
type StudentForm = {
  first_name: string; middle_name: string; last_name: string;
  username: string; password: string;
  gender: "male" | "female" | "";
  grade: string;
  guardian_name: string;
  guardian_relationship: "father" | "mother" | "guardian";
  guardian_phone_primary: string; guardian_phone_secondary: string;
  subcity_address: string; emergency_contact_phone: string;
};

function StudentModal({ editUser, onClose, onSaved }: {
  editUser?: EnrichedUser | null; onClose: () => void; onSaved: () => void;
}) {
  const isEdit = !!editUser;
  const p = editUser?.profile;

  const [step,    setStep]    = useState(0);
  const [classes, setClasses] = useState<Class[]>([]);
  const [showPw,  setShowPw]  = useState(false);
  const [error,   setError]   = useState("");
  const [saving,  setSaving]  = useState(false);
  const [usernameValid, setUsernameValid] = useState(true);
  const firstRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<StudentForm>({
    first_name:               p?.first_name               ?? "",
    middle_name:              p?.middle_name              ?? "",
    last_name:                p?.last_name                ?? "",
    username:                 editUser?.username          ?? "",
    password:                 "",
    gender:                   (p?.gender as "male"|"female"|"") ?? "",
    // For edits keep the existing grade name; for new students start empty
    grade:                    editUser?.class_name        ?? "",
    guardian_name:            p?.guardian_name            ?? "",
    guardian_relationship:    p?.guardian_relationship    ?? "guardian",
    guardian_phone_primary:   p?.guardian_phone_primary   ?? "",
    guardian_phone_secondary: p?.guardian_phone_secondary ?? "",
    subcity_address:          p?.subcity_address          ?? "",
    emergency_contact_phone:  p?.emergency_contact_phone  ?? "",
  });

  useEffect(() => {
    // Use /api/classes which returns enrollment + capacity data
    fetch("/api/classes")
      .then(r => r.json())
      .then(data => setClasses(Array.isArray(data) ? data : []))
      .catch(() => setClasses([]));
    setTimeout(() => firstRef.current?.focus(), 60);
  }, []);

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  function set(key: keyof StudentForm, val: string) {
    setForm(f => ({ ...f, [key]: val }));
  }

  function suggestUsername(first: string, last: string) {
    // Auto-generate username using the new algorithm
    // For students, we use first_name as firstName and last_name as middleName (father's name)
    const preview = generateUsernamePreview(first, last);
    setForm(f => ({ ...f, username: preview }));
  }

  function validateStep(s: number): string {
    if (s === 0) {
      if (!form.first_name.trim()) return "First name is required.";
      if (!form.last_name.trim())  return "Last name is required.";
      // Username is auto-generated, so no validation needed
      if (!isEdit && form.password.length < 6) return "Password must be at least 6 characters.";
      if (!form.gender)            return "Please select a gender.";
      if (!form.grade)             return "Please select a grade.";
      // For new students warn if ALL sections of the selected grade are full
      if (!isEdit && form.grade) {
        const gradeSections = classes.filter(c => c.name === form.grade);
        const allFull = gradeSections.length > 0 && gradeSections.every(c => c.is_full);
        if (allFull) return `All sections for ${form.grade} are full. Please increase capacity or add a new section.`;
      }
    }
    if (s === 1) {
      if (!form.guardian_name.trim())          return "Guardian name is required.";
      if (!form.guardian_phone_primary.trim()) return "Primary phone number is required.";
    }
    return "";
  }

  function handleNext() {
    const err = validateStep(step);
    if (err) { setError(err); return; }
    setError("");
    setStep(s => s + 1);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const err = validateStep(step);
    if (err) { setError(err); return; }
    setError("");
    setSaving(true);

    const fullName = [form.first_name, form.middle_name, form.last_name]
      .filter(Boolean).join(" ");

    const payload = {
      name:     fullName,
      username: form.username,
      password: form.password,
      role:     "student",
      first_name:               form.first_name,
      middle_name:              form.middle_name,
      last_name:                form.last_name,
      gender:                   form.gender,
      grade:                    form.grade || null,
      guardian_name:            form.guardian_name,
      guardian_relationship:    form.guardian_relationship,
      guardian_phone_primary:   form.guardian_phone_primary,
      guardian_phone_secondary: form.guardian_phone_secondary,
      subcity_address:          form.subcity_address,
      emergency_contact_phone:  form.emergency_contact_phone,
    };

    try {
      const res = await fetch(
        isEdit ? `/api/admin/users/${editUser!.id}` : "/api/admin/users",
        { method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload) }
      );
      if (!res.ok) { setError((await res.json()).error || "Something went wrong"); return; }
      onSaved();
      onClose();
    } finally { setSaving(false); }
  }

  const autoAssignedSection = (() => {
    if (!form.grade) return null;
    return classes
      .filter(c => c.name === form.grade)
      .sort((a, b) => a.section.localeCompare(b.section))
      .find(c => !c.is_full) ?? null;
  })();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dk-card rounded-2xl shadow-2xl w-full max-w-xl flex flex-col max-h-[90vh] p-0 overflow-hidden">

        {/* Header */}
        <div className="flex justify-between items-center px-6 pt-5 pb-3 shrink-0" style={{ borderBottom: "1px solid var(--card-border)" }}>
          <div>
            <h2 className="text-lg font-bold" style={{ color: "var(--card-text)" }}>
              {isEdit ? "Edit Student Profile" : "Register New Student"}
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--card-muted)" }}>Step {step + 1} of {STEPS.length}</p>
          </div>
          <button onClick={onClose} className="text-2xl transition-colors" style={{ color: "var(--card-muted)" }} aria-label="Close">
            &times;
          </button>
        </div>

        {/* Scrollable body */}
        <div className="px-6 pt-5 pb-2 overflow-y-auto flex-1">
          <StepBar step={step} />

          {error && (
            <div className="mb-4 bg-red-500/10 border border-red-500/20 text-red-400 text-sm px-4 py-2.5 rounded-lg flex gap-2 items-start">
              <span className="mt-0.5 shrink-0">⚠️</span>{error}
            </div>
          )}

          {/* ── Step 0: Academic & Account ── */}
          {step === 0 && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <Field label="First Name" required>
                  <input ref={firstRef} className="input-field" placeholder="Enter first name"
                    value={form.first_name} autoComplete="off" required
                    onChange={e => {
                      set("first_name", e.target.value);
                      suggestUsername(e.target.value, form.last_name);
                    }} />
                </Field>
                <Field label="Middle Name">
                  <input className="input-field" placeholder="Enter middle name"
                    value={form.middle_name} autoComplete="off"
                    onChange={e => set("middle_name", e.target.value)} />
                </Field>
                <Field label="Last Name" required>
                  <input className="input-field" placeholder="Enter last name"
                    value={form.last_name} autoComplete="off" required
                    onChange={e => {
                      set("last_name", e.target.value);
                      suggestUsername(form.first_name, e.target.value);
                    }} />
                </Field>
              </div>

              {/* Username - Auto-generated Preview */}
              <Field label="Username (Auto-generated)" hint="Generated from first name + father's name">
                <div className="relative">
                  <input 
                    className="input-field bg-gray-50 text-gray-700 font-mono" 
                    value={form.username}
                    readOnly
                    placeholder="Will be generated automatically..."
                  />
                  <div className="absolute right-3 top-1/2 -translate-y-1/2 text-green-600">
                    <span className="text-xs">✓ Auto</span>
                  </div>
                </div>
              </Field>

              {/* Password */}
              {!isEdit && (
                <Field label="Password" required>
                  <div className="relative">
                    <input
                      type={showPw ? "text" : "password"}
                      className="input-field pr-11"
                      placeholder="Enter password"
                      value={form.password}
                      onChange={e => set("password", e.target.value)}
                      autoComplete="new-password"
                      minLength={6}
                    />
                    <button type="button" tabIndex={-1}
                      onClick={() => setShowPw(v => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                      aria-label={showPw ? "Hide password" : "Show password"}>
                      {showPw ? <EyeOff /> : <EyeOpen />}
                    </button>
                  </div>
                </Field>
              )}

              {/* Gender + Class */}
              <div className="grid grid-cols-2 gap-4">
                <Field label="Gender" required>
                  <div className="flex gap-2">
                    {(["male", "female"] as const).map(g => (
                      <button key={g} type="button" onClick={() => set("gender", g)}
                        className={`flex-1 py-2 rounded-lg border text-sm font-medium transition-colors ${
                          form.gender === g
                            ? g === "male"
                              ? "bg-blue-100 border-blue-400 text-blue-800"
                              : "bg-pink-100 border-pink-400 text-pink-800"
                            : "border-gray-300 text-gray-500 hover:bg-gray-50"
                        }`}>
                        {g === "male" ? "♂ Male" : "♀ Female"}
                      </button>
                    ))}
                  </div>
                </Field>

                <Field label="Grade" required>
                  {/* Grade-only picker — section is auto-assigned by capacity */}
                  <select
                    className={`input-field ${form.grade ? "border-green-400" : ""}`}
                    value={form.grade}
                    onChange={e => set("grade", e.target.value)}
                    required
                  >
                    <option value="">— Select Grade —</option>
                    {sortGradeNames(Array.from(new Set(classes.map(c => c.name)))).map(grade => {
                      const gradeSections = classes.filter(c => c.name === grade);
                      const allFull = gradeSections.length > 0 && gradeSections.every(c => c.is_full);
                      return (
                        <option key={grade} value={grade} disabled={allFull && !isEdit}>
                          {grade}{allFull ? " — FULL" : ""}
                        </option>
                      );
                    })}
                  </select>

                  {/* Auto-assign section preview */}
                  {form.grade && (() => {
                    const gradeSections = classes
                      .filter(c => c.name === form.grade)
                      .sort((a, b) => a.section.localeCompare(b.section));

                    if (isEdit) {
                      // Edit mode: just show current class info
                      const current = gradeSections.find(c => String(c.id) === String(p?.class_id));
                      if (current) return (
                        <p className="text-xs text-blue-600 mt-1 flex items-center gap-1">
                          🔵 Currently in Section {current.section} ({current.enrolled}/{current.max_capacity})
                        </p>
                      );
                      return null;
                    }

                    const nextAvailable = gradeSections.find(c => !c.is_full);
                    if (!nextAvailable) return (
                      <p className="text-xs text-red-600 mt-1 flex items-center gap-1 font-medium">
                        🔴 All sections for {form.grade} are full. Please add capacity or a new section.
                      </p>
                    );

                    const enrolled = nextAvailable.enrolled ?? 0;
                    const pct = Math.round((enrolled / nextAvailable.max_capacity) * 100);
                    const color = pct >= 85 ? "text-orange-600" : "text-green-600";
                    const icon  = pct >= 85 ? "🟠" : "🟢";

                    return (
                      <p className={`text-xs mt-1 flex items-center gap-1 ${color}`}>
                        {icon} Will be assigned to <strong>Section {nextAvailable.section}</strong>
                        &nbsp;({enrolled}/{nextAvailable.max_capacity}
                        {pct >= 85 ? " — nearly full" : ` — ${nextAvailable.max_capacity - enrolled} spots left`})
                      </p>
                    );
                  })()}
                </Field>
              </div>
            </div>
          )}

          {/* ── Step 1: Parent / Guardian ── */}
          {step === 1 && (
            <div className="space-y-4">
              <Field label="Guardian Full Name" required>
                <input className="input-field" placeholder="Enter guardian full name"
                  value={form.guardian_name} autoComplete="off" required
                  onChange={e => set("guardian_name", e.target.value)} />
              </Field>

              <Field label="Relationship to Student" required>
                <div className="flex gap-2">
                  {(["father", "mother", "guardian"] as const).map(r => (
                    <button key={r} type="button" onClick={() => set("guardian_relationship", r)}
                      className={`flex-1 py-2 rounded-lg border text-sm font-medium capitalize transition-colors ${
                        form.guardian_relationship === r
                          ? "bg-indigo-100 border-indigo-400 text-indigo-800"
                          : "border-gray-300 text-gray-500 hover:bg-gray-50"
                      }`}>
                      {r === "father" ? "👨 Father" : r === "mother" ? "👩 Mother" : "🧑 Guardian"}
                    </button>
                  ))}
                </div>
              </Field>

              <Field label="Primary Phone Number" required>
                <input className="input-field" type="tel" placeholder="Enter primary phone number"
                  value={form.guardian_phone_primary} autoComplete="off" required
                  onChange={e => set("guardian_phone_primary", e.target.value)} />
              </Field>

              <Field label="Secondary Phone Number" hint="optional">
                <input className="input-field" type="tel" placeholder="Enter secondary phone number"
                  value={form.guardian_phone_secondary} autoComplete="off"
                  onChange={e => set("guardian_phone_secondary", e.target.value)} />
              </Field>
            </div>
          )}

          {/* ── Step 2: Address & Emergency ── */}
          {step === 2 && (
            <form id="step3-form" onSubmit={handleSubmit} className="space-y-4">
              <Field label="Sub-city / Address" hint="optional">
                <input className="input-field" placeholder="Enter sub-city or address"
                  value={form.subcity_address} autoComplete="off"
                  onChange={e => set("subcity_address", e.target.value)} />
              </Field>

              <Field label="Emergency Contact Phone" hint="optional">
                <input className="input-field" type="tel" placeholder="Enter emergency phone number"
                  value={form.emergency_contact_phone} autoComplete="off"
                  onChange={e => set("emergency_contact_phone", e.target.value)} />
              </Field>

              {/* Review summary */}
              <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 space-y-1.5 text-sm" style={{ color: "var(--card-text)" }}>
                <p className="font-semibold text-emerald-400 mb-2">📋 Review Summary</p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                  <p><span style={{ color: "var(--card-muted)" }}>Full Name:</span> {[form.first_name, form.middle_name, form.last_name].filter(Boolean).join(" ")}</p>
                  <p><span style={{ color: "var(--card-muted)" }}>Username:</span> @{form.username}</p>
                  <p><span style={{ color: "var(--card-muted)" }}>Gender:</span> <span className="capitalize">{form.gender}</span></p>
                  <p><span style={{ color: "var(--card-muted)" }}>Grade:</span> {form.grade || "—"}</p>
                  <p><span style={{ color: "var(--card-muted)" }}>Auto-assigned Section:</span>{" "}
                    {isEdit
                      ? (editUser?.class_info ?? "—")
                      : autoAssignedSection
                        ? `${autoAssignedSection.name} — Section ${autoAssignedSection.section}`
                        : form.grade ? "⚠ All sections full" : "—"
                    }
                  </p>
                  <p><span style={{ color: "var(--card-muted)" }}>Guardian:</span> {form.guardian_name}</p>
                  <p><span style={{ color: "var(--card-muted)" }}>Relationship:</span> <span className="capitalize">{form.guardian_relationship}</span></p>
                  <p><span style={{ color: "var(--card-muted)" }}>Primary Phone:</span> {form.guardian_phone_primary}</p>
                  {form.guardian_phone_secondary && (
                    <p><span style={{ color: "var(--card-muted)" }}>Secondary Phone:</span> {form.guardian_phone_secondary}</p>
                  )}
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 flex justify-between gap-3 shrink-0" style={{ borderTop: "1px solid var(--card-border)", backgroundColor: "var(--hover-bg)" }}>
          <button type="button" className="btn-secondary"
            onClick={() => { if (step === 0) onClose(); else { setError(""); setStep(s => s - 1); } }}>
            {step === 0 ? "Cancel" : "← Back"}
          </button>
          {step < STEPS.length - 1 ? (
            <button type="button" className="btn-primary" onClick={handleNext}>
              Continue →
            </button>
          ) : (
            <button className="btn-primary" disabled={saving} onClick={handleSubmit}>
              {saving ? "Saving…" : isEdit ? "Save Changes" : "✓ Register Student"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Add Teacher Modal (full form) ───────────────────────────────────────────
// ─── Add Teacher Modal (comprehensive) ───────────────────────────────────────
const QUALIFICATIONS = ["Diploma", "Bachelor's Degree", "Master's Degree", "PhD"] as const;
const TEACHER_TYPES  = [
  { value: "homeroom",   label: "Homeroom Teacher",  amharic: "የክፍል ኃላፊ መምህር" },
  { value: "subject",    label: "Subject Teacher",   amharic: "መደበኛ የትምህርት መምህር" },
  { value: "department", label: "Department Head",   amharic: "የትምህርት ክፍል ኃላፊ" },
] as const;

function TeacherModal({ editUser, onClose, onSaved }: {
  editUser?: EnrichedUser | null; onClose: () => void; onSaved: () => void;
}) {
  const isEdit = !!editUser;
  const tp = editUser?.teacher_profile;
  const firstRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    first_name:        tp?.first_name  ?? "",
    middle_name:       tp?.middle_name ?? "",
    gender:            (tp?.gender as "male"|"female"|"") ?? "" as "male"|"female"|"",
    phone:             tp?.phone       ?? "",
    qualification:     tp?.qualification ?? "",
    teacher_type:      tp?.teacher_type  ?? "subject",
    homeroom_class_id: tp?.homeroom_class_id != null ? String(tp.homeroom_class_id) : "",
    username:          editUser?.username ?? "",
    password:          "",
  });
  const [showPw,         setShowPw]         = useState(false);
  const [error,          setError]          = useState("");
  const [saving,         setSaving]         = useState(false);
  const [usernameValid,  setUsernameValid]  = useState(isEdit);
  const [diplomaWarning, setDiplomaWarning] = useState(false);
  const [pendingQual,    setPendingQual]    = useState("");
  const [subjects,    setSubjects]    = useState<{ id: number; subject_name: string; subject_code: string; grade_level: string | null }[]>([]);
  const [classes,     setClasses]     = useState<{ id: number; name: string; section: string; enrolled?: number; max_capacity: number; is_full?: boolean }[]>([]);
  const [assignments, setAssignments] = useState<{ class_id: string; subject_id: string }[]>([{ class_id: "", subject_id: "" }]);

  useEffect(() => {
    Promise.all([fetch("/api/admin/subjects").then(r => r.json()).catch(() => []), fetch("/api/classes").then(r => r.json()).catch(() => [])])
      .then(([s, c]) => {
        const safeS = Array.isArray(s) ? s : [];
        const safeC = Array.isArray(c) ? c : [];
        setSubjects([...safeS].sort((a: { subject_name: string }, b: { subject_name: string }) =>
          a.subject_name.localeCompare(b.subject_name)
        ));
        setClasses(safeC);
      });
    setTimeout(() => firstRef.current?.focus(), 60);
  }, []);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  function suggestUsername(first: string, middle: string) {
    // Auto-generate username using the new algorithm
    // For teachers, we use first_name and middle_name (father's name)
    const preview = generateUsernamePreview(first, middle);
    setForm(f => ({ ...f, username: preview }));
  }
  function handleQualChange(val: string) {
    if (val === "Diploma") { setPendingQual(val); setDiplomaWarning(true); }
    else setForm(f => ({ ...f, qualification: val }));
  }
  function confirmDiploma() { setForm(f => ({ ...f, qualification: pendingQual })); setDiplomaWarning(false); }
  function addRow() { setAssignments(a => [...a, { class_id: "", subject_id: "" }]); }
  function removeRow(i: number) { setAssignments(a => a.filter((_, idx) => idx !== i)); }
  function updateRow(i: number, field: "class_id"|"subject_id", val: string) {
    setAssignments(a => a.map((row, idx) => idx === i ? { ...row, [field]: val } : row));
  }
  const classGrades = sortGradeNames(Array.from(new Set(classes.map(c => c.name))));
  const validAssignments = assignments.filter(a => a.class_id && a.subject_id);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.first_name.trim())  { setError("First name is required."); return; }
    if (!form.gender)             { setError("Please select a gender."); return; }
    if (!form.qualification)      { setError("Please select a qualification level."); return; }
    if (!form.teacher_type)       { setError("Please select a teacher type."); return; }
    // Username is auto-generated, so no validation needed
    if (!isEdit && form.password.length < 6) { setError("Password must be at least 6 characters."); return; }
    if (form.teacher_type === "homeroom" && !form.homeroom_class_id) { setError("Homeroom teachers must be assigned to a class."); return; }
    setError(""); setSaving(true);
    const fullName = [form.first_name, form.middle_name].filter(Boolean).join(" ");
    const payload = {
      name: fullName, username: form.username, password: form.password, role: "teacher",
      first_name: form.first_name, middle_name: form.middle_name, gender: form.gender, phone: form.phone,
      qualification: form.qualification, teacher_type: form.teacher_type,
      homeroom_class_id: form.homeroom_class_id ? parseInt(form.homeroom_class_id) : null,
      assignments: validAssignments.map(a => ({ class_id: parseInt(a.class_id), subject_id: parseInt(a.subject_id) })),
    };
    try {
      const res = await fetch(isEdit ? `/api/admin/users/${editUser!.id}` : "/api/admin/users",
        { method: isEdit ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (!res.ok) { setError((await res.json()).error || "Failed"); return; }
      onSaved(); onClose();
    } finally { setSaving(false); }
  }

  return (
    <>
      {diplomaWarning && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="dk-card rounded-xl shadow-2xl w-full max-w-sm p-6">
            <div className="text-center mb-4"><div className="text-4xl mb-2">⚠️</div><h3 className="font-bold text-lg" style={{ color: "var(--card-text)" }}>Qualification Warning</h3></div>
            <p className="text-sm text-center mb-6" style={{ color: "var(--card-muted)" }}>
              High school teachers typically require a <strong style={{ color: "var(--card-text)" }}>Bachelor&apos;s Degree or higher</strong>.
              Selecting Diploma may not meet school standards. Do you still want to proceed?
            </p>
            <div className="flex gap-3">
              <button className="btn-secondary flex-1" onClick={() => { setDiplomaWarning(false); setPendingQual(""); }}>Cancel</button>
              <button className="btn-primary flex-1 bg-orange-600 hover:bg-orange-700" onClick={confirmDiploma}>Confirm</button>
            </div>
          </div>
        </div>
      )}
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
        onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
        <div className="dk-card rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col max-h-[92vh] p-0 overflow-hidden">
          <div className="flex justify-between items-center px-6 pt-5 pb-3 shrink-0" style={{ borderBottom: "1px solid var(--card-border)" }}>
            <div>
              <h2 className="text-lg font-bold" style={{ color: "var(--card-text)" }}>{isEdit ? "Edit Teacher Profile" : "Register New Teacher"}</h2>
              <p className="text-xs text-emerald-400 font-medium mt-0.5">👨‍🏫 Role: Teacher</p>
            </div>
            <button onClick={onClose} className="text-2xl transition-colors" style={{ color: "var(--card-muted)" }}>&times;</button>
          </div>
          <div className="px-6 pt-5 pb-2 overflow-y-auto flex-1 space-y-5">
            {error && <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm px-4 py-2.5 rounded-lg flex gap-2"><span>⚠️</span>{error}</div>}
            {/* Section 1: Personal */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-widest mb-3 flex items-center gap-2" style={{ color: "var(--card-muted)" }}>
                <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs font-bold">1</span>
                Personal Information
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <Field label="First Name" required>
                  <input ref={firstRef} className="input-field" placeholder="Enter first name"
                    value={form.first_name} autoComplete="off" required
                    onChange={e => { setForm(f => ({ ...f, first_name: e.target.value })); suggestUsername(e.target.value, form.middle_name); }} />
                </Field>
                <Field label="Middle / Father Name">
                  <input className="input-field" placeholder="Enter middle name" value={form.middle_name} autoComplete="off"
                    onChange={e => { setForm(f => ({ ...f, middle_name: e.target.value })); suggestUsername(form.first_name, e.target.value); }} />
                </Field>
                <Field label="Gender" required>
                  <div className="flex gap-2">
                    {(["male","female"] as const).map(g => (
                      <button key={g} type="button" onClick={() => setForm(f => ({ ...f, gender: g }))}
                        className={`flex-1 py-2 rounded-lg border text-sm font-medium transition-colors ${form.gender===g ? (g==="male"?"bg-blue-100 border-blue-400 text-blue-800":"bg-pink-100 border-pink-400 text-pink-800") : "border-gray-300 text-gray-500 hover:bg-gray-50"}`}>
                        {g === "male" ? "♂ Male" : "♀ Female"}
                      </button>
                    ))}
                  </div>
                </Field>
                <Field label="Phone Number">
                  <input className="input-field" type="tel" placeholder="Enter phone number"
                    value={form.phone} autoComplete="off" onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
                </Field>
              </div>
            </div>
            {/* Section 2: Qualification & Role */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-widest mb-3 flex items-center gap-2" style={{ color: "var(--card-muted)" }}>
                <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs font-bold">2</span>
                Qualification &amp; Role
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Qualification Level" required>
                  <select className={`input-field ${form.qualification==="Diploma"?"border-orange-400 bg-orange-50":""}`}
                    value={form.qualification} onChange={e => handleQualChange(e.target.value)}>
                    <option value="">— Select Qualification —</option>
                    {QUALIFICATIONS.map(q => <option key={q} value={q}>{q}</option>)}
                  </select>
                  {form.qualification==="Diploma" && <p className="text-xs text-orange-600 mt-1">⚠️ Diploma selected — may not meet requirements</p>}
                </Field>
                <Field label="Teacher Type / Role" required>
                  <select className="input-field" value={form.teacher_type}
                    onChange={e => setForm(f => ({ ...f, teacher_type: e.target.value, homeroom_class_id: "" }))}>
                    <option value="">— Select Type —</option>
                    {TEACHER_TYPES.map(t => <option key={t.value} value={t.value}>{t.label} — {t.amharic}</option>)}
                  </select>
                </Field>
              </div>
              {form.teacher_type === "homeroom" && (
                <div className="mt-3 p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-lg">
                  <Field label="Homeroom Class Assignment" required>
                    <select className="input-field" value={form.homeroom_class_id}
                      onChange={e => setForm(f => ({ ...f, homeroom_class_id: e.target.value }))}>
                      <option value="">— Assign to Class —</option>
                      {classGrades.map(grade => (
                        <optgroup key={grade} label={grade}>
                          {classes.filter(c => c.name === grade).sort((a,b) => a.section.localeCompare(b.section)).map(c => (
                            <option key={c.id} value={c.id}>{c.name} — Section {c.section}</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    <p className="text-xs text-emerald-400 mt-1">This teacher will be the homeroom teacher responsible for this section.</p>
                  </Field>
                </div>
              )}
            </div>
            {/* Section 3: Account */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-widest mb-3 flex items-center gap-2" style={{ color: "var(--card-muted)" }}>
                <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs font-bold">3</span>
                Account Credentials
              </h3>
              <div className="grid grid-cols-2 gap-3">
                {/* Username - Auto-generated Preview */}
                <Field label="Username (Auto-generated)" hint="Generated from first name + father's name">
                  <div className="relative">
                    <input 
                      className="input-field bg-gray-50 text-gray-700 font-mono" 
                      value={form.username}
                      readOnly
                      placeholder="Will be generated automatically..."
                    />
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 text-green-600">
                      <span className="text-xs">✓ Auto</span>
                    </div>
                  </div>
                </Field>
                {!isEdit && (
                  <Field label="Password" required>
                    <div className="relative">
                      <input type={showPw?"text":"password"} className="input-field pr-11" placeholder="Enter password"
                        value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} autoComplete="new-password" minLength={6} />
                      <button type="button" tabIndex={-1} onClick={() => setShowPw(v => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700">
                        {showPw ? <EyeOff /> : <EyeOpen />}
                      </button>
                    </div>
                  </Field>
                )}
              </div>
            </div>
            {/* Section 4: Assignments */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-widest mb-3 flex items-center gap-2" style={{ color: "var(--card-muted)" }}>
                <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs font-bold">4</span>
                Subject &amp; Class Assignments
                <span className="text-gray-400 font-normal normal-case text-xs">(optional)</span>
              </h3>
              <div className="space-y-2">
                {assignments.map((row, i) => (
                  <div key={i} className="flex gap-2 items-center">
                    <span className="text-xs text-secondary w-4 shrink-0">{i+1}.</span>
                    <select className="input-field flex-1 text-sm" value={row.subject_id}
                      onChange={e => updateRow(i, "subject_id", e.target.value)}>
                      <option value="">— Subject —</option>
                      {subjects.map(s => <option key={s.id} value={s.id}>{s.subject_name}{s.grade_level ? ` (${s.grade_level.replace(/,/g, " & ")})` : ""}</option>)}
                    </select>
                    <select className="input-field flex-1 text-sm" value={row.class_id}
                      onChange={e => updateRow(i, "class_id", e.target.value)}>
                      <option value="">— Grade &amp; Section —</option>
                      {classGrades.map(grade => (
                        <optgroup key={grade} label={grade}>
                          {classes.filter(c => c.name === grade).sort((a,b) => a.section.localeCompare(b.section)).map(c => (
                            <option key={c.id} value={c.id}>{c.name} — Sec {c.section}{c.enrolled!=null?` (${c.enrolled}/${c.max_capacity})`:""}</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    <button type="button" onClick={() => removeRow(i)}
                      className={`text-gray-300 hover:text-red-500 text-xl shrink-0 ${assignments.length===1?"opacity-30 cursor-not-allowed":""}`}
                      disabled={assignments.length===1}>×</button>
                  </div>
                ))}
              </div>
              <div className="flex justify-between items-center mt-2">
                <button type="button" onClick={addRow} className="text-xs text-primary hover:underline font-medium">+ Add Another</button>
                {validAssignments.length > 0 && (
                  <p className="text-xs text-green-600 font-medium">✓ {validAssignments.length} assignment{validAssignments.length!==1?"s":""} ready</p>
                )}
              </div>
            </div>
          </div>
          <div className="px-6 py-4 flex justify-between items-center shrink-0" style={{ borderTop: "1px solid var(--card-border)", backgroundColor: "var(--hover-bg)" }}>
            <div className="text-xs" style={{ color: "var(--card-muted)" }}>
              {form.qualification && <span className={`font-medium ${form.qualification==="Diploma"?"text-orange-400":"text-emerald-400"}`}>{form.qualification}</span>}
              {form.teacher_type && <span className="ml-2" style={{ color: "var(--card-muted)" }}>· {TEACHER_TYPES.find(t=>t.value===form.teacher_type)?.label}</span>}
            </div>
            <div className="flex gap-3">
              <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
              <button className="btn-primary bg-green-600 hover:bg-green-700" disabled={saving} onClick={handleSubmit}>
                {saving ? "Saving…" : isEdit ? "Save Changes" : "✓ Register Teacher"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
function AdminModal({ editUser, onClose, onSaved }: {
  editUser?: EnrichedUser | null; onClose: () => void; onSaved: () => void;
}) {
  const isEdit = !!editUser;
  const firstRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    name: editUser?.name ?? "", username: editUser?.username ?? "", password: "", role: "admin" as Role,
  });
  const [showPw, setShowPw] = useState(false);
  const [error, setError]   = useState("");
  const [saving, setSaving] = useState(false);
  const [usernameValid, setUsernameValid] = useState(true);

  useEffect(() => { setTimeout(() => firstRef.current?.focus(), 50); }, []);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!usernameValid) { setError("Username is already taken."); return; }
    setError(""); setSaving(true);
    try {
      const res = await fetch(isEdit ? `/api/admin/users/${editUser!.id}` : "/api/admin/users", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) { setError((await res.json()).error || "Error"); return; }
      onSaved(); onClose();
    } finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dk-card rounded-xl shadow-2xl w-full max-w-md mx-4 p-0 overflow-hidden">
        <div className="flex justify-between items-center px-6 py-4" style={{ borderBottom: "1px solid var(--card-border)" }}>
          <h2 className="text-lg font-bold" style={{ color: "var(--card-text)" }}>{isEdit ? "Edit Admin" : "Add New Admin"}</h2>
          <button onClick={onClose} className="text-2xl transition-colors" style={{ color: "var(--card-muted)" }}>&times;</button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4" autoComplete="off">
          {error && <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm px-4 py-2 rounded-md">{error}</div>}
          <Field label="Full Name" required>
            <input ref={firstRef} className="input-field" placeholder="Enter full name"
              value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} autoComplete="off" required />
          </Field>
          <Field label="Username" required hint="3–30 chars">
            <UsernameField value={form.username} onChange={v => setForm({ ...form, username: v })}
              excludeId={isEdit ? editUser!.id : null} onValidityChange={setUsernameValid} />
          </Field>
          {!isEdit && (
            <Field label="Password" required>
              <div className="relative">
                <input type={showPw ? "text" : "password"} className="input-field pr-11"
                  placeholder="Enter password" value={form.password}
                  onChange={e => setForm({ ...form, password: e.target.value })}
                  autoComplete="new-password" minLength={6} required />
                <button type="button" tabIndex={-1} onClick={() => setShowPw(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700">
                  {showPw ? <EyeOff /> : <EyeOpen />}
                </button>
              </div>
            </Field>
          )}
          <div className="flex justify-end gap-3 pt-1">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Saving…" : isEdit ? "Save Changes" : "Create Admin"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Reset Password Modal ─────────────────────────────────────────────────────
function ResetPasswordModal({ user, onClose }: {
  user: EnrichedUser; onClose: () => void;
}) {
  const [password,  setPassword]  = useState("");
  const [showPw,    setShowPw]    = useState(false);
  const [saving,    setSaving]    = useState(false);
  const [done,      setDone]      = useState(false);
  const [error,     setError]     = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setTimeout(() => inputRef.current?.focus(), 50); }, []);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 6) { setError("Password must be at least 6 characters."); return; }
    setError(""); setSaving(true);
    try {
      const res = await fetch(`/api/admin/users/${user.id}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) { setError((await res.json()).error || "Failed"); return; }
      setDone(true);
    } finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dk-card rounded-xl shadow-2xl w-full max-w-sm mx-4 p-0 overflow-hidden">
        <div className="flex justify-between items-center px-6 py-4" style={{ borderBottom: "1px solid var(--card-border)" }}>
          <h2 className="text-lg font-bold" style={{ color: "var(--card-text)" }}>Reset Password</h2>
          <button onClick={onClose} className="text-2xl transition-colors" style={{ color: "var(--card-muted)" }}>&times;</button>
        </div>
        <div className="p-6">
          {done ? (
            <div className="text-center py-4">
              <div className="text-5xl mb-3">✅</div>
              <p className="font-semibold text-emerald-400">Password reset successfully</p>
              <p className="text-sm mt-1" style={{ color: "var(--card-muted)" }}>
                {user.name}&apos;s password has been updated.
              </p>
              <button className="btn-primary mt-4 w-full" onClick={onClose}>Done</button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" autoComplete="off">
              <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg px-4 py-3 text-sm text-amber-400">
                Setting new password for <strong style={{ color: "var(--card-text)" }}>{user.name}</strong> (@{user.username})
              </div>
              {error && (
                <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm px-4 py-2 rounded-md">{error}</div>
              )}
              <Field label="New Password" required>
                <div className="relative">
                  <input
                    ref={inputRef}
                    type={showPw ? "text" : "password"}
                    className="input-field pr-11"
                    placeholder="Enter new password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    autoComplete="new-password"
                    minLength={6}
                    required
                  />
                  <button type="button" tabIndex={-1}
                    onClick={() => setShowPw(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                    aria-label={showPw ? "Hide" : "Show"}>
                    {showPw ? <EyeOff /> : <EyeOpen />}
                  </button>
                </div>
              </Field>
              <div className="flex justify-end gap-3 pt-1">
                <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? "Saving…" : "🔑 Reset Password"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Student Detail View Modal ────────────────────────────────────────────────
function StudentDetailModal({ user, onClose, onEdit }: {
  user: EnrichedUser; onClose: () => void; onEdit: () => void;
}) {
  const p = user.profile;

  function Row({ label, value }: { label: string; value?: string | null }) {
    return value ? (
      <div className="flex gap-2">
        <span className="text-sm w-44 shrink-0" style={{ color: "var(--card-muted)" }}>{label}</span>
        <span className="text-sm font-medium" style={{ color: "var(--card-text)" }}>{value}</span>
      </div>
    ) : null;
  }

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dk-card rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-0 overflow-hidden">
        {/* Header */}
        <div className="px-6 pt-5 pb-4 flex justify-between items-start" style={{ borderBottom: "1px solid var(--card-border)" }}>
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-xl font-bold shrink-0">
              {user.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <h2 className="text-lg font-bold" style={{ color: "var(--card-text)" }}>{user.name}</h2>
              <p className="text-sm font-mono" style={{ color: "var(--card-muted)" }}>@{user.username}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-2xl transition-colors" style={{ color: "var(--card-muted)" }}>&times;</button>
        </div>

        <div className="px-6 py-5 space-y-6">
          {p ? (
            <>
              <div>
                <h3 className="text-xs font-bold uppercase tracking-widest text-emerald-400 mb-3">🎓 Academic Info</h3>
                <div className="space-y-2">
                  <Row label="Full Name" value={[p.first_name, p.middle_name, p.last_name].filter(Boolean).join(" ")} />
                  <Row label="Gender"    value={p.gender ? p.gender.charAt(0).toUpperCase() + p.gender.slice(1) : null} />
                  <Row label="Class"     value={p.class_name ? `${p.class_name} ${p.class_section ?? ""}`.trim() : "Not assigned"} />
                </div>
              </div>
              <div>
                <h3 className="text-xs font-bold uppercase tracking-widest text-emerald-400 mb-3">👪 Guardian Info</h3>
                <div className="space-y-2">
                  <Row label="Guardian Name"  value={p.guardian_name} />
                  <Row label="Relationship"   value={p.guardian_relationship ? p.guardian_relationship.charAt(0).toUpperCase() + p.guardian_relationship.slice(1) : null} />
                  <Row label="Primary Phone"  value={p.guardian_phone_primary} />
                  <Row label="Secondary Phone" value={p.guardian_phone_secondary || "—"} />
                </div>
              </div>
              <div>
                <h3 className="text-xs font-bold uppercase tracking-widest text-emerald-400 mb-3">📍 Address & Emergency</h3>
                <div className="space-y-2">
                  <Row label="Sub-city / Address"   value={p.subcity_address || "—"} />
                  <Row label="Emergency Contact"    value={p.emergency_contact_phone || "—"} />
                </div>
              </div>
            </>
          ) : (
            <p className="text-center py-6" style={{ color: "var(--card-muted)" }}>No extended profile found.</p>
          )}
          <Row label="Account Created" value={user.created_at ? new Date(user.created_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : null} />
        </div>

        <div className="px-6 py-4 flex justify-end gap-3" style={{ borderTop: "1px solid var(--card-border)", backgroundColor: "var(--hover-bg)" }}>
          <button className="btn-secondary" onClick={onClose}>Close</button>
          <button className="btn-primary" onClick={onEdit}>✏️ Edit Profile</button>
        </div>
      </div>
    </div>
  );
}

// ─── Teacher Detail View Modal ───────────────────────────────────────────────
function TeacherDetailModal({ user, onClose, onEdit }: {
  user: EnrichedUser; onClose: () => void; onEdit: () => void;
}) {
  const tp = user.teacher_profile;

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  const TEACHER_TYPE_LABEL: Record<string, string> = {
    homeroom:   "Homeroom Teacher (የክፍል ኃላፊ)",
    subject:    "Subject Teacher (መደበኛ መምህር)",
    department: "Department Head (ክፍል ኃላፊ)",
  };

  function Row({ label, value }: { label: string; value?: string | null }) {
    if (!value) return null;
    return (
      <div className="flex gap-2">
        <span className="text-sm w-40 shrink-0" style={{ color: "var(--card-muted)" }}>{label}</span>
        <span className="text-sm font-medium" style={{ color: "var(--card-text)" }}>{value}</span>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dk-card rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-0 overflow-hidden">
        {/* Header */}
        <div className="px-6 pt-5 pb-4 flex justify-between items-start" style={{ borderBottom: "1px solid var(--card-border)" }}>
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xl font-bold shrink-0">
              {user.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <h2 className="text-lg font-bold" style={{ color: "var(--card-text)" }}>{user.name}</h2>
              <p className="text-sm font-mono" style={{ color: "var(--card-muted)" }}>@{user.username}</p>
              {tp?.teacher_type && (
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full mt-1 inline-block ${
                  tp.teacher_type === "homeroom"   ? "bg-emerald-500/20 text-emerald-400" :
                  tp.teacher_type === "department" ? "bg-purple-500/20 text-purple-400" :
                  "bg-blue-500/20 text-blue-400"
                }`}>
                  {TEACHER_TYPE_LABEL[tp.teacher_type] ?? tp.teacher_type}
                </span>
              )}
            </div>
          </div>
          <button onClick={onClose} className="text-2xl transition-colors" style={{ color: "var(--card-muted)" }}>&times;</button>
        </div>

        <div className="px-6 py-5 space-y-6">
          {/* Personal */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-widest text-emerald-400 mb-3">👤 Personal Info</h3>
            <div className="space-y-2">
              <Row label="Full Name" value={[tp?.first_name, tp?.middle_name].filter(Boolean).join(" ") || user.name} />
              <Row label="Gender" value={tp?.gender ? tp.gender.charAt(0).toUpperCase() + tp.gender.slice(1) : null} />
              <Row label="Phone" value={tp?.phone || "—"} />
            </div>
          </div>

          {/* Qualification & Role */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-widest text-emerald-400 mb-3">🎓 Qualification & Role</h3>
            <div className="space-y-2">
              <Row label="Qualification" value={tp?.qualification || "—"} />
              <Row label="Teacher Type"  value={tp?.teacher_type ? (TEACHER_TYPE_LABEL[tp.teacher_type] ?? tp.teacher_type) : "—"} />
              {tp?.homeroom_class_id && (
                <Row label="Homeroom Class" value={
                  (tp as unknown as { homeroom_class_name?: string; homeroom_class_section?: string }).homeroom_class_name
                    ? `${(tp as unknown as { homeroom_class_name?: string }).homeroom_class_name} — Section ${(tp as unknown as { homeroom_class_section?: string }).homeroom_class_section}`
                    : `Class ID: ${tp.homeroom_class_id}`
                } />
              )}
            </div>
          </div>

          {/* Assignments */}
          {user.assignments && (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-widest text-emerald-400 mb-3">📋 Subject Assignments</h3>
              <div className="flex flex-wrap gap-1.5">
                {user.assignments.split(" | ").map((a, i) => (
                  <span key={i} className="bg-emerald-500/15 text-emerald-400 px-2 py-1 rounded text-xs font-medium border border-emerald-500/20">
                    {a}
                  </span>
                ))}
              </div>
            </div>
          )}

          <Row label="Account Created" value={
            user.created_at
              ? new Date(user.created_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
              : null
          } />
        </div>

        <div className="px-6 py-4 flex justify-end gap-3" style={{ borderTop: "1px solid var(--card-border)", backgroundColor: "var(--hover-bg)" }}>
          <button className="btn-secondary" onClick={onClose}>Close</button>
          <button className="btn-primary" onClick={onEdit}>✏️ Edit Profile</button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function UsersPage() {
  // ── Read URL params set by AdminSearchBar ─────────────────────────────────
  // ?role=student|teacher|admin  → auto-switch tab
  // ?q=<term>                    → pre-fill the search input
  // ?id=<number>                 → highlight (future: scroll to user)
  const searchParams  = useSearchParams();

  const initialRole = (searchParams.get("role") ?? "all") as Tab;
  const initialQ    = searchParams.get("q") ?? "";
  const highlightId = searchParams.get("highlightId");
  const searchQuery = searchParams.get("search") ?? "";

  const [users,        setUsers]        = useState<EnrichedUser[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [activeTab,    setActiveTab]    = useState<Tab>(
    TABS.some(t => t.key === initialRole) ? initialRole : "all"
  );
  const [search,       setSearch]       = useState(searchQuery || initialQ);
  const [filterGrade,  setFilterGrade]  = useState("");   // e.g. "Grade 9"
  const [filterSection,setFilterSection]= useState("");   // e.g. "A"

  // Highlighting state for search navigation
  const [highlightedUserId, setHighlightedUserId] = useState<number | null>(
    highlightId ? Number(highlightId) : null
  );
  const rowRefs = useRef<Map<number, HTMLTableRowElement>>(new Map());

  type ModalState =
    | { type: "none" }
    | { type: "add-student" }
    | { type: "add-teacher" }
    | { type: "add-admin" }
    | { type: "edit-student"; user: EnrichedUser }
    | { type: "edit-teacher"; user: EnrichedUser }
    | { type: "edit-admin";   user: EnrichedUser }
    | { type: "view-student"; user: EnrichedUser }
    | { type: "view-teacher"; user: EnrichedUser }
    | { type: "reset-password"; user: EnrichedUser };

  const [modal, setModal] = useState<ModalState>({ type: "none" });

  async function loadUsers() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/users");
      if (!res.ok) { setUsers([]); setLoading(false); return; }
      const data = await res.json();
      setUsers(Array.isArray(data) ? data : []);
    } catch {
      setUsers([]);
    }
    setLoading(false);
  }

  useEffect(() => { loadUsers(); }, []);

  // ── Scroll to + pulse-highlight target user once users are loaded ──────────
  useEffect(() => {
    if (!highlightedUserId || users.length === 0 || loading) return;
    const el = rowRefs.current.get(highlightedUserId);
    if (!el) return;
    
    // Smooth-scroll the row into view with a little offset
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    // Apply a brief highlight pulse, then fade it out after 2.5 s
    el.classList.add("gradebook-highlight");
    
    const t = setTimeout(() => {
      el.classList.remove("gradebook-highlight");
      setHighlightedUserId(null); // reset so repeat searches can re-trigger
    }, 2500);
    return () => clearTimeout(t);
  }, [highlightedUserId, users, loading]);

  // Reset grade/section filters when leaving student tab
  useEffect(() => {
    if (activeTab !== "student") { setFilterGrade(""); setFilterSection(""); }
  }, [activeTab]);

  // Derive unique grades and sections from student users only
  const studentUsers = users.filter(u => u.role === "student");

  // Always include all four standard high-school grades so the filter is
  // never missing a grade due to zero current enrollment.
  const STANDARD_GRADES = ["Grade 9", "Grade 10", "Grade 11", "Grade 12"];
  const availableGrades = sortGradeNames(
    Array.from(new Set([
      ...STANDARD_GRADES,
      ...(studentUsers.map(u => u.class_name).filter(Boolean) as string[]),
    ]))
  );

  const availableSections = Array.from(
    new Set(
      studentUsers
        .filter(u => !filterGrade || u.class_name === filterGrade)
        .map(u => u.class_section)
        .filter(Boolean)
    )
  ).sort() as string[];

  async function handleDelete(u: EnrichedUser) {
    if (!confirm(`Delete "${u.name}"? This cannot be undone.`)) return;
    await fetch(`/api/admin/users/${u.id}`, { method: "DELETE" });
    loadUsers();
  }

  function openAdd() {
    if (activeTab === "student" || activeTab === "all") setModal({ type: "add-student" });
    else if (activeTab === "teacher") setModal({ type: "add-teacher" });
    else setModal({ type: "add-admin" });
  }

  function openEdit(u: EnrichedUser) {
    if (u.role === "student") setModal({ type: "edit-student", user: u });
    else if (u.role === "teacher") setModal({ type: "edit-teacher", user: u });
    else setModal({ type: "edit-admin", user: u });
  }

  const filtered = users.filter(u => {
    const matchTab     = activeTab === "all" || u.role === activeTab;
    const matchSearch  = !search ||
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.username.toLowerCase().includes(search.toLowerCase());
    const matchGrade   = !filterGrade   || u.class_name    === filterGrade;
    const matchSection = !filterSection || u.class_section === filterSection;
    return matchTab && matchSearch && matchGrade && matchSection;
  });

  const counts: Record<Tab, number> = {
    all:     users.length,
    student: studentUsers.length,
    teacher: users.filter(u => u.role === "teacher").length,
    admin:   users.filter(u => u.role === "admin").length,
  };

  const addLabel =
    activeTab === "student" ? "+ Register Student" :
    activeTab === "teacher" ? "+ Register Teacher" :
    activeTab === "admin"   ? "+ Add Admin" : null;

  const hasActiveFilters = filterGrade || filterSection;

  return (
    <div>
      {/* ── Page Header ─────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">User Management</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            {users.length} total · {counts.student} students · {counts.teacher} teachers · {counts.admin} admins
          </p>
        </div>
        {addLabel && (
          <button
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 active:bg-emerald-800 transition-colors shadow-sm w-full sm:w-auto justify-center"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            {addLabel.replace("+ ", "")}
          </button>
        )}
      </div>

      {/* ── Tabs ────────────────────────────────────────────────────────────── */}
      <div className="mb-5 -mx-1">
        <div className="flex gap-0.5 p-1 bg-gray-100 dark:bg-gray-800 rounded-lg overflow-x-auto scrollbar-none w-fit max-w-full">
          {TABS.map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-md text-sm font-medium transition-all whitespace-nowrap shrink-0 ${
                activeTab === tab.key
                  ? "bg-white dark:bg-gray-700 shadow-sm text-gray-900 dark:text-gray-100"
                  : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300"
              }`}
            >
              <span className="text-base leading-none">{tab.icon}</span>
              <span>{tab.label}</span>
              <span className={`text-xs font-semibold tabular-nums px-1.5 py-0.5 rounded-full ${
                activeTab === tab.key
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400"
                  : "bg-gray-200 dark:bg-gray-700 text-gray-500 dark:text-gray-400"
              }`}>
                {counts[tab.key]}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* ── Toolbar: Search + Filters ───────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 mb-4">
        <div className="relative w-full sm:w-64">
          <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
          </svg>
          <input
            className="w-full pl-8 pr-3 py-2 text-sm bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 transition"
            placeholder="Search by name or username…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        {activeTab === "student" && (
          <>
            <div className="flex gap-2 w-full sm:w-auto">
              <select
                className="flex-1 sm:w-36 px-2.5 py-2 text-sm bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-700 dark:text-gray-300 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 transition"
                value={filterGrade}
                onChange={e => { setFilterGrade(e.target.value); setFilterSection(""); }}
              >
                <option value="">All Grades</option>
                {availableGrades.map(g => <option key={g} value={g}>{g}</option>)}
              </select>
              <select
                className="flex-1 sm:w-36 px-2.5 py-2 text-sm bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-700 dark:text-gray-300 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 transition disabled:opacity-40"
                value={filterSection}
                onChange={e => setFilterSection(e.target.value)}
                disabled={availableSections.length === 0}
              >
                <option value="">All Sections</option>
                {availableSections.map(s => <option key={s} value={s}>Section {s}</option>)}
              </select>
            </div>
            {hasActiveFilters && (
              <button
                onClick={() => { setFilterGrade(""); setFilterSection(""); }}
                className="text-xs text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 underline underline-offset-2 self-start sm:self-auto"
              >
                Clear filters
              </button>
            )}
            {hasActiveFilters && (
              <div className="flex gap-1.5 flex-wrap">
                {filterGrade && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 px-2 py-0.5 rounded-full border border-blue-100 dark:border-blue-800">
                    {filterGrade}
                    <button onClick={() => setFilterGrade("")} className="hover:text-blue-500 leading-none">×</button>
                  </span>
                )}
                {filterSection && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded-full border border-indigo-100 dark:border-indigo-800">
                    Section {filterSection}
                    <button onClick={() => setFilterSection("")} className="hover:text-indigo-500 leading-none">×</button>
                  </span>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Data Container ──────────────────────────────────────────────────── */}
      <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 overflow-hidden shadow-sm">

        {/* Loading */}
        {loading && (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-gray-400">
            <svg className="w-6 h-6 animate-spin text-emerald-500" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
            </svg>
            <span className="text-sm">Loading users…</span>
          </div>
        )}

        {/* Empty state */}
        {!loading && filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-gray-400">
            <svg className="w-10 h-10 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
            </svg>
            <div className="text-center">
              <p className="text-sm font-medium text-gray-600 dark:text-gray-300">No users found</p>
              <p className="text-xs text-gray-400 mt-0.5">
                {hasActiveFilters
                  ? `No students match the current filters`
                  : search ? "Try a different search term"
                  : `No ${activeTab === "all" ? "" : activeTab + " "}users yet`}
              </p>
            </div>
            {!search && !hasActiveFilters && addLabel && (
              <button
                onClick={openAdd}
                className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15"/></svg>
                {addLabel.replace("+ ", "")}
              </button>
            )}
            {hasActiveFilters && (
              <button onClick={() => { setFilterGrade(""); setFilterSection(""); }}
                className="mt-2 text-sm text-emerald-600 hover:underline">
                Clear filters
              </button>
            )}
          </div>
        )}

        {!loading && filtered.length > 0 && (
          <>
            {/* Results summary — student tab only */}
            {activeTab === "student" && (filterGrade || filterSection || search) && (
              <div className="px-4 py-2 bg-emerald-50 dark:bg-emerald-900/20 border-b border-emerald-100 dark:border-emerald-800/30 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 4.5h14.25M3 9h9.75M3 13.5h5.25m5.25-.75L17.25 9m0 0L21 12.75M17.25 9v12"/></svg>
                <span>Showing <strong>{filtered.length}</strong> result{filtered.length !== 1 ? "s" : ""}{filterGrade && <> in <strong>{filterGrade}</strong></>}{filterSection && <> · <strong>Section {filterSection}</strong></>}</span>
              </div>
            )}

            {/* ── MOBILE CARDS (< sm only) ─────────────────────────────────── */}
            <div className="sm:hidden divide-y divide-gray-100 dark:divide-gray-800">
              {filtered.map(u => {
                const isHighlight = u.id === highlightedUserId;
                return (
                  <div
                    key={u.id}
                    ref={el => {
                      if (el) rowRefs.current.set(u.id, el as unknown as HTMLTableRowElement);
                      else rowRefs.current.delete(u.id);
                    }}
                    className={`px-4 py-3.5 ${isHighlight ? "gradebook-highlight" : "hover:bg-gray-50 dark:hover:bg-gray-800/40"} transition-colors`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      {/* Avatar + name */}
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${ROLE_COLORS[u.role]}`}>
                          {u.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">{u.name}</p>
                          <p className="text-xs text-gray-400 font-mono truncate">@{u.username}</p>
                        </div>
                      </div>
                      {/* Role pill + status */}
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className={`px-2 py-0.5 text-xs font-medium rounded-full capitalize ${
                          u.role === "admin"   ? "bg-purple-50 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300" :
                          u.role === "teacher" ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300" :
                                                 "bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300"
                        }`}>{u.role}</span>
                        <span className="flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block"/>Active
                        </span>
                      </div>
                    </div>

                    {/* Context line */}
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-gray-500 dark:text-gray-400">
                      {u.role === "student" && u.class_name && (
                        <span>{u.class_name}{u.class_section ? ` · Sec ${u.class_section}` : ""}</span>
                      )}
                      {u.role === "student" && u.profile?.roll_number && (
                        <span className="text-emerald-600 dark:text-emerald-400 font-medium">#{u.profile.roll_number}</span>
                      )}
                      {u.role === "teacher" && u.teacher_profile?.teacher_type && (
                        <span className="capitalize">{
                          u.teacher_profile.teacher_type === "homeroom" ? "Homeroom Teacher" :
                          u.teacher_profile.teacher_type === "department" ? "Dept Head" : "Subject Teacher"
                        }</span>
                      )}
                      {u.role === "teacher" && u.teacher_profile?.qualification && (
                        <span className="text-emerald-600 dark:text-emerald-400">{u.teacher_profile.qualification}</span>
                      )}
                      {u.role === "admin" && (
                        <span>Joined {new Date(u.created_at).toLocaleDateString("en-US", { month: "short", year: "numeric" })}</span>
                      )}
                    </div>

                    {/* Action icon strip */}
                    <div className="mt-3 flex gap-1.5">
                      {u.role === "student" && (
                        <button onClick={() => setModal({ type: "view-student", user: u })}
                          className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors min-h-[36px]">
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.964-7.178z"/><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
                          View
                        </button>
                      )}
                      {u.role === "teacher" && (
                        <button onClick={() => setModal({ type: "view-teacher", user: u })}
                          className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors min-h-[36px]">
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.964-7.178z"/><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
                          View
                        </button>
                      )}
                      <button onClick={() => openEdit(u)}
                        className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors min-h-[36px]">
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z"/></svg>
                        Edit
                      </button>
                      <button onClick={() => setModal({ type: "reset-password", user: u })}
                        className="p-2 rounded-md border border-gray-200 dark:border-gray-700 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/20 transition-colors min-h-[36px] min-w-[36px] flex items-center justify-center"
                        title="Reset password">
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z"/></svg>
                      </button>
                      <button onClick={() => handleDelete(u)}
                        className="p-2 rounded-md border border-gray-200 dark:border-gray-700 text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors min-h-[36px] min-w-[36px] flex items-center justify-center"
                        title="Delete user">
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0"/></svg>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* ── DESKTOP / TABLET TABLE (sm+) ────────────────────────────── */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm">
                {/* thead */}
                <thead>
                  <tr className="bg-gray-50 dark:bg-gray-800/60 border-b border-gray-200 dark:border-gray-700">
                    <th className="text-left px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 w-52">Name</th>
                    <th className="text-left px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 w-36">Username</th>
                    {activeTab === "all"     && <th className="text-left px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 w-24">Role</th>}
                    {activeTab === "student" && filterSection && <th className="text-left px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 w-16">#</th>}
                    {activeTab === "student" && <th className="text-left px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Grade / Section</th>}
                    {activeTab === "student" && <th className="text-left px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Guardian</th>}
                    {activeTab === "teacher" && <th className="text-left px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Type</th>}
                    {activeTab === "teacher" && <th className="text-left px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Assignments</th>}
                    {activeTab === "admin"   && <th className="text-left px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Joined</th>}
                    <th className="text-left px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 w-20">Status</th>
                    <th className="text-right px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 w-32 sticky right-0 bg-gray-50 dark:bg-gray-800/60">Actions</th>
                  </tr>
                </thead>

                {/* tbody */}
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {filtered.map(u => {
                    const isHighlight = u.id === highlightedUserId;
                    return (
                      <tr
                        key={u.id}
                        ref={el => {
                          if (el) rowRefs.current.set(u.id, el);
                          else rowRefs.current.delete(u.id);
                        }}
                        className={`group transition-colors ${isHighlight ? "gradebook-highlight" : "hover:bg-gray-50/70 dark:hover:bg-gray-800/40"}`}
                      >
                        {/* Name */}
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${ROLE_COLORS[u.role]}`}>
                              {u.name.charAt(0).toUpperCase()}
                            </div>
                            <span className="font-medium text-gray-900 dark:text-gray-100 truncate">{u.name}</span>
                          </div>
                        </td>

                        {/* Username */}
                        <td className="px-4 py-3.5 text-gray-400 dark:text-gray-500 font-mono text-xs">@{u.username}</td>

                        {/* Role (all tab) */}
                        {activeTab === "all" && (
                          <td className="px-4 py-3.5">
                            <span className={`px-2 py-0.5 text-xs font-medium rounded-full capitalize ${
                              u.role === "admin"   ? "bg-purple-50 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300" :
                              u.role === "teacher" ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300" :
                                                     "bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300"
                            }`}>{u.role}</span>
                          </td>
                        )}

                        {/* Roll # — only meaningful when viewing a single section */}
                        {activeTab === "student" && filterSection && (
                          <td className="px-4 py-3.5">
                            {u.profile?.roll_number
                              ? <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 text-xs font-bold">{u.profile.roll_number}</span>
                              : <span className="text-gray-300 dark:text-gray-600">—</span>}
                          </td>
                        )}

                        {/* Grade / Section */}
                        {activeTab === "student" && (
                          <td className="px-4 py-3.5">
                            {u.class_name
                              ? <span className="text-gray-700 dark:text-gray-300">{u.class_name} <span className="text-gray-400">·</span> <span className="text-gray-500 dark:text-gray-400">Sec {u.class_section}</span></span>
                              : <span className="text-gray-300 dark:text-gray-600 italic text-xs">Unassigned</span>}
                          </td>
                        )}

                        {/* Guardian */}
                        {activeTab === "student" && (
                          <td className="px-4 py-3.5 text-gray-600 dark:text-gray-400 max-w-[180px]">
                            {u.profile?.guardian_name
                              ? <span className="truncate block">{u.profile.guardian_name} <span className="text-xs text-gray-400 capitalize">({u.profile.guardian_relationship})</span></span>
                              : <span className="text-gray-300 dark:text-gray-600">—</span>}
                          </td>
                        )}

                        {/* Teacher type */}
                        {activeTab === "teacher" && (
                          <td className="px-4 py-3.5">
                            {u.teacher_profile ? (
                              <div>
                                <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${
                                  u.teacher_profile.teacher_type === "homeroom"   ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400" :
                                  u.teacher_profile.teacher_type === "department" ? "bg-purple-50 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400" :
                                                                                    "bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400"
                                }`}>
                                  {u.teacher_profile.teacher_type === "homeroom"   ? "Homeroom" :
                                   u.teacher_profile.teacher_type === "department" ? "Dept Head" :
                                   u.teacher_profile.teacher_type === "subject"    ? "Subject" : u.teacher_profile.teacher_type ?? "—"}
                                </span>
                                {u.teacher_profile.qualification && (
                                  <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{u.teacher_profile.qualification}</p>
                                )}
                              </div>
                            ) : <span className="text-gray-300 dark:text-gray-600">—</span>}
                          </td>
                        )}

                        {/* Assignments */}
                        {activeTab === "teacher" && (
                          <td className="px-4 py-3.5 max-w-[200px]">
                            {u.assignments ? (
                              <div className="flex flex-wrap gap-1">
                                {u.assignments.split(" | ").slice(0, 2).map((a, i) => (
                                  <span key={i} className="px-1.5 py-0.5 text-xs bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 rounded font-medium">{a}</span>
                                ))}
                                {u.assignments.split(" | ").length > 2 && (
                                  <span className="text-xs text-gray-400">+{u.assignments.split(" | ").length - 2}</span>
                                )}
                              </div>
                            ) : <span className="text-gray-300 dark:text-gray-600 text-xs">—</span>}
                          </td>
                        )}

                        {/* Joined (admin) */}
                        {activeTab === "admin" && (
                          <td className="px-4 py-3.5 text-gray-500 dark:text-gray-400 text-xs tabular-nums">
                            {new Date(u.created_at).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}
                          </td>
                        )}

                        {/* Status */}
                        <td className="px-4 py-3.5">
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"/>Active
                          </span>
                        </td>

                        {/* Actions — icon strip */}
                        <td className="px-4 py-3.5 sticky right-0 bg-white dark:bg-gray-900 group-hover:bg-gray-50/70 dark:group-hover:bg-gray-800/40 transition-colors">
                          <div className="flex items-center justify-end gap-0.5">
                            {u.role === "student" && (
                              <button
                                onClick={() => setModal({ type: "view-student", user: u })}
                                title="View profile"
                                className="p-1.5 rounded-md text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.964-7.178z"/><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
                              </button>
                            )}
                            {u.role === "teacher" && (
                              <button
                                onClick={() => setModal({ type: "view-teacher", user: u })}
                                title="View profile"
                                className="p-1.5 rounded-md text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.964-7.178z"/><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
                              </button>
                            )}
                            <button
                              onClick={() => openEdit(u)}
                              title="Edit user"
                              className="p-1.5 rounded-md text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z"/></svg>
                            </button>
                            <button
                              onClick={() => setModal({ type: "reset-password", user: u })}
                              title="Reset password"
                              className="p-1.5 rounded-md text-gray-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/20 transition-colors">
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z"/></svg>
                            </button>
                            <button
                              onClick={() => handleDelete(u)}
                              title="Delete user"
                              className="p-1.5 rounded-md text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors">
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0"/></svg>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Footer count */}
            <div className="px-4 py-2.5 border-t border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40 text-xs text-gray-400 dark:text-gray-500 tabular-nums">
              {filtered.length} of {counts[activeTab]} {activeTab === "all" ? "users" : activeTab + "s"}
            </div>
          </>
        )}
      </div>

      {/* Modals */}
      {modal.type === "add-student"    && <StudentModal onClose={() => setModal({ type: "none" })} onSaved={loadUsers} />}
      {modal.type === "edit-student"   && <StudentModal editUser={modal.user} onClose={() => setModal({ type: "none" })} onSaved={loadUsers} />}
      {modal.type === "add-teacher"    && <TeacherModal onClose={() => setModal({ type: "none" })} onSaved={loadUsers} />}
      {modal.type === "edit-teacher"   && <TeacherModal editUser={modal.user} onClose={() => setModal({ type: "none" })} onSaved={loadUsers} />}
      {modal.type === "add-admin"      && <AdminModal onClose={() => setModal({ type: "none" })} onSaved={loadUsers} />}
      {modal.type === "edit-admin"     && <AdminModal editUser={modal.user} onClose={() => setModal({ type: "none" })} onSaved={loadUsers} />}
      {modal.type === "reset-password" && <ResetPasswordModal user={modal.user} onClose={() => setModal({ type: "none" })} />}
      {modal.type === "view-student"   && (
        <StudentDetailModal user={modal.user}
          onClose={() => setModal({ type: "none" })}
          onEdit={() => setModal({ type: "edit-student", user: modal.user })} />
      )}
      {modal.type === "view-teacher"   && (
        <TeacherDetailModal user={modal.user}
          onClose={() => setModal({ type: "none" })}
          onEdit={() => setModal({ type: "edit-teacher", user: modal.user })} />
      )}
    </div>
  );
}
