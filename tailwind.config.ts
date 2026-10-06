import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        primary:   "#059669", // emerald-600
        secondary: "#64748b",
        // Expose CSS vars as Tailwind color tokens so
        // bg-surface / text-surface-muted etc. auto-switch with dark class
        surface: {
          DEFAULT: "var(--card-bg)",
          border:  "var(--card-border)",
          text:    "var(--card-text)",
          muted:   "var(--card-muted)",
        },
      },
    },
  },
  plugins: [],
};
export default config;
