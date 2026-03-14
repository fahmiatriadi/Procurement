import { db, documentLogsTable } from "@workspace/db";

export async function logDocEvent(params: {
  documentId: number;
  revisionId?: number | null;
  actionType: string;
  oldStatus?: string | null;
  newStatus?: string | null;
  actorId?: number | null;
  note?: string | null;
  metadata?: Record<string, any> | null;
}) {
  try {
    await db.insert(documentLogsTable).values({
      documentId: params.documentId,
      revisionId: params.revisionId ?? null,
      actionType: params.actionType,
      oldStatus: params.oldStatus ?? null,
      newStatus: params.newStatus ?? null,
      actorId: params.actorId ?? null,
      note: params.note ?? null,
      metadataJson: params.metadata ?? null,
    });
  } catch {
    // Non-fatal — never let a logging failure crash the request
  }
}
