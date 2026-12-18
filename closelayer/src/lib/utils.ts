import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short", year: "numeric" }) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });
}

export function formatDateTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-GB", { timeZone: "UTC", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) + " UTC";
}

const ACRONYMS: Record<string, string> = { Kyb: "KYB", Kyc: "KYC", Pep: "PEP", Fx: "FX", Ubo: "UBO", Vin: "VIN", Imo: "IMO" };

export function humanize(s: string) {
  return s.replace(/[_.]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\b[A-Z][a-z]{1,2}\b/g, (w) => ACRONYMS[w] ?? w);
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
