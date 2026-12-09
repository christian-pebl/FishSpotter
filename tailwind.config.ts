import type { Config } from "tailwindcss";

export default {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // PEBL brand teal scale. 500 is the on-dark accent; 600 is the on-light "primary".
        teal: {
          50: "#DEF2F1", // light-teal brand surface
          100: "#DEF2F1",
          400: "#59c8c3", // hover-on-dark
          500: "#3AAFA9", // accent / on-dark button bg
          600: "#2B7A78", // primary / on-light text
          700: "#1F5F5D", // primary-strong / eyebrow
          // Brighter teal for hover states. Named, not numbered: #2b9d97 sits
          // between teal-500 and teal-600 in luminance, so "800" was a footgun
          // (an 800 lighter than 600). Use hover:text-teal-hover / hover:bg-teal-hover.
          hover: "#2b9d97",
        },
        // PEBL navy scale. 900 is the brand foreground; 800 is the immersive modal surface.
        navy: {
          // Light->dark navy ramp tuned to the brand foreground (#17252A) and
          // its translucent equivalents (navy-900/<alpha>). Added 2 Jun 2026:
          // the /admin pages referenced 50-700 but only 800/900 existed, so
          // admin text + borders had been rendering with default colour.
          50: "#F2F4F4",
          100: "#E6E9EA",
          200: "#D2D8D9",
          300: "#B3BCBD",
          400: "#8B9698",
          500: "#6B7779",
          600: "#4F5C5F", // muted body text on light, ~ navy-900/72
          700: "#36464A",
          800: "#0F1D22", // modal
          900: "#17252A", // foreground / dark surface
        },
        // The Certified Fish Spotter seal (src/components/profile/CertificateSeal.tsx).
        // Gold lettering and stitching on the navy seal, and the slightly
        // lighter seabed band inside it. Gold on navy-900 is a light-on-dark
        // pair that does not lean on hue, so it holds up for colourblind readers.
        certificate: {
          gold: "#E8C872",
          seabed: "#23363C",
        },
        surface: {
          DEFAULT: "#FFFFFF",
          muted: "#eef9f8", // distinct from teal.50 by design; consolidation deferred to Sprint 5
        },
        danger: {
          DEFAULT: "#c83a3a",
          onDark: "#fda4a4",
        },
        warn: {
          DEFAULT: "#d97706",
          onDark: "#fbd38d",
        },
        // Q4-D2: verdict-pill tokens for the reveal Correct/Wrong/Pending
        // pills (solid bg + dark "ink" text). Values mirror the emerald-400
        // / rose-400 / amber-300 + *-950 pairs they replace, now named by
        // meaning so the pill colours can't drift apart across components.
        correct: {
          DEFAULT: "#34d399", // emerald-400
          ink: "#022c22", // emerald-950
        },
        incorrect: {
          DEFAULT: "#fb7185", // rose-400
          ink: "#4c0519", // rose-950
        },
        pending: {
          DEFAULT: "#fcd34d", // amber-300
          ink: "#451a03", // amber-950
        },
        // Wave 0 (T-26): calm on-brand "notice" token for the verify-email
        // banner. Dark teal, NOT amber, so an optional prompt reads as info,
        // not a warning. (Muted-text tokens land in the Wave 6 contrast sweep.)
        notice: {
          DEFAULT: "#2B7A78",
          ink: "#FFFFFF",
        },
      },
      borderRadius: {
        card: "24px",
        modal: "16px",
      },
      boxShadow: {
        panel: "0 8px 22px rgba(0,0,0,0.45), 0 0 0 3px rgba(58,175,169,0.18)",
        card: "0 18px 40px rgba(23,37,42,0.08)",
        chip: "0 1px 2px rgba(23,37,42,0.06)",
        glow: "0 0 6px rgba(58,175,169,0.6)",
        "glow-strong": "0 0 18px rgba(58,175,169,0.7)",
        menu: "0 10px 36px rgba(0,0,0,0.55)",
        drawer: "8px 0 30px rgba(0,0,0,0.5)",
      },
      fontFamily: {
        brand: ["var(--font-heading)", "sans-serif"],
        // "FS Arrow" covers two arrow characters only (see globals.css); all
        // other text falls through to Roboto.
        body: ['"FS Arrow"', "var(--font-body)", "sans-serif"],
        display: ["var(--font-display)", "var(--font-heading)", "sans-serif"],
      },
      letterSpacing: {
        eyebrow: "0.18em",
      },
      fontSize: {
        display: ["3rem", { lineHeight: "1.1", fontWeight: "700", letterSpacing: "-0.02em" }],
        h1: ["2.25rem", { lineHeight: "1.15", fontWeight: "700" }],
        h2: ["1.75rem", { lineHeight: "1.2", fontWeight: "700" }],
        h3: ["1.375rem", { lineHeight: "1.3", fontWeight: "600" }],
        eyebrow: ["0.75rem", { lineHeight: "1", letterSpacing: "0.18em", fontWeight: "700" }],
      },
    },
  },
  plugins: [],
} satisfies Config;
