import { Router } from "express";
import { db, vendorsTable, tenantsTable } from "@workspace/db";
import { eq, ilike, count, and, or, isNull } from "drizzle-orm";
import { requireAuth, requireRole } from "../lib/auth.js";
import { logAudit } from "../lib/audit.js";
import { z } from "zod";

const router = Router();
router.use(requireAuth);

const VendorBody = z.object({
  vendorCode: z.string().min(1),
  vendorName: z.string().min(1),
  vendorType: z.string().optional().nullable(),
  category: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  province: z.string().optional().nullable(),
  country: z.string().optional().nullable(),
  npwp: z.string().optional().nullable(),
  email: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  picName: z.string().optional().nullable(),
  paymentTerms: z.string().optional().nullable(),
  currency: z.string().optional().nullable(),
  bankAccount: z.string().optional().nullable(),
  accountName: z.string().optional().nullable(),
  accountNumber: z.string().optional().nullable(),
  bankName: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  isGlobal: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

function formatVendor(v: any) {
  return {
    ...v,
    createdAt: v.createdAt instanceof Date ? v.createdAt.toISOString() : v.createdAt,
    updatedAt: v.updatedAt instanceof Date ? v.updatedAt.toISOString() : v.updatedAt,
  };
}

// GET /vendors — All authenticated roles can list vendors
// GA: read-only; Admin: own tenant + globals; Superadmin: all
router.get("/", async (req, res) => {
  try {
    const { search, isActive } = req.query as any;
    const caller = req.user!;
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 50;
    const offset = (page - 1) * limit;

    const conditions: any[] = [];

    if (caller.roleSlug === "superadmin") {
      // sees all vendors
    } else if (caller.tenantId) {
      // admin and GA see their tenant's vendors + global vendors
      conditions.push(
        or(eq(vendorsTable.tenantId, caller.tenantId), isNull(vendorsTable.tenantId))
      );
    } else {
      res.json({ data: [], total: 0, page, limit });
      return;
    }

    if (search) conditions.push(ilike(vendorsTable.vendorName, `%${search}%`));
    if (isActive !== undefined) conditions.push(eq(vendorsTable.isActive, isActive === "true"));

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [rows, totalResult] = await Promise.all([
      db.select().from(vendorsTable).where(where).limit(limit).offset(offset).orderBy(vendorsTable.vendorName),
      db.select({ count: count() }).from(vendorsTable).where(where),
    ]);

    res.json({ data: rows.map(formatVendor), total: Number(totalResult[0]?.count ?? 0), page, limit });
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// POST /vendors — Admin and Superadmin only. GA cannot create vendors.
router.post("/", requireRole("superadmin", "admin"), async (req, res) => {
  try {
    const body = VendorBody.parse(req.body);
    const caller = req.user!;

    let tenantId: number | null = null;
    let isGlobal = false;

    if (caller.roleSlug === "superadmin") {
      isGlobal = body.isGlobal ?? false;
      tenantId = isGlobal ? null : (req.body.tenantId ?? null);
    } else {
      // Admin: always creates in their own tenant
      if (!caller.tenantId) {
        res.status(403).json({ error: "Forbidden", message: "No tenant associated with your account." });
        return;
      }
      tenantId = caller.tenantId;
      isGlobal = false;
    }

    const [vendor] = await db.insert(vendorsTable).values({
      ...body,
      tenantId,
      isGlobal,
      createdBy: caller.id,
    }).returning();

    await logAudit(caller, "created", "vendor", vendor.id, `Created vendor: ${vendor.vendorName}`);
    res.status(201).json(formatVendor(vendor));
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// GET /vendors/:id — All authenticated roles; tenant isolation enforced
router.get("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const caller = req.user!;

    const [vendor] = await db.select().from(vendorsTable).where(eq(vendorsTable.id, id)).limit(1);
    if (!vendor) {
      res.status(404).json({ error: "Not Found" });
      return;
    }

    // Must belong to caller's tenant or be global, unless superadmin
    if (caller.roleSlug !== "superadmin") {
      const isOwn = vendor.tenantId === caller.tenantId;
      const isGlobal = vendor.isGlobal || vendor.tenantId === null;
      if (!isOwn && !isGlobal) {
        res.status(403).json({ error: "Forbidden" });
        return;
      }
    }

    res.json(formatVendor(vendor));
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// PUT /vendors/:id — Admin and Superadmin only
router.put("/:id", requireRole("superadmin", "admin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const body = VendorBody.parse(req.body);
    const caller = req.user!;

    const [existing] = await db.select().from(vendorsTable).where(eq(vendorsTable.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: "Not Found" });
      return;
    }

    // Admin can only edit their own tenant's vendors (not global, not other tenants)
    if (caller.roleSlug === "admin") {
      if (existing.tenantId !== caller.tenantId) {
        res.status(403).json({ error: "Forbidden", message: "You can only edit vendors in your own tenant." });
        return;
      }
    }

    const [updated] = await db.update(vendorsTable)
      .set({ ...body, updatedAt: new Date() })
      .where(eq(vendorsTable.id, id))
      .returning();

    await logAudit(caller, "updated", "vendor", id, `Updated vendor: ${updated.vendorName}`);
    res.json(formatVendor(updated));
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// DELETE /vendors/:id — Admin and Superadmin only
router.delete("/:id", requireRole("superadmin", "admin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const caller = req.user!;

    const [existing] = await db.select().from(vendorsTable).where(eq(vendorsTable.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: "Not Found" });
      return;
    }

    if (caller.roleSlug === "admin" && existing.tenantId !== caller.tenantId) {
      res.status(403).json({ error: "Forbidden", message: "You can only delete vendors in your own tenant." });
      return;
    }

    await db.delete(vendorsTable).where(eq(vendorsTable.id, id));
    await logAudit(caller, "deleted", "vendor", id, `Deleted vendor: ${existing.vendorName}`);
    res.json({ message: "Vendor deleted successfully" });
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// POST /vendors/:id/push-to-tenant — Superadmin only: copy global vendor to a specific tenant
router.post("/:id/push-to-tenant", requireRole("superadmin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { tenantId } = req.body;
    if (!tenantId) {
      res.status(400).json({ error: "Bad Request", message: "tenantId is required" });
      return;
    }

    const [source] = await db.select().from(vendorsTable).where(eq(vendorsTable.id, id)).limit(1);
    if (!source || !source.isGlobal) {
      res.status(404).json({ error: "Not Found", message: "Global vendor not found." });
      return;
    }

    const [tenant] = await db.select().from(tenantsTable).where(eq(tenantsTable.id, tenantId)).limit(1);
    if (!tenant) {
      res.status(404).json({ error: "Not Found", message: "Tenant not found." });
      return;
    }

    const { id: _id, createdAt, updatedAt, isGlobal, ...rest } = source;
    const [newVendor] = await db.insert(vendorsTable).values({
      ...rest,
      tenantId,
      isGlobal: false,
      createdBy: req.user!.id,
    }).returning();

    await logAudit(req.user!, "pushed_to_tenant", "vendor", newVendor.id,
      `Pushed global vendor ${source.vendorName} to tenant ${tenant.name}`);
    res.status(201).json(formatVendor(newVendor));
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

export default router;
