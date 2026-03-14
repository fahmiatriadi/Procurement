import { pgTable, serial, integer, text, boolean, timestamp, numeric, unique } from "drizzle-orm/pg-core";
import { tenantsTable } from "./tenants";
import { usersTable } from "./users";
import { vendorsTable } from "./vendors";

export const documentSequencesTable = pgTable(
  "document_sequences",
  {
    id: serial("id").primaryKey(),
    tenantId: integer("tenant_id").notNull().references(() => tenantsTable.id, { onDelete: "cascade" }),
    documentType: text("document_type").notNull(),
    year: integer("year").notNull(),
    counter: integer("counter").notNull().default(0),
  },
  (t) => [unique("doc_seq_unique").on(t.tenantId, t.documentType, t.year)],
);

export const DOCUMENT_STATUSES = [
  "draft",
  "submitted",
  "revision_requested",
  "revised",
  "approved",
  "rejected",
  "in_progress",
  "partially_realized",
  "fully_realized",
  "closed",
  "cancelled",
] as const;

export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export const procurementDocumentsTable = pgTable("procurement_documents", {
  id: serial("id").primaryKey(),
  tenantId: integer("tenant_id").notNull().references(() => tenantsTable.id, { onDelete: "cascade" }),
  documentType: text("document_type").notNull(),
  documentNo: text("document_no").notNull().unique(),
  issueDate: timestamp("issue_date").notNull().defaultNow(),
  vendorId: integer("vendor_id").references(() => vendorsTable.id, { onDelete: "set null" }),
  requesterDepartment: text("requester_department"),
  requesterName: text("requester_name"),
  branchCode: text("branch_code"),
  subject: text("subject").notNull(),
  currency: text("currency").notNull().default("IDR"),
  paymentTerms: text("payment_terms"),
  notes: text("notes"),
  status: text("status").notNull().default("draft"),
  totalBeforeTax: numeric("total_before_tax", { precision: 18, scale: 2 }).notNull().default("0"),
  totalPpn: numeric("total_ppn", { precision: 18, scale: 2 }).notNull().default("0"),
  totalPph: numeric("total_pph", { precision: 18, scale: 2 }).notNull().default("0"),
  grandTotal: numeric("grand_total", { precision: 18, scale: 2 }).notNull().default("0"),
  netPayable: numeric("net_payable", { precision: 18, scale: 2 }).notNull().default("0"),
  createdBy: integer("created_by").references(() => usersTable.id, { onDelete: "set null" }),
  submittedAt: timestamp("submitted_at"),
  approvedBy: integer("approved_by").references(() => usersTable.id, { onDelete: "set null" }),
  approvedAt: timestamp("approved_at"),
  currentRevisionNo: integer("current_revision_no").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const documentItemsTable = pgTable("document_items", {
  id: serial("id").primaryKey(),
  documentId: integer("document_id").notNull().references(() => procurementDocumentsTable.id, { onDelete: "cascade" }),
  itemNo: integer("item_no").notNull(),
  itemType: text("item_type"),
  description: text("description").notNull(),
  specification: text("specification"),
  qty: numeric("qty", { precision: 18, scale: 4 }).notNull().default("1"),
  unit: text("unit"),
  unitPrice: numeric("unit_price", { precision: 18, scale: 2 }).notNull().default("0"),
  subtotal: numeric("subtotal", { precision: 18, scale: 2 }).notNull().default("0"),
  ppnApplicable: boolean("ppn_applicable").notNull().default(false),
  ppnRate: numeric("ppn_rate", { precision: 6, scale: 2 }).notNull().default("11"),
  ppnAmount: numeric("ppn_amount", { precision: 18, scale: 2 }).notNull().default("0"),
  pphApplicable: boolean("pph_applicable").notNull().default(false),
  pphType: text("pph_type"),
  pphRate: numeric("pph_rate", { precision: 6, scale: 2 }).notNull().default("0"),
  pphAmount: numeric("pph_amount", { precision: 18, scale: 2 }).notNull().default("0"),
  totalAfterTax: numeric("total_after_tax", { precision: 18, scale: 2 }).notNull().default("0"),
  notes: text("notes"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type ProcurementDocument = typeof procurementDocumentsTable.$inferSelect;
export type DocumentItem = typeof documentItemsTable.$inferSelect;
export type DocumentSequence = typeof documentSequencesTable.$inferSelect;
