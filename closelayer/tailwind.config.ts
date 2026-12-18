import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    container: { center: true, padding: "2rem", screens: { "2xl": "1440px" } },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: { DEFAULT: "hsl(var(--primary))", foreground: "hsl(var(--primary-foreground))" },
        secondary: { DEFAULT: "hsl(var(--secondary))", foreground: "hsl(var(--secondary-foreground))" },
        destructive: { DEFAULT: "hsl(var(--destructive))", foreground: "hsl(var(--destructive-foreground))" },
        muted: { DEFAULT: "hsl(var(--muted))", foreground: "hsl(var(--muted-foreground))" },
        accent: { DEFAULT: "hsl(var(--accent))", foreground: "hsl(var(--accent-foreground))" },
        card: { DEFAULT: "hsl(var(--card))", foreground: "hsl(var(--card-foreground))" },
        navy: { 950: "#060f1f", 900: "#0a1a33", 800: "#102544", 700: "#1a3358", 600: "#2a4a75", 100: "#e3e8f0" },
        ivory: { 50: "#fdfcf8", 100: "#f8f5ec", 200: "#efe9da", 300: "#e2d9c3" },
        gold: { 300: "#dcc79a", 400: "#c9ab6f", 500: "#b08d57", 600: "#94743f", 700: "#74592f" },
        sage: { 500: "#4f7a5f", 100: "#e4eee6" },
        claret: { 600: "#8e2f35", 100: "#f6e3e3" },
      },
      borderRadius: { lg: "var(--radius)", md: "calc(var(--radius) - 2px)", sm: "calc(var(--radius) - 4px)" },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        serif: ["var(--font-serif)", "ui-serif", "Georgia", "serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: { soft: "0 1px 2px rgba(10,26,51,0.04), 0 8px 24px -12px rgba(10,26,51,0.12)" },
    },
  },
  plugins: [animate],
} satisfies Config;
