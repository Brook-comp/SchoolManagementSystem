import type { Metadata } from "next";
import "./globals.css";
import ThemeProvider from "@/components/ThemeProvider";

export const metadata: Metadata = {
  title: "School Management System",
  description: "Manage students, teachers, grades, and more",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    shortcut: "/favicon.svg",
    apple: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Prevent flash of wrong theme on load - defensive version */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function(){
                try {
                  if (typeof localStorage === 'undefined' || typeof window === 'undefined') return;
                  
                  var savedTheme = localStorage.getItem('sms-theme');
                  var systemDark = false;
                  
                  if (window.matchMedia && typeof window.matchMedia === 'function') {
                    try {
                      systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
                    } catch(e) {
                      systemDark = false;
                    }
                  }
                  
                  var preferredTheme = savedTheme || (systemDark ? 'dark' : 'light');
                  
                  if (preferredTheme === 'dark' && document.documentElement) {
                    document.documentElement.classList.add('dark');
                  }
                } catch(e) {
                  // Silent fail - better to have light theme than broken page
                  console.warn('Theme initialization error:', e);
                }
              })();
            `,
          }}
        />
      </head>
      <body>
        <ThemeProvider>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
