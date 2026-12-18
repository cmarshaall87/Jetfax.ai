import { execFileSync } from "node:child_process";
import path from "node:path";

export default function globalSetup() {
  const url = new URL(process.env.DATABASE_URL!);
  if (!url.pathname.endsWith("_e2e")) throw new Error("E2E tests only run against a *_e2e database");
  execFileSync(process.execPath, [path.resolve("scripts/db.mjs"), "reset"], { env: process.env, stdio: "inherit" });
}
