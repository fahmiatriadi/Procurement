import { pgTable, serial, integer, text, timestamp, numeric, boolean } from "drizzle-orm/pg-core";
import { usersTable } from "./users";
import { procurementDocumentsTable } from "./procurement_documents";

export const documentRealizationsTable = pgTable("document_realizations", {
  id: serial("id").primaryKey(),
  documentId: integer("document_id").notNull().references(() => procurementDocumentsTable.id, { onDelete: "cascade" }),
  realizationDate: timestamp("realization_date").notNull(),
  amount: numeric("amount", { precision: 18, scale: 2 }).notNull().default("0"),
  referenceNo: text("reference_no"),
  notes: text("notes"),
  attachmentPath: text("attachment_path"),
  createdBy: integer("created_by").references(() => usersTable.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const documentExpensesTable = pgTable("document_expenses", {
  id: serial("id").primaryKey(),
  documentId: integer("document_id").notNull().references(() => procurementDocumentsTable.id, { onDelete: "cascade" }),
  expenseDate: timestamp("expense_date").notNull(),
  expenseType: text("expense_type"),
  description: text("description"),
  amount: numeric("amount", { precision: 18, scale: 2 }).notNull().default("0"),
  isAdditional: boolean("is_additional").notNull().default(false),
  attachmentPath: text("attachment_path"),
  createdBy: integer("created_by").references(() => usersTable.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type DocumentRealization = typeof documentRealizationsTable.$inferSelect;
export type DocumentExpense = typeof documentExpensesTable.$inferSelect;
