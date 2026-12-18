import { Link2, ShieldCheck } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn, formatDateTime, humanize } from "@/lib/utils";
import { verifyAuditAction } from "../../../actions";
import { loadRoom } from "../room";

function describe(payload: Record<string, unknown>): string {
  const keys = ["from", "to", "code", "kind", "party_role", "status", "reason", "version", "file_name", "plan", "pair", "provider_reference", "description", "epoch"];
  return keys.filter((k) => payload[k] !== undefined && payload[k] !== null).map((k) => `${humanize(k)}: ${String(payload[k])}`).join(" · ");
}

export default async function Audit({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { room } = await loadRoom(id);
  return (
    <Card>
      <CardHeader className="flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2"><ShieldCheck className="size-4 text-gold-500" /> Audit trail</CardTitle>
          <CardDescription>Append-only and hash-chained: each event commits to the previous one. Updates and deletes are rejected by the database. Showing the latest {room.audit.length} events.</CardDescription>
        </div>
        <ActionForm action={verifyAuditAction} compact><SubmitButton size="sm" variant="outline"><Link2 /> Verify hash chain</SubmitButton></ActionForm>
      </CardHeader>
      <CardContent>
        <ol className="relative ml-2 border-l border-gold-300/70">
          {room.audit.map((e) => (
            <li key={e.id} className="mb-5 ml-5" data-audit-action={e.action}>
              <span className={cn("absolute -left-[5px] mt-1.5 size-2.5 rounded-full border-2 border-card",
                e.actorKind === "partner" ? "bg-navy-600" : e.actorKind === "system" ? "bg-muted-foreground" : "bg-gold-500")} aria-hidden />
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium text-navy-900">{humanize(e.action)}</p>
                <Badge variant={e.actorKind === "user" ? "outline" : "info"}>{e.actorKind}</Badge>
                <span className="text-xs text-muted-foreground">#{e.seq} · {formatDateTime(e.createdAt)}</span>
              </div>
              <p className="text-xs text-muted-foreground">{e.actorName ?? (e.actorKind === "partner" ? "Partner adapter (simulated)" : "System")}{describe(e.payload) && ` — ${describe(e.payload)}`}</p>
              <p className="mt-0.5 font-mono text-[10px] text-muted-foreground/80" title={`hash ${e.hash}\nprev ${e.prevHash}`}>{e.hash.slice(0, 16)}… ← {e.prevHash.slice(0, 10)}…</p>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
