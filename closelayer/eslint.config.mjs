import { FlatCompat } from "@eslint/eslintrc";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const privileged = {
  group: ["**/db/pool", "@/server/db/pool"],
  importNames: ["adminQuery"],
  message: "adminQuery bypasses RLS. Only auth bootstrap, partner/billing ingestion and the partner webhook may use it.",
};

const config = [
  { ignores: [".next/**", "node_modules/**", "test-results/**", "playwright-report/**", "next-env.d.ts", ".local/**", "scripts/**"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "no-restricted-imports": ["error", { patterns: [privileged] }],
    },
  },
  {
    // Allow-list for privileged access (each performs its own authorization first).
    files: [
      "src/server/auth/session.ts",
      "src/server/services/partner-ingestion.ts",
      "src/server/services/organizations.ts",
      "src/server/services/billing.ts",
      "src/server/services/fx.ts",
      "src/app/api/partners/**/route.ts",
      "tests/**",
    ],
    rules: { "no-restricted-imports": "off" },
  },
];

export default config;
