"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/app/action-form";
import { Input, Label } from "@/components/ui/input";
import { loginAction } from "../actions";

export function LoginForm({ personas, demoPassword, next = "/app" }: { personas: { email: string; name: string; role: string }[]; demoPassword?: string; next?: string }) {
  const [state, action] = useActionState(loginAction, null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  return (
    <>
      <form action={action} className="mt-8 space-y-4">
        <input type="hidden" name="next" value={next} />
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input id="password" name="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {state && !state.ok && <p role="alert" className="text-sm text-claret-600">{state.error}</p>}
        {state?.ok && <p role="status" className="text-sm text-sage-500">{state.message}</p>}
        <SubmitButton className="w-full" size="lg">Sign in</SubmitButton>
      </form>
      {personas.length > 0 && (
        <div className="mt-8 rounded-lg border bg-card p-4">
          <p className="eyebrow">Demo personas · fictional</p>
          <p className="mt-1 text-xs text-muted-foreground">Select a persona to prefill. Password: <code className="rounded bg-muted px-1">{demoPassword}</code></p>
          <ul className="mt-3 divide-y">
            {personas.map((p) => (
              <li key={p.email}>
                <button type="button" className="flex w-full flex-col items-start py-2 text-left hover:text-gold-700"
                  onClick={() => { setEmail(p.email); setPassword(demoPassword ?? ""); }} data-persona={p.email}>
                  <span className="text-sm font-medium text-navy-900">{p.name}</span>
                  <span className="text-xs text-muted-foreground">{p.role}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
