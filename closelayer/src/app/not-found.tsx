import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <p className="eyebrow">404</p>
      <h1 className="mt-2 text-3xl font-semibold text-navy-900">Not found</h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">This page does not exist, or you do not have access to it.</p>
      <Button asChild className="mt-6"><Link href="/app">Return to dashboard</Link></Button>
    </div>
  );
}
