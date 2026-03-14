import { pgTable, serial, integer, text, timestamp, jsonb } from "drizzle-orm/pg-core";
import { procurementDocumentsTable } from "./procurement_documents";
import { usersTable } from "./users";

export const REVISION_STATUSES = ["draft", "submitted", "approved", "rejected"] as const;
export type RevisionStatus = (typeof REVISION_STATUSES)[number];

export const documentRevisionsTable = pgTable("document_revisions", {
  id: serial("id").primaryKey(),
  documentId: integer("document_id").notNull().references(() => procurementDocumentsTable.id, { onDelete: "cascade" }),
  revisionNo: integer("revision_no").notNull(),
  status: text("status").notNull().default("draft"),
  changeSummary: text("change_summary"),
  requestedBy: integer("requested_by").references(() => usersTable.id, { onDelete: "set null" }),
  submittedAt: timestamp("submitted_at"),
  reviewedBy: integer("reviewed_by").references(() => usersTable.id, { onDelete: "set null" }),
  reviewedAt: timestamp("reviewed_at"),
  reviewNote: text("review_note"),
  snapshotHeaderJson: jsonb("snapshot_header_json"),
  snapshotItemsJson: jsonb("snapshot_items_json"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type DocumentRevision = typeof documentRevisionsTable.$inferSelect;
