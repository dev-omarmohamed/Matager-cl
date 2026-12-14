import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        canvas: "var(--color-canvas)",
        ivory: "var(--color-canvas)",
        surface: {
          DEFAULT: "var(--color-surface)",
          elevated: "var(--color-surface-elevated)",
          active: "var(--color-surface-hover)",
          glass: "var(--color-overlay-wash)",
        },
        brand: {
          blue: "var(--color-primary-light)",
          cobalt: "var(--color-primary)",
          deep: "var(--color-primary-dark)",
          sky: "var(--color-accent-blue-light)",
          glow: "var(--color-accent-blue-light)",
          brass: "var(--color-accent-brass)",
        },
        ink: {
          DEFAULT: "var(--color-text-primary)",
          primary: "var(--color-text-primary)",
          secondary: "var(--color-text-secondary)",
          muted: "var(--color-text-muted)",
          dim: "var(--color-text-dim)",
        },
        line: {
          subtle: "var(--color-border-subtle)",
          DEFAULT: "var(--color-border)",
          hairline: "var(--color-border-subtle)",
          prominent: "var(--color-border-hover)",
          strong: "var(--color-border-strong)",
        },
        status: {
          live: "var(--color-status-green)",
          alert: "var(--color-status-red)",
          warn: "var(--color-status-amber)",
          purple: "var(--color-status-purple)",
          blue: "var(--color-status-blue)",
          orange: "var(--color-status-orange)",
        },
        /* Theme-aware remap of the legacy Tailwind accent ramps.
           Components still reference the blue and indigo ramps widely; pointing
           them at cobalt tokens makes every one of them follow the new identity
           and the active light/dark theme without touching each file. */
        blue: {
          50: "var(--color-status-blue-bg)",
          100: "var(--color-status-blue-bg)",
          200: "var(--color-status-blue-border)",
          300: "var(--color-status-blue-border)",
          400: "var(--color-primary-light)",
          500: "var(--color-primary)",
          600: "var(--color-btn-primary-bg)",
          700: "var(--color-primary-dark)",
          800: "var(--color-primary-dark)",
          900: "var(--color-primary-dark)",
          950: "var(--color-status-blue-bg)",
        },
        indigo: {
          50: "var(--color-status-blue-bg)",
          100: "var(--color-status-blue-bg)",
          200: "var(--color-status-blue-border)",
          300: "var(--color-status-blue-border)",
          400: "var(--color-primary-light)",
          500: "var(--color-primary)",
          600: "var(--color-btn-primary-bg)",
          700: "var(--color-primary-dark)",
          800: "var(--color-primary-dark)",
          900: "var(--color-primary-dark)",
          950: "var(--color-status-blue-bg)",
        },
        sky: {
          50: "var(--color-status-blue-bg)",
          100: "var(--color-status-blue-bg)",
          200: "var(--color-status-blue-border)",
          300: "var(--color-accent-blue-light)",
          400: "var(--color-accent-blue-light)",
          500: "var(--color-primary-light)",
          600: "var(--color-primary)",
          700: "var(--color-primary-dark)",
          800: "var(--color-primary-dark)",
          900: "var(--color-primary-dark)",
          950: "var(--color-status-blue-bg)",
        },
      },
      borderRadius: {
        none: "0px",
        xs: "2px",
        sm: "4px",
        DEFAULT: "4px",
        md: "6px",
        lg: "8px",
        xl: "8px",
        "2xl": "10px",
        "3xl": "12px",
        pill: "var(--radius-pill)",
      },
      fontFamily: {
        sans: ["var(--font-ui)", "'Inter'", "system-ui", "sans-serif"],
        heading: ["var(--font-heading)", "'Plus Jakarta Sans'", "'Inter'", "system-ui", "sans-serif"],
        subtitle: ["var(--font-subtitle)", "'Inter'", "system-ui", "sans-serif"],
        ui: ["var(--font-ui)", "'Inter'", "system-ui", "sans-serif"],
        body: ["var(--font-body)", "'Inter'", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "'Plus Jakarta Sans'", "'Inter'", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "'JetBrains Mono'", "ui-monospace", "monospace"],
        josefin: ["var(--font-heading)", "'Plus Jakarta Sans'", "sans-serif"],
        "el-messiri": ["var(--font-el-messiri)", "'IBM Plex Sans Arabic'", "sans-serif"],
      },
      letterSpacing: {
        editorial: "-0.038em",
        tighter2: "-0.028em",
        micro: "0.08em",
      },
      boxShadow: {
        hairline: "var(--shadow-glass-card)",
        card: "var(--shadow-glass-card)",
        lift: "var(--shadow-card-hover)",
        pop: "var(--shadow-pop)",
        focus: "var(--shadow-focus)",
      },
      transitionTimingFunction: {
        spring: "var(--ease-spring)",
        expo: "var(--ease-expo)",
      },
      keyframes: {
        "pulse-subtle": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.5" },
        },
        marquee: {
          from: { transform: "translateX(0%)" },
          to: { transform: "translateX(-50%)" },
        },
        "fade-rise": {
          from: { opacity: "0", transform: "translateY(6px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "sheen": {
          from: { transform: "translateX(-120%)" },
          to: { transform: "translateX(220%)" },
        },
      },
      animation: {
        "pulse-subtle": "pulse-subtle 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        marquee: "marquee 28s linear infinite",
        "fade-rise": "fade-rise 320ms cubic-bezier(0.16, 1, 0.3, 1) both",
        sheen: "sheen 900ms cubic-bezier(0.16, 1, 0.3, 1) both",
      },
    },
  },
  plugins: [],
};

export default config;
