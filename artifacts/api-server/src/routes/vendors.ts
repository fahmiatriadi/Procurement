import { Router } from "express";
import { db, vendorsTable, tenantsTable, vendorNumberSequencesTable } from "@workspace/db";
import { eq, ilike, count, and, or, isNull, sql } from "drizzle-orm";
import { requireAuth, requireRole } from "../lib/auth.js";
import { logAudit } from "../lib/audit.js";
import { z } from "zod";

const router = Router();
router.use(requireAuth);

const VendorBody = z.object({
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

async function generateVendorCode(isGlobal: boolean, tenantId: number | null, tenantCode: string): Promise<string> {
  const year = new Date().getFullYear();
  const scopeKey = isGlobal ? "GLOBAL" : `TENANT_${tenantId}`;

  const result = await db.execute(sql`
    INSERT INTO vendor_number_sequences (scope_key, year, last_number)
    VALUES (${scopeKey}, ${year}, 1)
    ON CONFLICT (scope_key, year)
    DO UPDATE SET last_number = vendor_number_sequences.last_number + 1
    RETURNING last_number
  `);

  const seq = Number((result.rows[0] as any).last_number);
  const padded = String(seq).padStart(4, "0");

  if (isGlobal) {
    return `GLOBAL-VND-${year}-${padded}`;
  }
  return `${tenantCode.toUpperCase()}-VND-${year}-${padded}`;
}

// GET /vendors — All authenticated roles can list vendors
// GA: read-only; Admin: own tenant + globals; Superadmin: all
router.get("/", async (req, res) => {
  try {
    const caller = req.user!;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const offset = (page - 1) * limit;
    const search = String(req.query.search || "");

    let whereClause: any;
    if (caller.roleSlug === "superadmin") {
      whereClause = search
        ? or(ilike(vendorsTable.vendorCode, `%${search}%`), ilike(vendorsTable.vendorName, `%${search}%`))
        : undefined;
    } else {
      const tenantFilter = or(eq(vendorsTable.tenantId, caller.tenantId!), isNull(vendorsTable.tenantId));
      whereClause = search
        ? and(tenantFilter, or(ilike(vendorsTable.vendorCode, `%${search}%`), ilike(vendorsTable.vendorName, `%${search}%`)))
        : tenantFilter;
    }

    const [totalResult, rows] = await Promise.all([
      db.select({ count: count() }).from(vendorsTable).where(whereClause),
      db.select().from(vendorsTable).where(whereClause).limit(limit).offset(offset),
    ]);

    if (!rows || rows.length === 0) {
      res.json({ data: [], total: 0, page, limit });
      return;
    }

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
    let tenantCode = "VND";

    if (caller.roleSlug === "superadmin") {
      isGlobal = body.isGlobal ?? false;
      tenantId = isGlobal ? null : (req.body.tenantId ?? null);
      if (!isGlobal && tenantId) {
        const [t] = await db.select().from(tenantsTable).where(eq(tenantsTable.id, tenantId)).limit(1);
        tenantCode = t?.code ?? "VND";
      }
    } else {
      if (!caller.tenantId) {
        res.status(403).json({ error: "Forbidden", message: "No tenant associated with your account." });
        return;
      }
      tenantId = caller.tenantId;
      isGlobal = false;
      const [t] = await db.select().from(tenantsTable).where(eq(tenantsTable.id, tenantId)).limit(1);
      tenantCode = t?.code ?? "VND";
    }

    const vendorCode = await generateVendorCode(isGlobal, tenantId, tenantCode);

    const [vendor] = await db.insert(vendorsTable).values({
      ...body,
      vendorCode,
      tenantId,
      isGlobal,
      createdBy: caller.id,
    }).returning();

    await logAudit(caller, "created", "vendor", vendor.id, `Created vendor: ${vendor.vendorName} (${vendorCode})`);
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

// PUT /vendors/:id — Admin and Superadmin only; vendorCode is immutable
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

    if (caller.roleSlug === "admin") {
      if (existing.tenantId !== caller.tenantId) {
        res.status(403).json({ error: "Forbidden", message: "You can only edit vendors in your own tenant." });
        return;
      }
    }

    const { isGlobal: _ig, ...updateFields } = body;
    const [updated] = await db.update(vendorsTable)
      .set({ ...updateFields, updatedAt: new Date() })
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
    const { tenantId } = req.body ?? {};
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

    const vendorCode = await generateVendorCode(false, tenantId, tenant.code);

    const { id: _id, createdAt, updatedAt, isGlobal, vendorCode: _vc, ...rest } = source;
    const [newVendor] = await db.insert(vendorsTable).values({
      ...rest,
      vendorCode,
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
