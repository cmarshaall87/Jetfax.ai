"use client";

import { Button } from "@/components/ui/button";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
      <p className="eyebrow">Something went wrong</p>
      <h1 className="mt-2 text-2xl font-semibold text-navy-900">We could not load this view</h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">No changes were made. Try again, or return to the dashboard.</p>
      <Button className="mt-6" onClick={reset}>Try again</Button>
    </div>
  );
}
