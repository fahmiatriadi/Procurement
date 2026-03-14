import { pgTable, serial, integer, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { tenantsTable } from "./tenants";

export const tenantProfilesTable = pgTable(
  "tenant_profiles",
  {
    id: serial("id").primaryKey(),
    tenantId: integer("tenant_id")
      .notNull()
      .unique()
      .references(() => tenantsTable.id, { onDelete: "cascade" }),
    companyName: text("company_name").notNull(),
    legalCompanyName: text("legal_company_name"),
    logoPath: text("logo_path"),
    address: text("address"),
    city: text("city"),
    province: text("province"),
    country: text("country"),
    postalCode: text("postal_code"),
    phone: text("phone"),
    email: text("email"),
    website: text("website"),
    npwp: text("npwp"),
    npwpAddress: text("npwp_address"),
    defaultTermsConditions: text("default_terms_conditions"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("tenant_profiles_tenant_id_idx").on(t.tenantId)],
);

export type TenantProfile = typeof tenantProfilesTable.$inferSelect;
