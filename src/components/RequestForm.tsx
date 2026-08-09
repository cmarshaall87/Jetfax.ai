"use client";

import { useState } from "react";

type Mode = "booking" | "offer";

export function RequestForm({
  mode,
  tail,
  suggestedAmount,
}: {
  mode: Mode;
  tail: string;
  suggestedAmount?: number | null;
}) {
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [result, setResult] = useState<{ message?: string; reference?: string; error?: string } | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("loading");
    const form = new FormData(e.currentTarget);
    const payload: Record<string, unknown> = {
      tail,
      name: form.get("name"),
      email: form.get("email"),
      phone: form.get("phone"),
      message: form.get("message"),
    };
    if (mode === "booking") {
      payload.route = form.get("route");
      payload.date = form.get("date");
      payload.passengers = form.get("passengers");
    } else {
      payload.amount = Number(String(form.get("amount") ?? "").replace(/[^0-9.]/g, ""));
    }

    try {
      const res = await fetch(mode === "booking" ? "/api/booking" : "/api/offer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setResult({ error: data.error ?? "Something went wrong." });
        setStatus("error");
        return;
      }
      setResult(data);
      setStatus("done");
    } catch {
      setResult({ error: "network_error" });
      setStatus("error");
    }
  }

  if (status === "done") {
    return (
      <div className="card border-emerald-400/30 bg-emerald-400/5">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-400/20 text-lg text-emerald-300">
            ✓
          </span>
          <div>
            <p className="font-semibold text-white">
              {mode === "booking" ? "Charter request sent" : "Offer submitted"}
            </p>
            {result?.reference && (
              <p className="text-xs text-slate-400">Reference {result.reference}</p>
            )}
          </div>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-slate-200">{result?.message}</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="card space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" name="name" required placeholder="Jane Aviator" />
        <Field label="Email" name="email" type="email" required placeholder="jane@example.com" />
        <Field label="Phone" name="phone" placeholder="(optional)" />
        {mode === "booking" ? (
          <Field label="Passengers" name="passengers" type="number" placeholder="4" />
        ) : (
          <Field
            label="Your offer (USD)"
            name="amount"
            required
            placeholder={suggestedAmount ? suggestedAmount.toLocaleString() : "5,000,000"}
          />
        )}
      </div>

      {mode === "booking" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Route" name="route" placeholder="KSDL → KTEB" />
          <Field label="Preferred date" name="date" type="date" />
        </div>
      )}

      <div>
        <label className="label mb-2 block">Message</label>
        <textarea
          name="message"
          rows={3}
          placeholder={mode === "booking" ? "Trip details, flexibility, catering…" : "Timeline, financing, inspection terms…"}
          className="input resize-none"
        />
      </div>

      {status === "error" && (
        <p className="rounded-lg border border-red-400/30 bg-red-400/10 px-3 py-2 text-sm text-red-300">
          Couldn&apos;t submit ({result?.error}). Please check your details and try again.
        </p>
      )}

      <button type="submit" disabled={status === "loading"} className="btn-gold w-full disabled:opacity-60">
        {status === "loading"
          ? "Sending…"
          : mode === "booking"
            ? "Send charter request"
            : "Submit direct offer"}
      </button>
      <p className="text-center text-xs text-slate-500">
        Goes straight to the operator/owner. No broker, no markup.
      </p>
    </form>
  );
}

function Field({
  label,
  name,
  type = "text",
  required,
  placeholder,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  placeholder?: string;
}) {
  return (
    <div>
      <label className="label mb-2 block">
        {label} {required && <span className="text-gold-400">*</span>}
      </label>
      <input name={name} type={type} required={required} placeholder={placeholder} className="input" />
    </div>
  );
}
