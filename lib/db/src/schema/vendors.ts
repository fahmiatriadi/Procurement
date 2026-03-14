import { pgTable, serial, integer, text, boolean, timestamp, unique } from "drizzle-orm/pg-core";
import { tenantsTable } from "./tenants";
import { usersTable } from "./users";

export const vendorsTable = pgTable("vendors", {
  id: serial("id").primaryKey(),
  tenantId: integer("tenant_id").references(() => tenantsTable.id, { onDelete: "cascade" }),
  vendorCode: text("vendor_code").notNull().unique(),
  vendorName: text("vendor_name").notNull(),
  vendorType: text("vendor_type"),
  category: text("category"),
  address: text("address"),
  city: text("city"),
  province: text("province"),
  country: text("country").default("Indonesia"),
  npwp: text("npwp"),
  email: text("email"),
  phone: text("phone"),
  picName: text("pic_name"),
  paymentTerms: text("payment_terms"),
  currency: text("currency").default("IDR"),
  bankAccount: text("bank_account"),
  accountName: text("account_name"),
  accountNumber: text("account_number"),
  bankName: text("bank_name"),
  notes: text("notes"),
  isGlobal: boolean("is_global").notNull().default(false),
  isActive: boolean("is_active").notNull().default(true),
  createdBy: integer("created_by").references(() => usersTable.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type Vendor = typeof vendorsTable.$inferSelect;
export type InsertVendor = typeof vendorsTable.$inferInsert;
