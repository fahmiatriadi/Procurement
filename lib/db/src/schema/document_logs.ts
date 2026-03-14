import { pgTable, serial, integer, text, timestamp, jsonb } from "drizzle-orm/pg-core";
import { procurementDocumentsTable } from "./procurement_documents";
import { documentRevisionsTable } from "./document_revisions";
import { usersTable } from "./users";

export const documentLogsTable = pgTable("document_logs", {
  id: serial("id").primaryKey(),
  documentId: integer("document_id").notNull().references(() => procurementDocumentsTable.id, { onDelete: "cascade" }),
  revisionId: integer("revision_id").references(() => documentRevisionsTable.id, { onDelete: "set null" }),
  actionType: text("action_type").notNull(),
  oldStatus: text("old_status"),
  newStatus: text("new_status"),
  actorId: integer("actor_id").references(() => usersTable.id, { onDelete: "set null" }),
  note: text("note"),
  metadataJson: jsonb("metadata_json"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type DocumentLog = typeof documentLogsTable.$inferSelect;
