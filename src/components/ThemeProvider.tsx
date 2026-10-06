"use client";

import { createContext, useContext, useEffect, useState } from "react";

type Theme = "light" | "dark";

interface ThemeContextValue {
  theme:      Theme;
  toggleTheme: () => void;
  isLoaded:   boolean;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme:       "light",
  toggleTheme: () => {},
  isLoaded:    false,
});

export function useTheme() {
  return useContext(ThemeContext);
}

export default function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>("light");
  const [isLoaded, setIsLoaded] = useState(false);

  // Prevent hydration mismatch by only accessing browser APIs after mount
  useEffect(() => {
    let savedTheme: Theme | null = null;
    let systemPreference: Theme = "light";
    
    try {
      // Safely access localStorage
      savedTheme = localStorage.getItem("sms-theme") as Theme | null;
      
      // Safely check system preference
      if (typeof window !== "undefined" && window.matchMedia) {
        systemPreference = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
      }
    } catch (error) {
      console.warn("Theme detection error:", error);
    }
    
    const preferred = savedTheme ?? systemPreference;
    setTheme(preferred);
    applyTheme(preferred);
    setIsLoaded(true);
  }, []);

  function applyTheme(t: Theme) {
    if (typeof document === "undefined") return;
    
    const root = document.documentElement;
    if (t === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }

  function toggleTheme() {
    const next: Theme = theme === "light" ? "dark" : "light";
    setTheme(next);
    applyTheme(next);
    
    try {
      localStorage.setItem("sms-theme", next);
    } catch (error) {
      console.warn("Failed to save theme preference:", error);
    }
  }

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, isLoaded }}>
      {children}
    </ThemeContext.Provider>
  );
}
