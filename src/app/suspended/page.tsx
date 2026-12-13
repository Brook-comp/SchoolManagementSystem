import Link from "next/link";
import { AlertTriangle } from "lucide-react";

export default function SuspendedPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[--page-bg] px-4">
      <div className="dk-card max-w-md w-full p-10 flex flex-col items-center text-center gap-6">
        <div className="w-16 h-16 rounded-2xl bg-red-500/10 flex items-center justify-center">
          <AlertTriangle className="w-8 h-8 text-red-500" />
        </div>

        <div>
          <h1 className="text-2xl font-bold mb-2" style={{ color: "var(--card-text)" }}>
            System Access Suspended
          </h1>
          <p className="text-sm leading-relaxed" style={{ color: "var(--card-muted, #6b7280)" }}>
            Access to this system has been temporarily suspended. This may be due
            to a license expiry or administrative action. Please contact your
            Super Administrator for assistance.
          </p>
        </div>

        <div className="w-full rounded-xl p-4 text-sm" style={{ backgroundColor: "var(--hover-bg)", border: "1px solid var(--card-border)" }}>
          <p className="font-semibold mb-1" style={{ color: "var(--card-text)" }}>Need help?</p>
          <p style={{ color: "var(--card-muted, #6b7280)" }}>
            Contact your Super Administrator to restore access or renew your license.
          </p>
        </div>

        <Link
          href="/login"
          className="text-sm font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
        >
          ← Back to Login
        </Link>
      </div>
    </div>
  );
}
