import "server-only";
import { createClient } from "@supabase/supabase-js";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "../env";
import { signToken } from "../auth/tokens";

/**
 * Private document storage. Files are never public: access is granted only
 * through short-lived, single-object URLs issued after an authorization check.
 */
export interface DocumentStorage {
  put(objectPath: string, bytes: Uint8Array, contentType: string): Promise<void>;
  get(objectPath: string): Promise<Uint8Array>;
  /** A URL valid for `ttlSeconds` granting access to exactly one object. */
  createAccessUrl(objectPath: string, opts: { ttlSeconds: number; fileName: string; userId: string; versionId: string }): Promise<string>;
}

export const ACCESS_URL_TTL_SECONDS = 60;
const SAFE_PATH = /^tx\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|png|jpg)$/;

export function assertSafeObjectPath(p: string) {
  if (!SAFE_PATH.test(p)) throw new Error("invalid storage object path");
}

class LocalDiskStorage implements DocumentStorage {
  constructor(private root: string) {}
  private resolve(p: string) {
    assertSafeObjectPath(p);
    const full = path.resolve(this.root, p);
    if (!full.startsWith(path.resolve(this.root) + path.sep)) throw new Error("path traversal");
    return full;
  }
  async put(p: string, bytes: Uint8Array) {
    const full = this.resolve(p);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, bytes, { mode: 0o600, flag: "wx" });
  }
  async get(p: string) {
    return new Uint8Array(await readFile(this.resolve(p)));
  }
  async createAccessUrl(p: string, opts: { ttlSeconds: number; fileName: string; userId: string; versionId: string }) {
    assertSafeObjectPath(p);
    const token = await signToken(env().SESSION_SECRET, "document-access",
      { p, uid: opts.userId, vid: opts.versionId, fn: opts.fileName }, opts.ttlSeconds);
    return `/api/documents/access?token=${encodeURIComponent(token)}`;
  }
}

class SupabaseStorage implements DocumentStorage {
  private client = createClient(env().NEXT_PUBLIC_SUPABASE_URL!, env().SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  private bucket = env().STORAGE_BUCKET;
  async put(p: string, bytes: Uint8Array, contentType: string) {
    assertSafeObjectPath(p);
    const { error } = await this.client.storage.from(this.bucket).upload(p, bytes, { contentType, upsert: false });
    if (error) throw new Error(`storage upload failed: ${error.message}`);
  }
  async get(p: string) {
    assertSafeObjectPath(p);
    const { data, error } = await this.client.storage.from(this.bucket).download(p);
    if (error || !data) throw new Error("storage download failed");
    return new Uint8Array(await data.arrayBuffer());
  }
  async createAccessUrl(p: string, opts: { ttlSeconds: number; fileName: string }) {
    assertSafeObjectPath(p);
    const { data, error } = await this.client.storage.from(this.bucket).createSignedUrl(p, opts.ttlSeconds, { download: opts.fileName });
    if (error || !data) throw new Error("could not create signed URL");
    return data.signedUrl;
  }
}

let instance: DocumentStorage | undefined;
export function storage(): DocumentStorage {
  if (!instance) {
    const e = env();
    instance = e.STORAGE_MODE === "supabase" ? new SupabaseStorage() : new LocalDiskStorage(path.resolve(process.cwd(), e.LOCAL_STORAGE_DIR));
  }
  return instance;
}

/** Upload validation: size, MIME allowlist and magic-byte sniffing. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const SIGNATURES: { mime: string; ext: "pdf" | "png" | "jpg"; magic: number[] }[] = [
  { mime: "application/pdf", ext: "pdf", magic: [0x25, 0x50, 0x44, 0x46, 0x2d] },
  { mime: "image/png", ext: "png", magic: [0x89, 0x50, 0x4e, 0x47] },
  { mime: "image/jpeg", ext: "jpg", magic: [0xff, 0xd8, 0xff] },
];

export function sniffFile(bytes: Uint8Array, declaredMime: string): { mime: string; ext: "pdf" | "png" | "jpg" } | null {
  const sig = SIGNATURES.find((s) => s.magic.every((b, i) => bytes[i] === b));
  if (!sig) return null;
  if (declaredMime && declaredMime !== sig.mime && declaredMime !== "application/octet-stream") return null;
  return { mime: sig.mime, ext: sig.ext };
}
