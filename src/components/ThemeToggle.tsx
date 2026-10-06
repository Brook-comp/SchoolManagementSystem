"use client";

import { Sun, Moon } from "lucide-react";
import { useTheme }  from "./ThemeProvider";

export default function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      className="w-9 h-9 flex items-center justify-center rounded-lg transition-colors"
      style={{ color: "var(--sidebar-muted)" }}
      onMouseEnter={e => (e.currentTarget.style.backgroundColor = "var(--hover-bg)")}
      onMouseLeave={e => (e.currentTarget.style.backgroundColor = "")}
    >
      {theme === "dark"
        ? <Sun  className="w-[18px] h-[18px]" />
        : <Moon className="w-[18px] h-[18px]" />
      }
    </button>
  );
}
