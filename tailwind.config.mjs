/** @type {import('tailwindcss').Config} */
// ESM import instead of require() — this is an .mjs file and newer Node
// versions refuse CJS require() here (ReferenceError at config load).
import tailwindcssAnimate from "tailwindcss-animate";

export default {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "var(--font-tajawal)",
          "var(--font-inter)",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "sans-serif",
        ],
        display: [
          "var(--font-tajawal)",
          "var(--font-inter)",
          "system-ui",
          "sans-serif",
        ],
      },
      colors: {
        // Primary: deep navy blue (trust, authority)
        brand: {
          50: "#eaf2fa",
          100: "#cfe0f2",
          200: "#a5c2e3",
          300: "#719ecf",
          400: "#477bb6",
          500: "#1f5d99",
          600: "#154b80",
          700: "#0f3b66",
          800: "#0a2a4a",
          900: "#061a2e",
          950: "#030d18",
        },
        // Accent: teal (modern, fresh, distinctive)
        accent: {
          50: "#e6f8f4",
          100: "#c2ede1",
          200: "#86dac4",
          300: "#4ec3a7",
          400: "#27a98c",
          500: "#1a8c73",
          600: "#13705c",
          700: "#10594a",
          800: "#0d463b",
          900: "#0a3830",
          950: "#051e1a",
        },
        ink: {
          50: "#f7f9fc",
          100: "#eef2f7",
          200: "#dbe3ed",
          300: "#b8c5d4",
          400: "#889aae",
          500: "#5e7388",
          600: "#475868",
          700: "#374553",
          800: "#1f2a36",
          900: "#0f1620",
          950: "#070b11",
        },
      },
      animation: {
        "fade-in": "fadeIn 0.6s ease-out forwards",
        "slide-up": "slideUp 0.6s ease-out forwards",
        "slide-up-delayed": "slideUp 0.6s ease-out 0.2s forwards",
        "slide-up-delayed-2": "slideUp 0.6s ease-out 0.4s forwards",
        float: "float 6s ease-in-out infinite",
        "float-delayed": "float 6s ease-in-out 2s infinite",
        "pulse-slow": "pulse 4s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "bounce-subtle": "bounceSubtle 2s ease-in-out infinite",
        "spin-slow": "spin 12s linear infinite",
        shimmer: "shimmer 2s linear infinite",
        "gradient-x": "gradientX 6s ease infinite",
        "scale-in": "scaleIn 0.5s ease-out forwards",
      },
      keyframes: {
        fadeIn: { "0%": { opacity: 0 }, "100%": { opacity: 1 } },
        slideUp: {
          "0%": { opacity: 0, transform: "translateY(24px)" },
          "100%": { opacity: 1, transform: "translateY(0)" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-12px)" },
        },
        bounceSubtle: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-6px)" },
        },
        scaleIn: {
          "0%": { opacity: 0, transform: "scale(0.9)" },
          "100%": { opacity: 1, transform: "scale(1)" },
        },
        gradientX: {
          "0%, 100%": { backgroundPosition: "0% 50%" },
          "50%": { backgroundPosition: "100% 50%" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
      backgroundImage: {
        "navy-gradient":
          "linear-gradient(135deg, #0a1d33 0%, #173e6b 50%, #2a9d8b 100%)",
        "navy-radial":
          "radial-gradient(ellipse 80% 60% at 50% 0%, rgba(42,157,139,0.18), transparent 60%), radial-gradient(ellipse 60% 40% at 80% 10%, rgba(31,79,134,0.18), transparent 60%), linear-gradient(to bottom, #f7f9fc, #ffffff)",
      },
    },
  },
  plugins: [tailwindcssAnimate],
};
