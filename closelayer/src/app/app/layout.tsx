import { Sidebar } from "@/components/app/sidebar";
import { SimulationBanner } from "@/components/app/simulation-banner";
import { getActorContext, PORTAL_LABEL, portalFor } from "@/server/services/context";
import { signOutAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getActorContext();
  const primary = ctx.memberships[0];
  const portal = PORTAL_LABEL[portalFor(primary)];
  return (
    <div className="min-h-screen bg-background">
      <div className="lg:pl-64">
        <div className="sticky top-0 z-20"><SimulationBanner /></div>
      </div>
      <Sidebar userName={ctx.user.fullName || ctx.user.email} orgName={primary?.orgName ?? "No organization"} portal={portal} signOut={signOutAction} />
      <main className="lg:pl-64">
        <div className="mx-auto max-w-[1360px] px-4 py-8 md:px-8 lg:px-10">{children}</div>
      </main>
    </div>
  );
}
