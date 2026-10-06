"use client";
import { useEffect, useRef, useState, useCallback } from "react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface AdminProfile {
  id: number;
  name: string;
  username: string;
  email: string | null;
  avatar_url: string | null;
  role: string;
  created_at: string;
}

// ─── Eye-icon toggle component ────────────────────────────────────────────────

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

// ─── Avatar section ───────────────────────────────────────────────────────────

function AvatarSection({
  profile,
  onAvatarChange,
}: {
  profile: AdminProfile | null;
  onAvatarChange: (url: string | null) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(profile?.avatar_url ?? null);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Sync preview when profile.avatar_url changes (e.g., after parent reload)
  useEffect(() => { setPreview(profile?.avatar_url ?? null); }, [profile?.avatar_url]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setSuccess("");

    // Validate client-side first
    if (!file.type.startsWith("image/")) {
      setError("Only image files are accepted (JPEG, PNG, WebP).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be under 5 MB.");
      return;
    }

    // Show live preview immediately
    const reader = new FileReader();
    reader.onload = (ev) => setPreview(ev.target?.result as string);
    reader.readAsDataURL(file);

    // Upload
    uploadFile(file);
  }

  async function uploadFile(file: File) {
    setUploading(true);
    setError("");

    try {
      const fd = new FormData();
      fd.append("avatar", file);

      const res = await fetch("/api/admin/profile/avatar", {
        method: "POST",
        body: fd,
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({ error: "Upload failed" }));
        console.error("[profile] avatar upload error:", data);
        setError(data.error || "Upload failed");
        setPreview(profile?.avatar_url ?? null);
        setUploading(false);
        return;
      }

      const data = await res.json();
      setPreview(data.avatar_url);
      onAvatarChange(data.avatar_url);
      setSuccess("Profile photo updated successfully!");
      setUploading(false);
      setTimeout(() => setSuccess(""), 3000);
    } catch (err) {
      console.error("[profile] avatar upload exception:", err);
      setError("Network error. Please try again.");
      setPreview(profile?.avatar_url ?? null);
      setUploading(false);
    }
  }

  async function handleRemove() {
    setRemoving(true);
    setError("");
    
    try {
      const res = await fetch("/api/admin/profile/avatar", { method: "DELETE" });
      
      if (!res.ok) { 
        setError("Failed to remove photo"); 
        setRemoving(false);
        return; 
      }
      
      setPreview(null);
      onAvatarChange(null);
      if (fileRef.current) fileRef.current.value = "";
      setSuccess("Profile photo removed successfully!");
      setRemoving(false);
      
      // Clear success message after 3 seconds
      setTimeout(() => setSuccess(""), 3000);
    } catch (err) {
      console.error("Remove error:", err);
      setError("Failed to remove photo");
      setRemoving(false);
    }
  }

  const initials = (profile?.name || "Admin")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  return (
    <div className="flex items-center gap-6">
      {/* Avatar circle */}
      <div className="relative shrink-0">
        <div className="w-24 h-24 rounded-full overflow-hidden bg-indigo-100 border-4 border-white shadow-md flex items-center justify-center">
          {preview ? (
            <img src={preview} alt="Profile photo" className="w-full h-full object-cover" />
          ) : (
            <span className="text-2xl font-bold text-indigo-700">{initials}</span>
          )}
        </div>
        {/* Upload overlay button */}
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          title="Change photo"
          className="absolute bottom-0 right-0 w-7 h-7 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full flex items-center justify-center shadow-md transition-colors disabled:opacity-60"
        >
          {uploading ? (
            <span className="text-xs animate-spin">↻</span>
          ) : (
            <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor">
              <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
            </svg>
          )}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={handleFileChange}
        />
      </div>

      {/* Info + actions */}
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-gray-900 truncate">{profile?.name || "Admin"}</p>
        <p className="text-sm text-secondary capitalize">{profile?.role || "admin"}</p>
        <div className="flex items-center gap-3 mt-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="text-xs px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md font-medium transition-colors disabled:opacity-60"
          >
            {uploading ? "Uploading…" : "Upload Photo"}
          </button>
          {preview && (
            <button
              type="button"
              onClick={handleRemove}
              disabled={removing}
              className="text-xs px-3 py-1.5 border border-red-200 text-red-600 hover:bg-red-50 rounded-md font-medium transition-colors disabled:opacity-60"
            >
              {removing ? "Removing…" : "Remove"}
            </button>
          )}
        </div>
        {success && (
          <div className="flex items-center gap-1.5 text-xs text-green-600 bg-green-50 border border-green-200 rounded-md px-2.5 py-1.5 mt-1.5">
            <span>✓</span>
            <span>{success}</span>
          </div>
        )}
        {error && (
          <div className="flex items-center gap-1.5 text-xs text-red-600 bg-red-50 border border-red-200 rounded-md px-2.5 py-1.5 mt-1.5">
            <span>⚠</span>
            <span>{error}</span>
          </div>
        )}
        {!error && !success && (
          <p className="text-xs text-gray-400 mt-1">JPEG, PNG or WebP · max 5 MB</p>
        )}
      </div>
    </div>
  );
}

// ─── Username availability hook ───────────────────────────────────────────────

type UsernameState = "idle" | "checking" | "available" | "taken" | "invalid";

function useUsernameCheck(currentId: number) {
  const [state,   setState]   = useState<UsernameState>("idle");
  const [message, setMessage] = useState("");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const check = useCallback(
    (val: string, originalUsername: string) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      const trimmed = val.trim().toLowerCase();
      if (!trimmed || trimmed === originalUsername) { setState("idle"); setMessage(""); return; }
      setState("checking");
      timerRef.current = setTimeout(async () => {
        try {
          const params = new URLSearchParams({ username: trimmed, exclude_id: String(currentId) });
          const res  = await fetch(`/api/admin/check-username?${params}`);
          const data = await res.json() as { available: boolean; error?: string };
          if (data.available) { setState("available"); setMessage("Username is available"); }
          else                { setState("taken");     setMessage(data.error || "Username is taken"); }
        } catch { setState("idle"); setMessage(""); }
      }, 450);
    },
    [currentId]
  );

  return { state, message, check };
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function ProfilePage() {
  const [profile,       setProfile]       = useState<AdminProfile | null>(null);
  const [loading,       setLoading]       = useState(true);

  // Edit mode toggle
  const [editMode,      setEditMode]      = useState(false);

  // Profile form state
  const [name,          setName]          = useState("");
  const [username,      setUsername]      = useState("");
  const [email,         setEmail]         = useState("");

  // Password form state
  const [currentPw,     setCurrentPw]     = useState("");
  const [newPw,         setNewPw]         = useState("");
  const [confirmPw,     setConfirmPw]     = useState("");
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw,     setShowNewPw]     = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  // Submission state
  const [profileSaving, setProfileSaving] = useState(false);
  const [pwSaving,      setPwSaving]      = useState(false);
  const [profileMsg,    setProfileMsg]    = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [pwMsg,         setPwMsg]         = useState<{ type: "success" | "error"; text: string } | null>(null);

  const { state: unState, message: unMessage, check: checkUsername } = useUsernameCheck(profile?.id ?? 0);

  // ── Toggle edit mode ───────────────────────────────────────────────────────
  function handleToggleEdit() {
    if (editMode) {
      // Cancel edit: reset form values to original profile
      if (profile) {
        setName(profile.name);
        setUsername(profile.username);
        setEmail(profile.email ?? "");
      }
    }
    setEditMode(!editMode);
  }

  // ── Load profile ─────────────────────────────────────────────────────────
  useEffect(() => {
    fetch("/api/admin/profile")
      .then((r) => r.json())
      .then((data: AdminProfile) => {
        setProfile(data);
        setName(data.name);
        setUsername(data.username);
        setEmail(data.email ?? "");
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  // ── Password strength ─────────────────────────────────────────────────────
  function pwStrength(pw: string): { score: number; label: string; color: string } {
    if (!pw) return { score: 0, label: "", color: "" };
    let score = 0;
    if (pw.length >= 8)               score++;
    if (/[A-Z]/.test(pw))             score++;
    if (/[0-9]/.test(pw))             score++;
    if (/[^A-Za-z0-9]/.test(pw))      score++;
    const map = [
      { label: "Too short", color: "bg-red-400" },
      { label: "Weak",      color: "bg-red-400" },
      { label: "Fair",      color: "bg-yellow-400" },
      { label: "Good",      color: "bg-blue-400" },
      { label: "Strong",    color: "bg-green-500" },
    ];
    return { score, ...map[score] };
  }
  const strength = pwStrength(newPw);

  // ── Save profile info ─────────────────────────────────────────────────────
  async function handleProfileSave(e: React.FormEvent) {
    e.preventDefault();
    setProfileMsg(null);
    if (!name.trim())     { setProfileMsg({ type: "error", text: "Full name is required" }); return; }
    if (!username.trim()) { setProfileMsg({ type: "error", text: "Username is required" }); return; }
    if (unState === "taken" || unState === "invalid") {
      setProfileMsg({ type: "error", text: unMessage || "Fix username before saving" });
      return;
    }

    setProfileSaving(true);
    const res = await fetch("/api/admin/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim(), username: username.trim(), email: email.trim() || null }),
    });
    setProfileSaving(false);

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setProfileMsg({ type: "error", text: data.error || "Failed to update profile" });
      return;
    }
    const data = await res.json();
    setProfile((prev) => prev ? { ...prev, name: data.name, username: data.username, email: data.email } : prev);
    setProfileMsg({ type: "success", text: "Profile updated successfully" });
    setEditMode(false); // Exit edit mode after successful save
    setTimeout(() => setProfileMsg(null), 4000);
  }

  // ── Save password ─────────────────────────────────────────────────────────
  async function handlePasswordSave(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    if (!currentPw) { setPwMsg({ type: "error", text: "Current password is required" }); return; }
    if (!newPw)     { setPwMsg({ type: "error", text: "New password is required" }); return; }
    if (newPw.length < 6) { setPwMsg({ type: "error", text: "New password must be at least 6 characters" }); return; }
    if (newPw !== confirmPw) { setPwMsg({ type: "error", text: "Passwords do not match" }); return; }

    setPwSaving(true);
    const res = await fetch("/api/admin/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        username: username.trim(),
        email: email.trim() || null,
        currentPassword: currentPw,
        newPassword: newPw,
        confirmPassword: confirmPw,
      }),
    });
    setPwSaving(false);

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setPwMsg({ type: "error", text: data.error || "Failed to update password" });
      return;
    }
    setCurrentPw(""); setNewPw(""); setConfirmPw("");
    setPwMsg({ type: "success", text: "Password changed successfully" });
    setTimeout(() => setPwMsg(null), 4000);
  }

  // ── Username border colour ────────────────────────────────────────────────
  const unBorder =
    unState === "available" ? "border-green-400 ring-1 ring-green-300" :
    unState === "taken" || unState === "invalid" ? "border-red-400 ring-1 ring-red-300" :
    "";

  // ── Loading skeleton ──────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="max-w-2xl mx-auto space-y-6 animate-pulse">
        <div className="h-8 bg-gray-200 rounded w-48" />
        <div className="card h-48 bg-gray-100" />
        <div className="card h-64 bg-gray-100" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="max-w-2xl mx-auto card text-center py-16 text-secondary">
        <div className="text-4xl mb-3">⚠️</div>
        <p className="font-medium">Could not load profile. Please refresh.</p>
      </div>
    );
  }

  const memberSince = new Date(profile?.created_at || new Date()).toLocaleDateString("en-US", {
    year: "numeric", month: "long", day: "numeric",
  });

  return (
    <div className="max-w-2xl mx-auto space-y-7">

      {/* ── Page header ─────────────────────────────────────────────────── */}
      <div>
        <h1 className="text-2xl font-bold">Profile Settings</h1>
        <p className="text-secondary text-sm mt-1">
          Manage your account information and security preferences
        </p>
      </div>

      {/* ── Avatar + identity card ───────────────────────────────────────── */}
      <div className="card">
        <AvatarSection
          profile={profile}
          onAvatarChange={(url) => setProfile((p) => p ? { ...p, avatar_url: url } : p)}
        />
        <div className="mt-4 pt-4 border-t text-xs text-gray-400 flex items-center gap-4">
          <span>📅 Member since: <strong className="text-gray-600">{memberSince}</strong></span>
        </div>
      </div>

      {/* ── Profile information form ─────────────────────────────────────── */}
      <div className="card">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-base">Profile Information</h2>
            <p className="text-secondary text-sm mt-0.5">Update your name, username, and contact email</p>
          </div>
          <button
            type="button"
            onClick={handleToggleEdit}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
              editMode
                ? "bg-surface hover:bg-accent text-surface-text border border-surface-border"
                : "bg-primary text-white hover:bg-primary/90"
            }`}
          >
            {editMode ? "Cancel" : "Edit Profile"}
          </button>
        </div>

        {profileMsg && (
          <div className={`mb-4 flex items-center gap-2 text-sm px-4 py-2.5 rounded-lg border ${
            profileMsg.type === "success"
              ? "bg-green-50 border-green-200 text-green-700"
              : "bg-red-50 border-red-200 text-red-700"
          }`}>
            <span>{profileMsg.type === "success" ? "✅" : "⚠️"}</span>
            <span>{profileMsg.text}</span>
          </div>
        )}

        <form onSubmit={handleProfileSave} className="space-y-4" autoComplete="off">
          {/* Full Name */}
          <div>
            <label className="block text-sm font-medium mb-1">
              Full Name <span className="text-red-500">*</span>
            </label>
            <input
              className="input-field"
              placeholder="Enter your full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              autoComplete="off"
              disabled={!editMode}
            />
          </div>

          {/* Username */}
          <div>
            <label className="block text-sm font-medium mb-1">
              Username <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <input
                className={`input-field pr-24 font-mono ${editMode ? unBorder : ""}`}
                placeholder="Enter username"
                value={username}
                onChange={(e) => {
                  const v = e.target.value.trim().toLowerCase();
                  setUsername(v);
                  checkUsername(v, profile?.username || "");
                }}
                required
                autoComplete="off"
                minLength={3}
                maxLength={30}
                disabled={!editMode}
              />
              {/* Inline status badge */}
              {editMode && unState !== "idle" && (
                <span className={`absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium px-2 py-0.5 rounded-full ${
                  unState === "checking"  ? "bg-gray-100 text-gray-500" :
                  unState === "available" ? "bg-green-100 text-green-700" :
                  "bg-red-100 text-red-700"
                }`}>
                  {unState === "checking" ? "…" : unState === "available" ? "✓ Available" : "✗ Taken"}
                </span>
              )}
            </div>
            {editMode && unState !== "idle" && unMessage && (
              <p className={`text-xs mt-1 ${
                unState === "available" ? "text-green-600" : "text-red-600"
              }`}>{unMessage}</p>
            )}
            <p className="text-xs text-gray-400 mt-0.5">3–30 characters · letters, numbers, underscores</p>
          </div>

          {/* Email */}
          <div>
            <label className="block text-sm font-medium mb-1">
              Email Address
              <span className="text-gray-400 font-normal text-xs ml-1">(optional)</span>
            </label>
            <input
              type="email"
              className="input-field"
              placeholder="Enter your email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="off"
              disabled={!editMode}
            />
          </div>

          {editMode && (
            <div className="flex justify-end pt-1">
              <button
                type="submit"
                className="btn-primary"
                disabled={profileSaving || unState === "taken" || unState === "invalid"}
              >
                {profileSaving ? "Saving…" : "Save Changes"}
              </button>
            </div>
          )}
        </form>
      </div>

      {/* ── Password security form ───────────────────────────────────────── */}
      <div className="card">
        <div className="mb-5">
          <h2 className="font-bold text-base">Password & Security</h2>
          <p className="text-secondary text-sm mt-0.5">Change your login password</p>
        </div>

        {pwMsg && (
          <div className={`mb-4 flex items-center gap-2 text-sm px-4 py-2.5 rounded-lg border ${
            pwMsg.type === "success"
              ? "bg-green-50 border-green-200 text-green-700"
              : "bg-red-50 border-red-200 text-red-700"
          }`}>
            <span>{pwMsg.type === "success" ? "✅" : "⚠️"}</span>
            <span>{pwMsg.text}</span>
          </div>
        )}

        <form onSubmit={handlePasswordSave} className="space-y-4" autoComplete="new-password">
          {/* Current password */}
          <div>
            <label className="block text-sm font-medium mb-1">
              Current Password <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <input
                type={showCurrentPw ? "text" : "password"}
                className="input-field pr-11"
                placeholder="Enter current password"
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                autoComplete="current-password"
              />
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setShowCurrentPw((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
              >
                <EyeIcon visible={showCurrentPw} />
              </button>
            </div>
          </div>

          {/* New password */}
          <div>
            <label className="block text-sm font-medium mb-1">
              New Password <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <input
                type={showNewPw ? "text" : "password"}
                className="input-field pr-11"
                placeholder="Enter new password"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                autoComplete="new-password"
                minLength={6}
              />
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setShowNewPw((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
              >
                <EyeIcon visible={showNewPw} />
              </button>
            </div>
            {/* Strength meter */}
            {newPw && (
              <div className="mt-2 space-y-1">
                <div className="flex gap-1 h-1.5">
                  {[1, 2, 3, 4].map((n) => (
                    <div
                      key={n}
                      className={`flex-1 rounded-full transition-all ${
                        strength.score >= n ? strength.color : "bg-gray-200"
                      }`}
                    />
                  ))}
                </div>
                <p className="text-xs text-gray-500">{strength.label}</p>
              </div>
            )}
            <p className="text-xs text-gray-400 mt-1">Minimum 6 characters</p>
          </div>

          {/* Confirm password */}
          <div>
            <label className="block text-sm font-medium mb-1">
              Confirm New Password <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <input
                type={showConfirmPw ? "text" : "password"}
                className={`input-field pr-11 ${
                  confirmPw && newPw !== confirmPw
                    ? "border-red-400 ring-1 ring-red-300"
                    : confirmPw && newPw === confirmPw
                    ? "border-green-400 ring-1 ring-green-300"
                    : ""
                }`}
                placeholder="Re-enter new password"
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                autoComplete="new-password"
              />
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setShowConfirmPw((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
              >
                <EyeIcon visible={showConfirmPw} />
              </button>
            </div>
            {confirmPw && newPw !== confirmPw && (
              <p className="text-xs text-red-500 mt-1">Passwords do not match</p>
            )}
            {confirmPw && newPw === confirmPw && (
              <p className="text-xs text-green-600 mt-1">✓ Passwords match</p>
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

      {/* ── Danger zone ──────────────────────────────────────────────────── */}
      <div className="card border border-red-100">
        <h2 className="font-bold text-base text-red-700 mb-1">Account Info</h2>
        <p className="text-secondary text-sm mb-3">
          Your account is protected by the system. Contact a super-admin to delete or transfer ownership.
        </p>
        <div className="flex items-center gap-3 text-sm">
          <span className="inline-flex items-center gap-1.5 bg-indigo-50 text-indigo-700 border border-indigo-200 px-3 py-1.5 rounded-full font-medium">
            🛡️ Role: Admin
          </span>
          <span className="text-gray-400 text-xs">Member since {memberSince}</span>
        </div>
      </div>

    </div>
  );
}
