import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { DomainError } from "@/core/engine/errors";
import { requireUser } from "@/server/auth/session";
import { getClosingRoom } from "@/server/services/transactions";

/** Per-request cached closing-room loader (shared by layout and tab pages). */
export const loadRoom = cache(async (id: string) => {
  const user = await requireUser();
  try {
    return { user, room: await getClosingRoom(user.id, id) };
  } catch (e) {
    // Another tenant's transaction is indistinguishable from a missing one.
    if (e instanceof DomainError && e.code === "NOT_FOUND") notFound();
    throw e;
  }
});
