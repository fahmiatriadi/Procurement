import { pgTable, serial, integer, text, unique } from "drizzle-orm/pg-core";

export const vendorNumberSequencesTable = pgTable("vendor_number_sequences", {
  id: serial("id").primaryKey(),
  scopeKey: text("scope_key").notNull(),
  year: integer("year").notNull(),
  lastNumber: integer("last_number").notNull().default(0),
}, (t) => ({
  uniqScopeYear: unique("uniq_vendor_seq_scope_year").on(t.scopeKey, t.year),
}));

export type VendorNumberSequence = typeof vendorNumberSequencesTable.$inferSelect;
