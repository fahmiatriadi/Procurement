import { pgTable, serial, integer, text, timestamp } from "drizzle-orm/pg-core";
import { tenantsTable } from "./tenants";
import { usersTable } from "./users";

export const sheetsExportLogsTable = pgTable("sheets_export_logs", {
  id: serial("id").primaryKey(),
  tenantId: integer("tenant_id").references(() => tenantsTable.id, { onDelete: "set null" }),
  triggeredBy: integer("triggered_by").references(() => usersTable.id, { onDelete: "set null" }),
  module: text("module").notNull(),
  rowCount: integer("row_count").notNull().default(0),
  spreadsheetId: text("spreadsheet_id"),
  spreadsheetUrl: text("spreadsheet_url"),
  status: text("status").notNull().default("success"),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type SheetsExportLog = typeof sheetsExportLogsTable.$inferSelect;
