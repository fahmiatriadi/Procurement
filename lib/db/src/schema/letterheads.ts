import { pgTable, serial, integer, text, boolean, timestamp } from "drizzle-orm/pg-core";
import { tenantsTable } from "./tenants";

export const letterheadsTable = pgTable("letterheads", {
  id: serial("id").primaryKey(),
  tenantId: integer("tenant_id")
    .notNull()
    .references(() => tenantsTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  logoPath: text("logo_path"),
  headerText: text("header_text"),
  address: text("address"),
  phone: text("phone"),
  email: text("email"),
  npwp: text("npwp"),
  isDefault: boolean("is_default").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type Letterhead = typeof letterheadsTable.$inferSelect;
