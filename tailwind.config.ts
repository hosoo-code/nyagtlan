import type { Config } from "tailwindcss";

// Palette: one restrained ink-blue accent, cool-tinted neutrals.
// Overriding slate/blue re-skins every page without touching call sites.
const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"]
      },
      colors: {
        navy: "#0f1b33",
        ink: "#14203a",
        muted: "#5b6a82",
        line: "#e3e8f1",
        brand: "#1f4fd8",
        slate: {
          50: "#f6f8fc", 100: "#eef2f8", 200: "#e0e6f0", 300: "#c8d1e0", 400: "#8d9ab2",
          500: "#5b6a82", 600: "#46546b", 700: "#344159", 800: "#1e2a42", 900: "#14203a"
        },
        blue: {
          50: "#eef3ff", 100: "#dde7ff", 200: "#bfd0fb", 300: "#93aff5", 400: "#5f86ea",
          500: "#3b67df", 600: "#1f4fd8", 700: "#1a40b0", 800: "#183688", 900: "#162e6b"
        }
      },
      borderRadius: { xl: "0.625rem", "2xl": "0.75rem", "3xl": "1rem" },
      boxShadow: {
        panel: "0 1px 2px rgba(20, 32, 58, 0.04), 0 4px 14px -6px rgba(20, 32, 58, 0.08)",
        pop: "0 2px 4px rgba(20, 32, 58, 0.06), 0 16px 40px -12px rgba(20, 32, 58, 0.18)"
      }
    }
  },
  plugins: []
};
export default config;
