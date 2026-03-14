import { pgTable, serial, integer, text, timestamp } from "drizzle-orm/pg-core";
import { usersTable } from "./users";
import { procurementDocumentsTable } from "./procurement_documents";

export const approvalLogsTable = pgTable("approval_logs", {
  id: serial("id").primaryKey(),
  documentId: integer("document_id").notNull().references(() => procurementDocumentsTable.id, { onDelete: "cascade" }),
  action: text("action").notNull(),
  actionBy: integer("action_by").references(() => usersTable.id, { onDelete: "set null" }),
  actionAt: timestamp("action_at").notNull().defaultNow(),
  note: text("note"),
  previousStatus: text("previous_status").notNull(),
  newStatus: text("new_status").notNull(),
});

export type ApprovalLog = typeof approvalLogsTable.$inferSelect;
