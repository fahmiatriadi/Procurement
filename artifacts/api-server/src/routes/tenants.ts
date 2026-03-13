import { Router } from "express";
import { db, tenantsTable } from "@workspace/db";
import { eq, ilike, count, sql, and } from "drizzle-orm";
import { requireAuth, requireRole } from "../lib/auth.js";
import {
  CreateTenantBody,
  UpdateTenantBody,
  ListTenantsQueryParams,
  GetTenantParams,
  UpdateTenantParams,
  DeleteTenantParams,
} from "@workspace/api-zod";

const router = Router();

function isUniqueViolation(err: any): boolean {
  return err?.code === "23505" || err?.cause?.code === "23505";
}

router.use(requireAuth);

router.get("/", async (req, res) => {
  try {
    const query = ListTenantsQueryParams.parse(req.query);
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const offset = (page - 1) * limit;

    let whereClause = undefined;
    if (query.search) {
      whereClause = ilike(tenantsTable.name, `%${query.search}%`);
    }

    const [rows, totalResult] = await Promise.all([
      db
        .select()
        .from(tenantsTable)
        .where(whereClause)
        .limit(limit)
        .offset(offset)
        .orderBy(tenantsTable.name),
      db.select({ count: count() }).from(tenantsTable).where(whereClause),
    ]);

    res.json({
      data: rows.map((t) => ({
        ...t,
        logo: t.logo ?? null,
        address: t.address ?? null,
        email: t.email ?? null,
        phone: t.phone ?? null,
        defaultBranchCode: t.defaultBranchCode ?? null,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      })),
      total: Number(totalResult[0]?.count ?? 0),
      page,
      limit,
    });
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

router.post("/", requireRole("superadmin"), async (req, res) => {
  try {
    const body = CreateTenantBody.parse(req.body);
    const [tenant] = await db
      .insert(tenantsTable)
      .values({
        name: body.name,
        code: body.code,
        logo: body.logo ?? null,
        address: body.address ?? null,
        email: body.email ?? null,
        phone: body.phone ?? null,
        defaultBranchCode: body.defaultBranchCode ?? null,
        isActive: body.isActive ?? true,
      })
      .returning();

    res.status(201).json({
      ...tenant,
      logo: tenant.logo ?? null,
      address: tenant.address ?? null,
      email: tenant.email ?? null,
      phone: tenant.phone ?? null,
      defaultBranchCode: tenant.defaultBranchCode ?? null,
      createdAt: tenant.createdAt.toISOString(),
      updatedAt: tenant.updatedAt.toISOString(),
    });
  } catch (err: any) {
    if (isUniqueViolation(err)) {
      res.status(409).json({ error: "Conflict", message: "Tenant code already exists. Please use a different code." });
      return;
    }
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const { id } = GetTenantParams.parse(req.params);
    const [tenant] = await db.select().from(tenantsTable).where(eq(tenantsTable.id, id)).limit(1);
    if (!tenant) {
      res.status(404).json({ error: "Not Found", message: "Tenant not found" });
      return;
    }
    res.json({
      ...tenant,
      logo: tenant.logo ?? null,
      address: tenant.address ?? null,
      email: tenant.email ?? null,
      phone: tenant.phone ?? null,
      defaultBranchCode: tenant.defaultBranchCode ?? null,
      createdAt: tenant.createdAt.toISOString(),
      updatedAt: tenant.updatedAt.toISOString(),
    });
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

router.put("/:id", requireRole("superadmin"), async (req, res) => {
  try {
    const { id } = UpdateTenantParams.parse(req.params);
    const body = UpdateTenantBody.parse(req.body);

    const updateData: Record<string, any> = { updatedAt: new Date() };
    if (body.name !== undefined) updateData.name = body.name;
    if (body.code !== undefined) updateData.code = body.code;
    if (body.logo !== undefined) updateData.logo = body.logo;
    if (body.address !== undefined) updateData.address = body.address;
    if (body.email !== undefined) updateData.email = body.email;
    if (body.phone !== undefined) updateData.phone = body.phone;
    if (body.defaultBranchCode !== undefined) updateData.defaultBranchCode = body.defaultBranchCode;
    if (body.isActive !== undefined) updateData.isActive = body.isActive;

    const [tenant] = await db
      .update(tenantsTable)
      .set(updateData)
      .where(eq(tenantsTable.id, id))
      .returning();

    if (!tenant) {
      res.status(404).json({ error: "Not Found", message: "Tenant not found" });
      return;
    }

    res.json({
      ...tenant,
      logo: tenant.logo ?? null,
      address: tenant.address ?? null,
      email: tenant.email ?? null,
      phone: tenant.phone ?? null,
      defaultBranchCode: tenant.defaultBranchCode ?? null,
      createdAt: tenant.createdAt.toISOString(),
      updatedAt: tenant.updatedAt.toISOString(),
    });
  } catch (err: any) {
    if (isUniqueViolation(err)) {
      res.status(409).json({ error: "Conflict", message: "Tenant code already exists. Please use a different code." });
      return;
    }
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

router.delete("/:id", requireRole("superadmin"), async (req, res) => {
  try {
    const { id } = DeleteTenantParams.parse(req.params);
    await db.delete(tenantsTable).where(eq(tenantsTable.id, id));
    res.json({ message: "Tenant deleted successfully" });
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

export default router;
