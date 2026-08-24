import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        base: {
          950: "#05070A",
          900: "#080B14",
          850: "#0B101C",
          800: "#101522",
          700: "#151D2F",
          600: "#1E293B",
        },
        edge: { DEFAULT: "#1E293B", bright: "#2C3D57" },
        cy: { DEFAULT: "#06B6D4", dim: "#0E7490", soft: "#22D3EE" },
        vi: { DEFAULT: "#7C3AED", dim: "#5B21B6", soft: "#A78BFA" },
        el: { DEFAULT: "#38BDF8", hi: "#60A5FA" },
        txt: { hi: "#F8FAFC", mid: "#94A3B8", low: "#64748B" },
        ok: "#34D399",
        warn: "#FBBF24",
        err: "#F87171",
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', '"Cascadia Code"', 'Consolas', 'monospace'],
      },
      boxShadow: {
        glow: "0 0 26px -6px rgba(124, 58, 237, 0.35)",
        "glow-cy": "0 0 26px -6px rgba(6, 182, 212, 0.35)",
        panel: "0 12px 44px -14px rgba(0,0,0,0.65)",
      },
      animation: {
        "pulse-soft": "pulseSoft 2.4s ease-in-out infinite",
        shimmer: "shimmer 1.8s linear infinite",
        "dash-flow": "dashFlow 1.4s linear infinite",
        float: "float 7s ease-in-out infinite",
      },
      keyframes: {
        pulseSoft: { "0%,100%": { opacity: "1" }, "50%": { opacity: "0.55" } },
        shimmer: { "0%": { backgroundPosition: "-400px 0" }, "100%": { backgroundPosition: "400px 0" } },
        dashFlow: { to: { strokeDashoffset: "-16" } },
        float: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-10px)" } },
      },
    },
  },
  plugins: [],
};
export default config;
