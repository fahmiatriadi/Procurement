import { Router } from "express";
import { db, tenantsTable, usersTable, rolesTable } from "@workspace/db";
import { eq, count, and } from "drizzle-orm";
import { requireAuth } from "../lib/auth.js";

const router = Router();

router.use(requireAuth);

router.get("/stats", async (req, res) => {
  const caller = req.user!;
  const isSuperadmin = caller.roleSlug === "superadmin";

  if (isSuperadmin) {
    const [totalTenantsResult] = await db.select({ count: count() }).from(tenantsTable);
    const [activeTenantsResult] = await db
      .select({ count: count() })
      .from(tenantsTable)
      .where(eq(tenantsTable.isActive, true));
    const [totalUsersResult] = await db.select({ count: count() }).from(usersTable);
    const [activeUsersResult] = await db
      .select({ count: count() })
      .from(usersTable)
      .where(eq(usersTable.isActive, true));

    const adminRole = await db.select().from(rolesTable).where(eq(rolesTable.slug, "admin")).limit(1);
    const gaRole = await db.select().from(rolesTable).where(eq(rolesTable.slug, "ga")).limit(1);

    const [adminCount] = adminRole[0]
      ? await db.select({ count: count() }).from(usersTable).where(eq(usersTable.roleId, adminRole[0].id))
      : [{ count: 0 }];
    const [gaCount] = gaRole[0]
      ? await db.select({ count: count() }).from(usersTable).where(eq(usersTable.roleId, gaRole[0].id))
      : [{ count: 0 }];

    res.json({
      totalTenants: Number(totalTenantsResult?.count ?? 0),
      activeTenants: Number(activeTenantsResult?.count ?? 0),
      totalUsers: Number(totalUsersResult?.count ?? 0),
      activeUsers: Number(activeUsersResult?.count ?? 0),
      totalAdmins: Number(adminCount?.count ?? 0),
      totalGA: Number(gaCount?.count ?? 0),
    });
  } else {
    const tenantId = caller.tenantId;

    const [totalUsersResult] = tenantId
      ? await db.select({ count: count() }).from(usersTable).where(eq(usersTable.tenantId, tenantId))
      : [{ count: 0 }];
    const [activeUsersResult] = tenantId
      ? await db
          .select({ count: count() })
          .from(usersTable)
          .where(and(eq(usersTable.tenantId, tenantId), eq(usersTable.isActive, true)))
      : [{ count: 0 }];

    const adminRole = await db.select().from(rolesTable).where(eq(rolesTable.slug, "admin")).limit(1);
    const gaRole = await db.select().from(rolesTable).where(eq(rolesTable.slug, "ga")).limit(1);

    const [adminCount] = tenantId && adminRole[0]
      ? await db
          .select({ count: count() })
          .from(usersTable)
          .where(and(eq(usersTable.tenantId, tenantId), eq(usersTable.roleId, adminRole[0].id)))
      : [{ count: 0 }];

    const [gaCount] = tenantId && gaRole[0]
      ? await db
          .select({ count: count() })
          .from(usersTable)
          .where(and(eq(usersTable.tenantId, tenantId), eq(usersTable.roleId, gaRole[0].id)))
      : [{ count: 0 }];

    res.json({
      totalTenants: 1,
      activeTenants: 1,
      totalUsers: Number(totalUsersResult?.count ?? 0),
      activeUsers: Number(activeUsersResult?.count ?? 0),
      totalAdmins: Number(adminCount?.count ?? 0),
      totalGA: Number(gaCount?.count ?? 0),
    });
  }
});

export default router;
