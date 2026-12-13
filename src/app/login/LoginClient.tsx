"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { GraduationCap, Eye, EyeOff, AlertCircle, ArrowLeft } from "lucide-react";

interface Props {
  schoolName: string;
  logoUrl: string | null;
  primaryColor: string;
  tagline: string;
}

export default function LoginClient({ schoolName, logoUrl, primaryColor, tagline }: Props) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Derive a light tint from the brand color for the background mesh
  function hexToRgb(hex: string) {
    const h = hex.replace("#", "");
    if (h.length !== 6) return "16,185,129";
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
    ].join(",");
  }
  const rgb = hexToRgb(primaryColor);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      
      // Handle non-JSON responses (like 500 errors returning HTML)
      let data;
      const contentType = res.headers.get("content-type");
      if (contentType && contentType.includes("application/json")) {
        data = await res.json();
      } else {
        // Server returned non-JSON (likely an error page)
        throw new Error("Server error. Please try again later.");
      }
      
      if (!res.ok) {
        setError(data.error || "Login failed. Please check your credentials.");
        return;
      }
      const role = data.user.role;
      if (role === "admin" || role === "super_admin") window.location.href = "/admin";
      else if (role === "teacher") window.location.href = "/teacher";
      else window.location.href = "/student";
    } catch (err) {
      setError(err instanceof Error ? err.message : "An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{
        background: `linear-gradient(135deg, rgba(${rgb},0.08) 0%, #ffffff 45%, rgba(${rgb},0.05) 100%)`,
      }}
    >
      {/* Top bar */}
      <header className="w-full px-6 py-4 flex items-center justify-between max-w-6xl mx-auto">
        <Link
          href="/landing"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-800 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to home
        </Link>
        <div className="flex items-center gap-2">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center overflow-hidden flex-shrink-0"
            style={{ backgroundColor: primaryColor }}
          >
            {logoUrl ? (
              <Image src={logoUrl} alt={schoolName} width={28} height={28} className="w-full h-full object-cover" unoptimized />
            ) : (
              <GraduationCap className="w-4 h-4 text-white" />
            )}
          </div>
          <span className="text-sm font-semibold text-gray-700">{schoolName}</span>
        </div>
      </header>

      {/* Centred login card */}
      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">

          {/* Decorative accent ring behind the logo */}
          <div className="flex flex-col items-center mb-8">
            <div
              className="relative mb-5"
              style={{ filter: `drop-shadow(0 4px 16px rgba(${rgb},0.25))` }}
            >
              {/* Outer ring */}
              <div
                className="w-20 h-20 rounded-2xl flex items-center justify-center overflow-hidden"
                style={{ backgroundColor: primaryColor }}
              >
                {logoUrl ? (
                  <Image
                    src={logoUrl}
                    alt={schoolName}
                    width={80}
                    height={80}
                    className="w-full h-full object-cover"
                    unoptimized
                  />
                ) : (
                  <GraduationCap className="w-10 h-10 text-white" />
                )}
              </div>
            </div>
            <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">
              {schoolName}
            </h1>
            {tagline ? (
              <p className="text-sm text-gray-500 mt-1 text-center max-w-xs">{tagline}</p>
            ) : (
              <p className="text-sm text-gray-500 mt-1">Sign in to your account</p>
            )}
          </div>

          {/* Card */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8">
            <p
              className="text-xs font-semibold uppercase tracking-widest mb-6"
              style={{ color: primaryColor }}
            >
              Portal Login
            </p>

            <form onSubmit={handleSubmit} className="space-y-5" autoComplete="off">
              {error && (
                <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Username */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Username
                </label>
                <input
                  type="text"
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 outline-none transition focus:border-transparent focus:ring-2"
                  style={{ "--tw-ring-color": primaryColor } as React.CSSProperties}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  placeholder="Enter your username"
                  autoComplete="off"
                  autoFocus
                  spellCheck={false}
                />
              </div>

              {/* Password */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 pr-11 text-sm text-gray-900 placeholder-gray-400 outline-none transition focus:border-transparent focus:ring-2"
                    style={{ "--tw-ring-color": primaryColor } as React.CSSProperties}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    placeholder="Enter your password"
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                    tabIndex={-1}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              {/* Submit */}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl text-white text-sm font-semibold shadow-sm transition-opacity disabled:opacity-60"
                style={{ backgroundColor: primaryColor }}
              >
                {loading ? "Signing in…" : "Sign In"}
              </button>
            </form>
          </div>

          {/* Footer note */}
          <p className="text-center text-xs text-gray-400 mt-6">
            For account assistance, contact your system administrator.
          </p>
        </div>
      </div>
    </div>
  );
}
