import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        navy: "#111A2E",
        ink: "#17233B",
        muted: "#64748B",
        line: "#E7ECF4",
        brand: "#2563EB"
      },
      boxShadow: {
        panel: "0 8px 30px rgba(24, 39, 75, 0.06)"
      }
    }
  },
  plugins: []
};
export default config;
