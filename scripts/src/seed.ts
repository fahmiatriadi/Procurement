import bcrypt from "bcrypt";
import { db, tenantsTable, rolesTable, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

async function seed() {
  console.log("Seeding database...");

  const roles = [
    { name: "Superadmin", slug: "superadmin", description: "System superadmin with full access across all tenants" },
    { name: "Admin", slug: "admin", description: "Tenant admin with full access within their tenant" },
    { name: "GA", slug: "ga", description: "General Affairs - creates and manages procurement documents" },
  ];

  for (const role of roles) {
    const existing = await db.select().from(rolesTable).where(eq(rolesTable.slug, role.slug)).limit(1);
    if (existing.length === 0) {
      await db.insert(rolesTable).values(role);
      console.log(`Created role: ${role.name}`);
    } else {
      console.log(`Role exists: ${role.name}`);
    }
  }

  const existingTenant = await db
    .select()
    .from(tenantsTable)
    .where(eq(tenantsTable.code, "GESM"))
    .limit(1);

  let tenantId: number;
  if (existingTenant.length === 0) {
    const [tenant] = await db
      .insert(tenantsTable)
      .values({
        name: "PT Gemilang Sukses Mandiri",
        code: "GESM",
        email: "info@gesm.co.id",
        phone: "+62-21-1234567",
        address: "Jl. Contoh No. 1, Jakarta Pusat 10220",
        defaultBranchCode: "JKT",
        isActive: true,
      })
      .returning();
    tenantId = tenant.id;
    console.log(`Created tenant: ${tenant.name} (id=${tenant.id})`);
  } else {
    tenantId = existingTenant[0].id;
    console.log(`Tenant exists: GESM (id=${tenantId})`);
  }

  const allRoles = await db.select().from(rolesTable);
  const superadminRole = allRoles.find((r) => r.slug === "superadmin")!;
  const adminRole = allRoles.find((r) => r.slug === "admin")!;
  const gaRole = allRoles.find((r) => r.slug === "ga")!;

  const users = [
    {
      email: "superadmin@system.com",
      name: "System Superadmin",
      password: "password123",
      roleId: superadminRole.id,
      tenantId: null as number | null,
    },
    {
      email: "admin@gsmtenant.com",
      name: "Admin GSM",
      password: "password123",
      roleId: adminRole.id,
      tenantId,
    },
    {
      email: "ga@gsmtenant.com",
      name: "GA GSM",
      password: "password123",
      roleId: gaRole.id,
      tenantId,
    },
  ];

  for (const u of users) {
    const existing = await db.select().from(usersTable).where(eq(usersTable.email, u.email)).limit(1);
    if (existing.length === 0) {
      const passwordHash = await bcrypt.hash(u.password, 12);
      await db.insert(usersTable).values({
        name: u.name,
        email: u.email,
        passwordHash,
        isActive: true,
        roleId: u.roleId,
        tenantId: u.tenantId,
      });
      console.log(`Created user: ${u.email}`);
    } else {
      if (u.tenantId && !existing[0].tenantId) {
        await db.update(usersTable).set({ tenantId: u.tenantId }).where(eq(usersTable.email, u.email));
        console.log(`Updated tenant for user: ${u.email}`);
      } else {
        console.log(`User exists: ${u.email}`);
      }
    }
  }

  console.log("Seeding complete!");
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
