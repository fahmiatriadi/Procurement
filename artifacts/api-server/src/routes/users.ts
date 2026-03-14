import { Router } from "express";
import bcrypt from "bcrypt";
import { db, usersTable, rolesTable, tenantsTable } from "@workspace/db";
import { eq, ilike, count, and } from "drizzle-orm";
import { requireAuth, requireRole } from "../lib/auth.js";
import {
  CreateUserBody,
  UpdateUserBody,
  ListUsersQueryParams,
  GetUserParams,
  UpdateUserParams,
  DeleteUserParams,
} from "@workspace/api-zod";

const router = Router();

function isUniqueViolation(err: any): boolean {
  return err?.code === "23505" || err?.cause?.code === "23505";
}

router.use(requireAuth);

function formatUser(user: any, role: any, tenant: any) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone ?? null,
    isActive: user.isActive,
    tenantId: user.tenantId ?? null,
    roleId: user.roleId,
    createdAt: user.createdAt instanceof Date ? user.createdAt.toISOString() : user.createdAt,
    updatedAt: user.updatedAt instanceof Date ? user.updatedAt.toISOString() : user.updatedAt,
    role: role
      ? {
          id: role.id,
          name: role.name,
          slug: role.slug,
          description: role.description ?? null,
        }
      : null,
    tenant: tenant
      ? {
          id: tenant.id,
          name: tenant.name,
          code: tenant.code,
          logo: tenant.logo ?? null,
          address: tenant.address ?? null,
          email: tenant.email ?? null,
          phone: tenant.phone ?? null,
          defaultBranchCode: tenant.defaultBranchCode ?? null,
          isActive: tenant.isActive,
          createdAt: tenant.createdAt instanceof Date ? tenant.createdAt.toISOString() : tenant.createdAt,
          updatedAt: tenant.updatedAt instanceof Date ? tenant.updatedAt.toISOString() : tenant.updatedAt,
        }
      : null,
  };
}

// GET /users — Superadmin and Admin only. GA cannot access user management.
router.get("/", requireRole("superadmin", "admin"), async (req, res) => {
  try {
    const query = ListUsersQueryParams.parse(req.query);
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const offset = (page - 1) * limit;

    const callerRole = req.user!.roleSlug;
    const callerTenantId = req.user!.tenantId;

    const conditions: any[] = [];

    if (callerRole === "admin") {
      if (callerTenantId === null) {
        res.json({ data: [], total: 0, page, limit });
        return;
      }
      // Admin can only see users within their own tenant
      conditions.push(eq(usersTable.tenantId, callerTenantId));
    }

    if (query.search) {
      conditions.push(ilike(usersTable.name, `%${query.search}%`));
    }
    // Superadmin may filter by tenantId; admin filter is already forced above
    if (query.tenantId !== undefined && callerRole === "superadmin") {
      conditions.push(eq(usersTable.tenantId, query.tenantId));
    }
    if (query.roleId !== undefined) {
      conditions.push(eq(usersTable.roleId, query.roleId));
    }
    if (query.isActive !== undefined) {
      conditions.push(eq(usersTable.isActive, query.isActive));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [rows, totalResult] = await Promise.all([
      db
        .select({
          user: usersTable,
          role: rolesTable,
          tenant: tenantsTable,
        })
        .from(usersTable)
        .innerJoin(rolesTable, eq(usersTable.roleId, rolesTable.id))
        .leftJoin(tenantsTable, eq(usersTable.tenantId, tenantsTable.id))
        .where(whereClause)
        .limit(limit)
        .offset(offset)
        .orderBy(usersTable.name),
      db.select({ count: count() }).from(usersTable).where(whereClause),
    ]);

    res.json({
      data: rows.map((r) => formatUser(r.user, r.role, r.tenant)),
      total: Number(totalResult[0]?.count ?? 0),
      page,
      limit,
    });
  } catch (err: any) {
    console.error(err);
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// POST /users — Superadmin and Admin only.
// Admin: forced to their own tenant, cannot assign Superadmin role.
router.post("/", requireRole("superadmin", "admin"), async (req, res) => {
  try {
    const body = CreateUserBody.parse(req.body);
    const caller = req.user!;

    // Resolve the target role to enforce role assignment restrictions
    const [targetRole] = await db.select().from(rolesTable).where(eq(rolesTable.id, body.roleId)).limit(1);
    if (!targetRole) {
      res.status(400).json({ error: "Bad Request", message: "Invalid role." });
      return;
    }

    if (caller.roleSlug === "admin") {
      // Admin cannot assign Superadmin role
      if (targetRole.slug === "superadmin") {
        res.status(403).json({ error: "Forbidden", message: "Admins cannot assign the Superadmin role." });
        return;
      }
      // Admin cannot create users in other tenants — force their own tenant
      if (caller.tenantId === null) {
        res.status(403).json({ error: "Forbidden", message: "No tenant associated with your account." });
        return;
      }
    }

    const tenantId = caller.roleSlug === "admin" ? caller.tenantId : (body.tenantId ?? null);

    const passwordHash = await bcrypt.hash(body.password, 12);

    const [user] = await db
      .insert(usersTable)
      .values({
        name: body.name,
        email: body.email,
        passwordHash,
        phone: body.phone ?? null,
        isActive: body.isActive ?? true,
        tenantId,
        roleId: body.roleId,
      })
      .returning();

    const [role] = await db.select().from(rolesTable).where(eq(rolesTable.id, user.roleId)).limit(1);
    let tenant = null;
    if (user.tenantId) {
      const [t] = await db.select().from(tenantsTable).where(eq(tenantsTable.id, user.tenantId)).limit(1);
      tenant = t ?? null;
    }

    res.status(201).json(formatUser(user, role, tenant));
  } catch (err: any) {
    if (isUniqueViolation(err)) {
      res.status(409).json({ error: "Conflict", message: "A user with this email already exists." });
      return;
    }
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// GET /users/:id — Superadmin and Admin only. Tenant isolation enforced.
router.get("/:id", requireRole("superadmin", "admin"), async (req, res) => {
  try {
    const { id } = GetUserParams.parse(req.params);
    const caller = req.user!;

    const [row] = await db
      .select({ user: usersTable, role: rolesTable, tenant: tenantsTable })
      .from(usersTable)
      .innerJoin(rolesTable, eq(usersTable.roleId, rolesTable.id))
      .leftJoin(tenantsTable, eq(usersTable.tenantId, tenantsTable.id))
      .where(eq(usersTable.id, id))
      .limit(1);

    if (!row) {
      res.status(404).json({ error: "Not Found", message: "User not found" });
      return;
    }

    // Admin can only access users within their own tenant
    if (caller.roleSlug === "admin" && row.user.tenantId !== caller.tenantId) {
      res.status(403).json({ error: "Forbidden", message: "Access to users outside your tenant is not allowed." });
      return;
    }

    res.json(formatUser(row.user, row.role, row.tenant));
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// PUT /users/:id — Superadmin and Admin only.
// Admin: cannot modify users outside their tenant, cannot assign/escalate to Superadmin.
router.put("/:id", requireRole("superadmin", "admin"), async (req, res) => {
  try {
    const { id } = UpdateUserParams.parse(req.params);
    const body = UpdateUserBody.parse(req.body);
    const caller = req.user!;

    const [existing] = await db
      .select({ user: usersTable, role: rolesTable })
      .from(usersTable)
      .innerJoin(rolesTable, eq(usersTable.roleId, rolesTable.id))
      .where(eq(usersTable.id, id))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: "Not Found" });
      return;
    }

    if (caller.roleSlug === "admin") {
      // Cannot touch users in a different tenant
      if (existing.user.tenantId !== caller.tenantId) {
        res.status(403).json({ error: "Forbidden", message: "Access to users outside your tenant is not allowed." });
        return;
      }
      // Cannot edit a Superadmin user
      if (existing.role.slug === "superadmin") {
        res.status(403).json({ error: "Forbidden", message: "Admins cannot modify Superadmin accounts." });
        return;
      }
      // Cannot promote a user to Superadmin
      if (body.roleId !== undefined) {
        const [targetRole] = await db.select().from(rolesTable).where(eq(rolesTable.id, body.roleId)).limit(1);
        if (targetRole?.slug === "superadmin") {
          res.status(403).json({ error: "Forbidden", message: "Admins cannot assign the Superadmin role." });
          return;
        }
      }
    }

    const updateData: Record<string, any> = { updatedAt: new Date() };
    if (body.name !== undefined) updateData.name = body.name;
    if (body.email !== undefined) updateData.email = body.email;
    if (body.phone !== undefined) updateData.phone = body.phone;
    if (body.isActive !== undefined) updateData.isActive = body.isActive;
    if (body.roleId !== undefined) updateData.roleId = body.roleId;
    // Only superadmin can move users between tenants
    if (body.tenantId !== undefined && caller.roleSlug === "superadmin") {
      updateData.tenantId = body.tenantId;
    }
    if (body.password) {
      updateData.passwordHash = await bcrypt.hash(body.password, 12);
    }

    const [updated] = await db.update(usersTable).set(updateData).where(eq(usersTable.id, id)).returning();

    const [role] = await db.select().from(rolesTable).where(eq(rolesTable.id, updated.roleId)).limit(1);
    let tenant = null;
    if (updated.tenantId) {
      const [t] = await db.select().from(tenantsTable).where(eq(tenantsTable.id, updated.tenantId)).limit(1);
      tenant = t ?? null;
    }

    res.json(formatUser(updated, role, tenant));
  } catch (err: any) {
    if (isUniqueViolation(err)) {
      res.status(409).json({ error: "Conflict", message: "A user with this email already exists." });
      return;
    }
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// DELETE /users/:id — Superadmin and Admin only.
// Admin: cannot delete users outside their tenant or Superadmin accounts.
router.delete("/:id", requireRole("superadmin", "admin"), async (req, res) => {
  try {
    const { id } = DeleteUserParams.parse(req.params);
    const caller = req.user!;

    const [existing] = await db
      .select({ user: usersTable, role: rolesTable })
      .from(usersTable)
      .innerJoin(rolesTable, eq(usersTable.roleId, rolesTable.id))
      .where(eq(usersTable.id, id))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: "Not Found" });
      return;
    }

    if (caller.roleSlug === "admin") {
      if (existing.user.tenantId !== caller.tenantId) {
        res.status(403).json({ error: "Forbidden", message: "Access to users outside your tenant is not allowed." });
        return;
      }
      if (existing.role.slug === "superadmin") {
        res.status(403).json({ error: "Forbidden", message: "Admins cannot delete Superadmin accounts." });
        return;
      }
    }

    await db.delete(usersTable).where(eq(usersTable.id, id));
    res.json({ message: "User deleted successfully" });
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

export default router;
