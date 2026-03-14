import { db, auditLogsTable } from "@workspace/db";
import type { AuthUser } from "./auth.js";

export async function logAudit(
  caller: AuthUser,
  action: string,
  entityType: string,
  entityId: number | null,
  description?: string,
) {
  try {
    await db.insert(auditLogsTable).values({
      tenantId: caller.tenantId ?? null,
      userId: caller.id,
      action,
      entityType,
      entityId: entityId ?? null,
      description: description ?? null,
    });
  } catch {
    // Never let audit logging crash the main request
  }
}
