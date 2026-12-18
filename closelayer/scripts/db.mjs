#!/usr/bin/env node
// Database tooling for LOCAL development and CI.
//   node scripts/db.mjs reset    drop + recreate the local database, apply shim, migrations and seed
//   node scripts/db.mjs migrate  apply pending migrations (tracked in closelayer_meta.migrations)
//   node scripts/db.mjs seed     load the fictional demo data
// Against hosted Supabase use `supabase db push` for migrations (see README);
// `seed` works against Supabase when DATABASE_URL and storage settings point at it.
import pg from "pg";
import { readFile, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { seed, localDiskStorage } from "./seed.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function loadEnvFile() {
  for (const f of [".env.local", ".env"]) {
    try {
      const txt = await readFile(path.join(root, f), "utf8");
      for (const line of txt.split("\n")) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
        if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
      }
    } catch { /* optional */ }
  }
}

function dbUrl() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set (see .env.example)");
  return url;
}

async function withClient(url, fn) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try { return await fn(client); } finally { await client.end(); }
}

async function migrate(client, { shim }) {
  if (shim) await client.query(await readFile(path.join(root, "supabase/local/00_supabase_shim.sql"), "utf8"));
  await client.query("create schema if not exists closelayer_meta; create table if not exists closelayer_meta.migrations (name text primary key, applied_at timestamptz not null default now())");
  const files = (await readdir(path.join(root, "supabase/migrations"))).filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) {
    const done = await client.query("select 1 from closelayer_meta.migrations where name = $1", [f]);
    if (done.rowCount) continue;
    const sql = await readFile(path.join(root, "supabase/migrations", f), "utf8");
    await client.query("begin");
    try {
      await client.query(sql);
      await client.query("insert into closelayer_meta.migrations(name) values ($1)", [f]);
      await client.query("commit");
      console.log(`  applied ${f}`);
    } catch (e) {
      await client.query("rollback");
      throw new Error(`migration ${f} failed: ${e.message}`);
    }
  }
}

async function storageForSeed() {
  if ((process.env.STORAGE_MODE ?? "local") === "supabase") {
    const { createClient } = await import("@supabase/supabase-js");
    const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    const bucket = process.env.STORAGE_BUCKET ?? "transaction-documents";
    return {
      async put(p, bytes, contentType) {
        const { error } = await sb.storage.from(bucket).upload(p, bytes, { contentType, upsert: false });
        if (error) throw new Error(`storage upload failed: ${error.message}`);
      },
    };
  }
  const dir = path.resolve(root, process.env.LOCAL_STORAGE_DIR ?? ".local/storage");
  return localDiskStorage(dir);
}

async function runSeed(client) {
  await client.query("begin");
  try {
    await seed(client, { storage: await storageForSeed() });
    await client.query("commit");
    console.log("  seeded fictional demo data");
  } catch (e) {
    await client.query("rollback");
    throw e;
  }
}

async function reset() {
  const url = new URL(dbUrl());
  const dbName = url.pathname.replace(/^\//, "");
  if (!/^[a-z0-9_]+$/.test(dbName)) throw new Error("unexpected database name");
  if (!["localhost", "127.0.0.1", "::1"].includes(url.hostname) && process.env.ALLOW_REMOTE_RESET !== "true") {
    throw new Error("refusing to reset a non-local database (set ALLOW_REMOTE_RESET=true to override)");
  }
  const admin = new URL(url); admin.pathname = "/postgres";
  await withClient(admin.toString(), async (c) => {
    await c.query(`drop database if exists ${dbName} with (force)`);
    await c.query(`create database ${dbName}`);
  });
  if ((process.env.STORAGE_MODE ?? "local") === "local") {
    await rm(path.resolve(root, process.env.LOCAL_STORAGE_DIR ?? ".local/storage"), { recursive: true, force: true });
  }
  await withClient(url.toString(), async (c) => {
    await migrate(c, { shim: true });
    await runSeed(c);
  });
}

await loadEnvFile();
const cmd = process.argv[2];
try {
  if (cmd === "reset") await reset();
  else if (cmd === "migrate") await withClient(dbUrl(), (c) => migrate(c, { shim: process.env.APPLY_LOCAL_SHIM === "true" }));
  else if (cmd === "seed") await withClient(dbUrl(), runSeed);
  else { console.error("usage: node scripts/db.mjs <reset|migrate|seed>"); process.exit(2); }
  console.log(`db ${cmd}: ok`);
} catch (e) {
  console.error(`db ${cmd}: FAILED\n${e.stack ?? e}`);
  process.exit(1);
}
