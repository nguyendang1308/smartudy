import type { Config } from "tailwindcss";

// Design tokens live in app/globals.css (:root) as the source of truth.
// Here we MAP those same CSS variables onto Tailwind's theme so they can be
// used as utilities (text-brand, bg-surface, rounded-xl, ...). Values are
// references to the CSS vars — never duplicated/changed here.
const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        "primary-300": "var(--primary-300)",
        "primary-400": "var(--primary-400)",
        "primary-500": "var(--primary-500)",
        "primary-600": "var(--primary-600)",
        "primary-700": "var(--primary-700)",
        "primary-900": "var(--primary-900)",
        "accent-500": "var(--accent-500)",
        "accent-700": "var(--accent-700)",
        "xp-500": "var(--xp-500)",
        "streak-500": "var(--streak-500)",
        "streak-400": "var(--streak-400)",
        gold: "var(--gold)",
        pink: "var(--pink)",
        cyan: "var(--cyan)",
        "bg-0": "var(--bg-0)",
        "bg-1": "var(--bg-1)",
        "bg-2": "var(--bg-2)",
        surface: "var(--surface)",
        "surface-2": "var(--surface-2)",
        border: "var(--border)",
        "border-2": "var(--border-2)",
        text: "var(--text)",
        "text-muted": "var(--text-muted)",
        "text-faint": "var(--text-faint)",
        brand: "var(--brand)",
        accent: "var(--accent)",
      },
      fontFamily: {
        heading: ["var(--font-heading)"],
        body: ["var(--font-body)"],
        numeric: ["var(--font-numeric)"],
        sans: ["var(--font-body)"],
      },
      fontSize: {
        display: "var(--fs-display)",
        h1: "var(--fs-h1)",
        h2: "var(--fs-h2)",
        h3: "var(--fs-h3)",
        "body-lg": "var(--fs-body-lg)",
        body: "var(--fs-body)",
        cap: "var(--fs-cap)",
      },
      spacing: {
        "3": "var(--sp-3)",
        "4": "var(--sp-4)",
        "5": "var(--sp-5)",
        "6": "var(--sp-6)",
        "8": "var(--sp-8)",
        "10": "var(--sp-10)",
        "16": "var(--sp-16)",
        "20": "var(--sp-20)",
      },
      borderRadius: {
        sm: "var(--r-sm)",
        md: "var(--r-md)",
        lg: "var(--r-lg)",
        xl: "var(--r-xl)",
        pill: "var(--r-pill)",
      },
      maxWidth: {
        container: "var(--max)",
      },
      backgroundImage: {
        neon: "var(--neon)",
      },
      transitionTimingFunction: {
        "ease-out-soft": "var(--ease-out)",
        spring: "var(--ease-spring)",
      },
    },
  },
  plugins: [],
};

export default config;
