"use client";

import { useEffect, useRef, useState } from "react";
import { GraduationCap, Phone, ShieldCheck, BookOpen, Users } from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface TeacherProfile {
  id:                  number;
  name:                string;
  username:            string;
  email:               string | null;
  avatar_url:          string | null;
  created_at:          string;
  first_name:          string | null;
  middle_name:         string | null;
  gender:              string | null;
  phone:               string | null;
  qualification:       string | null;
  teacher_type:        string | null;
  department:          string | null;
  homeroom_class_id:   number | null;
  homeroom_class_name: string | null;
  homeroom_section:    string | null;
}

// ─── Teacher type label map ───────────────────────────────────────────────────

const TEACHER_TYPE_LABELS: Record<string, string> = {
  homeroom:   "Homeroom Teacher",
  subject:    "Subject Teacher",
  department: "Department Head",
};

// ─── Eye icon ─────────────────────────────────────────────────────────────────

function EyeIcon({ visible }: { visible: boolean }) {
  return visible ? (
    <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor">
      <path d="M10 3C5 3 1.73 7.11 1.05 9.77a1 1 0 000 .46C1.73 12.89 5 17 10 17s8.27-4.11 8.95-6.77a1 1 0 000-.46C18.27 7.11 15 3 10 3zm0 11a4 4 0 110-8 4 4 0 010 8z" />
      <path d="M10 8a2 2 0 100 4 2 2 0 000-4z" />
    </svg>
  ) : (
    <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor">
      <path fillRule="evenodd" d="M3.28 2.22a.75.75 0 00-1.06 1.06l14.5 14.5a.75.75 0 101.06-1.06l-1.745-1.745a10.029 10.029 0 003.3-4.38 1 1 0 000-.71C18.27 7.11 15 3 10 3a9.956 9.956 0 00-4.95 1.317L3.28 2.22zm4.885 4.884l1.476 1.476A2 2 0 0112 10a2 2 0 01-2.638 1.9l-1.476-1.476A2 2 0 0110 8a2 2 0 01-.835.104zM7.998 13.88l-1.48 1.48A9.956 9.956 0 0010 17c5 0 8.27-4.11 8.95-6.77a1 1 0 000-.46 10.06 10.06 0 00-1.996-3.273l-1.477 1.477A4 4 0 017.998 13.88z" clipRule="evenodd" />
    </svg>
  );
}

// ─── Password strength ────────────────────────────────────────────────────────

function pwStrength(pw: string): { score: number; label: string; color: string } {
  if (!pw) return { score: 0, label: "", color: "" };
  let score = 0;
  if (pw.length >= 8)          score++;
  if (/[A-Z]/.test(pw))        score++;
  if (/[0-9]/.test(pw))        score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  const map = [
    { label: "Too short",  color: "bg-red-500"     },
    { label: "Weak",       color: "bg-red-400"     },
    { label: "Fair",       color: "bg-yellow-400"  },
    { label: "Good",       color: "bg-blue-400"    },
    { label: "Strong",     color: "bg-emerald-500" },
  ];
  return { score, ...map[score] };
}

// ─── Section heading ──────────────────────────────────────────────────────────

function SectionHeading({ icon: Icon, label, color }: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  color: string;
}) {
  return (
    <h2 className={`flex items-center gap-2 text-xs font-bold uppercase tracking-widest mb-4 ${color}`}>
      <Icon className="w-3.5 h-3.5" />
      {label}
    </h2>
  );
}

// ─── Read-only info row ───────────────────────────────────────────────────────

function InfoRow({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div
      className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-0 py-3"
      style={{ borderBottom: "1px solid var(--card-border)" }}
    >
      <span
        className="text-xs font-semibold uppercase tracking-wider sm:w-40 shrink-0"
        style={{ color: "var(--card-muted)" }}
      >
        {label}
      </span>
      <span className="text-sm font-medium" style={{ color: "var(--card-text)" }}>
        {value || <span style={{ color: "var(--card-muted)", fontStyle: "italic", fontWeight: 400 }}>—</span>}
      </span>
    </div>
  );
}

// ─── Loading skeleton ─────────────────────────────────────────────────────────

function Skeleton() {
  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-pulse">
      <div className="h-8 w-48 rounded-lg" style={{ background: "var(--card-border)" }} />
      <div className="dk-card h-40" />
      <div className="dk-card h-56" />
      <div className="dk-card h-64" />
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function TeacherProfilePage() {
  const [profile,   setProfile]   = useState<TeacherProfile | null>(null);
  const [loading,   setLoading]   = useState(true);

  // Password form
  const [currentPw,   setCurrentPw]   = useState("");
  const [newPw,       setNewPw]       = useState("");
  const [confirmPw,   setConfirmPw]   = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew,     setShowNew]     = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pwSaving,    setPwSaving]    = useState(false);
  const [pwMsg, setPwMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const pwFormRef = useRef<HTMLFormElement>(null);

  // ── Load ───────────────────────────────────────────────────────────────────
  useEffect(() => {
    fetch("/api/teacher/profile")
      .then(r => r.json())
      .then((d: TeacherProfile) => { setProfile(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  // ── Change password ────────────────────────────────────────────────────────
  async function handlePasswordSave(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg(null);

    if (!currentPw)           { setPwMsg({ type: "error", text: "Current password is required" });         return; }
    if (!newPw)               { setPwMsg({ type: "error", text: "New password is required" });              return; }
    if (newPw.length < 6)     { setPwMsg({ type: "error", text: "Password must be at least 6 characters" }); return; }
    if (newPw !== confirmPw)  { setPwMsg({ type: "error", text: "Passwords do not match" });                return; }
    if (newPw === currentPw)  { setPwMsg({ type: "error", text: "New password must differ from current" }); return; }

    setPwSaving(true);
    try {
      const res = await fetch("/api/teacher/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: currentPw, newPassword: newPw, confirmPassword: confirmPw }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwMsg({ type: "error", text: data.error || "Failed to update password" });
      } else {
        setPwMsg({ type: "success", text: "Password updated successfully" });
        setCurrentPw(""); setNewPw(""); setConfirmPw("");
        setTimeout(() => setPwMsg(null), 4000);
      }
    } catch {
      setPwMsg({ type: "error", text: "Network error — please try again" });
    } finally {
      setPwSaving(false);
    }
  }

  const strength    = pwStrength(newPw);
  const memberSince = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
    : "";
  const initials = (profile?.name ?? "T").split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
  const displayName = [profile?.first_name, profile?.middle_name].filter(Boolean).join(" ") || profile?.name || "";
  const typeLabel = profile?.teacher_type ? (TEACHER_TYPE_LABELS[profile.teacher_type] ?? profile.teacher_type) : null;

  if (loading) return <Skeleton />;

  if (!profile) {
    return (
      <div className="max-w-2xl mx-auto dk-card text-center py-16" style={{ color: "var(--card-muted)" }}>
        <div className="text-4xl mb-3">⚠️</div>
        <p className="font-medium" style={{ color: "var(--card-text)" }}>Could not load profile. Please refresh.</p>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-7">

      {/* ── Page header ────────────────────────────────────────────────── */}
      <div>
        <h1 className="text-2xl font-bold" style={{ color: "var(--card-text)" }}>
          My Profile
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--card-muted)" }}>
          View your account information and change your password
        </p>
      </div>

      {/* ── Identity card ────────────────────────────────────────────────── */}
      <div className="dk-card">
        <div className="flex items-center gap-5">
          {/* Avatar */}
          <div
            className="w-20 h-20 rounded-full overflow-hidden flex-shrink-0 flex items-center justify-center text-2xl font-bold border-2"
            style={{
              borderColor: "rgba(16,185,129,0.4)",
              background:  "rgba(16,185,129,0.12)",
              color:       "#34d399",
            }}
          >
            {profile.avatar_url
              ? <img src={profile.avatar_url} alt={profile.name} className="w-full h-full object-cover" />
              : initials}
          </div>

          {/* Name + role */}
          <div className="min-w-0">
            <p className="text-xl font-bold truncate" style={{ color: "var(--card-text)" }}>
              {displayName || profile.name}
            </p>
            {profile.department && (
              <p className="text-sm mt-0.5 truncate" style={{ color: "var(--card-muted)" }}>
                {profile.department}
              </p>
            )}
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              {/* Role badge */}
              <span
                className="text-xs font-semibold px-2.5 py-1 rounded-full"
                style={{
                  background: "rgba(16,185,129,0.12)",
                  color:      "#34d399",
                  border:     "1px solid rgba(16,185,129,0.25)",
                }}
              >
                <GraduationCap className="w-3 h-3 inline-block mr-1" />
                Instructor
              </span>

              {/* Teacher type badge */}
              {typeLabel && (
                <span
                  className="text-xs font-semibold px-2.5 py-1 rounded-full"
                  style={{
                    background: profile.teacher_type === "homeroom"
                      ? "rgba(16,185,129,0.10)"
                      : profile.teacher_type === "department"
                      ? "rgba(139,92,246,0.10)"
                      : "rgba(59,130,246,0.10)",
                    color: profile.teacher_type === "homeroom"
                      ? "#34d399"
                      : profile.teacher_type === "department"
                      ? "#a78bfa"
                      : "#60a5fa",
                    border: `1px solid ${
                      profile.teacher_type === "homeroom"
                        ? "rgba(16,185,129,0.25)"
                        : profile.teacher_type === "department"
                        ? "rgba(139,92,246,0.25)"
                        : "rgba(59,130,246,0.25)"
                    }`,
                  }}
                >
                  {typeLabel}
                </span>
              )}

              {/* Gender badge */}
              {profile.gender && (
                <span
                  className="text-xs font-semibold px-2.5 py-1 rounded-full capitalize"
                  style={{
                    background: profile.gender === "female"
                      ? "rgba(236,72,153,0.10)"
                      : "rgba(56,189,248,0.10)",
                    color: profile.gender === "female" ? "#f472b6" : "#38bdf8",
                    border: `1px solid ${
                      profile.gender === "female"
                        ? "rgba(236,72,153,0.25)"
                        : "rgba(56,189,248,0.25)"
                    }`,
                  }}
                >
                  {profile.gender === "female" ? "♀" : "♂"} {profile.gender}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Meta row */}
        <div
          className="flex items-center gap-5 mt-4 pt-4 text-xs flex-wrap"
          style={{ borderTop: "1px solid var(--card-border)", color: "var(--card-muted)" }}
        >
          {memberSince && (
            <span>📅 Member since: <strong style={{ color: "var(--card-text)" }}>{memberSince}</strong></span>
          )}
        </div>
      </div>

      {/* ── Personal information ──────────────────────────────────────────── */}
      <div className="dk-card">
        <SectionHeading icon={Users} label="Personal Information" color="text-blue-400" />
        <div>
          <InfoRow label="Full Name"     value={displayName || profile.name} />
          <InfoRow label="Username"      value={`@${profile.username}`} />
          <InfoRow label="Email"         value={profile.email ?? undefined} />
          <InfoRow label="Gender"        value={profile.gender ? profile.gender.charAt(0).toUpperCase() + profile.gender.slice(1) : undefined} />
          {profile.phone && (
            <div
              className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-0 py-3"
              style={{ borderBottom: "1px solid var(--card-border)" }}
            >
              <span className="text-xs font-semibold uppercase tracking-wider sm:w-40 shrink-0" style={{ color: "var(--card-muted)" }}>
                Phone
              </span>
              <a
                href={`tel:${profile.phone}`}
                className="inline-flex items-center gap-1.5 text-sm font-medium transition-colors"
                style={{ color: "#34d399" }}
                onMouseEnter={e => ((e.currentTarget as HTMLAnchorElement).style.color = "#6ee7b7")}
                onMouseLeave={e => ((e.currentTarget as HTMLAnchorElement).style.color = "#34d399")}
              >
                <Phone className="w-3.5 h-3.5" />
                {profile.phone}
              </a>
            </div>
          )}
        </div>
        <p
          className="text-xs mt-4 px-3 py-2.5 rounded-lg"
          style={{
            background: "rgba(234,179,8,0.08)",
            color:      "#fbbf24",
            border:     "1px solid rgba(234,179,8,0.20)",
          }}
        >
          ℹ️ Contact your school administrator to update personal information.
        </p>
      </div>

      {/* ── Academic & role information ───────────────────────────────────── */}
      <div className="dk-card">
        <SectionHeading icon={BookOpen} label="Academic & Role" color="text-emerald-400" />
        <div>
          <InfoRow label="Teacher Type"  value={typeLabel ?? undefined} />
          <InfoRow label="Qualification" value={profile.qualification ?? undefined} />
          <InfoRow label="Department"    value={profile.department ?? undefined} />
          {profile.homeroom_class_name && (
            <InfoRow
              label="Homeroom Class"
              value={`${profile.homeroom_class_name} — Section ${profile.homeroom_section}`}
            />
          )}
        </div>
      </div>

      {/* ── Security ─────────────────────────────────────────────────────── */}
      <div className="dk-card">
        <SectionHeading icon={ShieldCheck} label="Password & Security" color="text-violet-400" />

        {/* Feedback banner */}
        {pwMsg && (
          <div
            className="mb-5 flex items-center gap-2 text-sm px-4 py-3 rounded-xl"
            style={{
              background: pwMsg.type === "success" ? "rgba(16,185,129,0.10)" : "rgba(239,68,68,0.10)",
              border:     `1px solid ${pwMsg.type === "success" ? "rgba(16,185,129,0.30)" : "rgba(239,68,68,0.30)"}`,
              color:      pwMsg.type === "success" ? "#6ee7b7" : "#fca5a5",
            }}
          >
            <span>{pwMsg.type === "success" ? "✅" : "⚠️"}</span>
            <span>{pwMsg.text}</span>
          </div>
        )}

        <form ref={pwFormRef} onSubmit={handlePasswordSave} className="space-y-4" autoComplete="new-password">

          {/* Current password */}
          <div>
            <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--card-text)" }}>
              Current Password <span className="text-red-400">*</span>
            </label>
            <div className="relative">
              <input
                type={showCurrent ? "text" : "password"}
                className="input-field pr-11"
                placeholder="Enter your current password"
                value={currentPw}
                onChange={e => setCurrentPw(e.target.value)}
                autoComplete="current-password"
              />
              <button type="button" tabIndex={-1}
                onClick={() => setShowCurrent(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 transition-colors"
                style={{ color: "var(--card-muted)" }}
              >
                <EyeIcon visible={showCurrent} />
              </button>
            </div>
          </div>

          {/* New password */}
          <div>
            <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--card-text)" }}>
              New Password <span className="text-red-400">*</span>
            </label>
            <div className="relative">
              <input
                type={showNew ? "text" : "password"}
                className="input-field pr-11"
                placeholder="Choose a new password"
                value={newPw}
                onChange={e => setNewPw(e.target.value)}
                autoComplete="new-password"
                minLength={6}
              />
              <button type="button" tabIndex={-1}
                onClick={() => setShowNew(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 transition-colors"
                style={{ color: "var(--card-muted)" }}
              >
                <EyeIcon visible={showNew} />
              </button>
            </div>

            {/* Strength meter */}
            {newPw && (
              <div className="mt-2 space-y-1">
                <div className="flex gap-1 h-1.5">
                  {[1, 2, 3, 4].map(n => (
                    <div
                      key={n}
                      className={`flex-1 rounded-full transition-all ${strength.score >= n ? strength.color : ""}`}
                      style={strength.score < n ? { background: "var(--card-border)" } : {}}
                    />
                  ))}
                </div>
                <p className="text-xs" style={{ color: "var(--card-muted)" }}>{strength.label}</p>
              </div>
            )}
            <p className="text-xs mt-1" style={{ color: "var(--card-muted)" }}>Minimum 6 characters</p>
          </div>

          {/* Confirm password */}
          <div>
            <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--card-text)" }}>
              Confirm New Password <span className="text-red-400">*</span>
            </label>
            <div className="relative">
              <input
                type={showConfirm ? "text" : "password"}
                className={`input-field pr-11 ${
                  confirmPw && newPw !== confirmPw ? "border-red-400 ring-1 ring-red-400" :
                  confirmPw && newPw === confirmPw ? "border-emerald-400 ring-1 ring-emerald-400" : ""
                }`}
                placeholder="Re-enter your new password"
                value={confirmPw}
                onChange={e => setConfirmPw(e.target.value)}
                autoComplete="new-password"
              />
              <button type="button" tabIndex={-1}
                onClick={() => setShowConfirm(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 transition-colors"
                style={{ color: "var(--card-muted)" }}
              >
                <EyeIcon visible={showConfirm} />
              </button>
            </div>
            {confirmPw && newPw !== confirmPw && (
              <p className="text-xs mt-1 text-red-400">Passwords do not match</p>
            )}
            {confirmPw && newPw === confirmPw && (
              <p className="text-xs mt-1 text-emerald-400">✓ Passwords match</p>
            )}
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              className="btn-primary"
              disabled={pwSaving || (!!confirmPw && newPw !== confirmPw)}
            >
              {pwSaving ? "Updating…" : "Update Password"}
            </button>
          </div>
        </form>
      </div>

    </div>
  );
}
