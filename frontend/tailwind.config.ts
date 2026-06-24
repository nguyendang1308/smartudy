import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      // Design tokens (colors, spacing, etc.) will be added here later.
      fontFamily: {
        sans: ["var(--font-jakarta)", "system-ui", "sans-serif"],
        vietnam: ["var(--font-be-vietnam)", "system-ui", "sans-serif"],
        display: ["var(--font-space-grotesk)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
