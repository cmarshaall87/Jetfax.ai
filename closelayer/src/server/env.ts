import "server-only";
import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().url(),
  AUTH_MODE: z.enum(["local", "supabase"]).default("local"),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
  STORAGE_MODE: z.enum(["local", "supabase"]).default("local"),
  LOCAL_STORAGE_DIR: z.string().default(".local/storage"),
  STORAGE_BUCKET: z.string().default("transaction-documents"),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().optional().or(z.literal("")),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  INTEGRATIONS_MODE: z.literal("mock").default("mock"),
  PARTNER_WEBHOOK_SECRET: z.string().min(32),
  DEMO_MODE: z.enum(["true", "false"]).default("false"),
  NODE_ENV: z.string().default("development"),
}).superRefine((e, ctx) => {
  if ((e.AUTH_MODE === "supabase" || e.STORAGE_MODE === "supabase") && (!e.NEXT_PUBLIC_SUPABASE_URL || !e.NEXT_PUBLIC_SUPABASE_ANON_KEY)) {
    ctx.addIssue({ code: "custom", message: "Supabase mode requires NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY" });
  }
  if (e.STORAGE_MODE === "supabase" && !e.SUPABASE_SERVICE_ROLE_KEY) {
    ctx.addIssue({ code: "custom", message: "STORAGE_MODE=supabase requires SUPABASE_SERVICE_ROLE_KEY (server-only)" });
  }
});

export type Env = z.infer<typeof schema>;
let cached: Env | undefined;

/** Validated server environment. Parsed lazily so builds do not need secrets. */
export function env(): Env {
  if (!cached) {
    const parsed = schema.safeParse(process.env);
    if (!parsed.success) {
      throw new Error(`Invalid server environment: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
    }
    cached = parsed.data;
  }
  return cached;
}

export const isProduction = () => process.env.NODE_ENV === "production";
