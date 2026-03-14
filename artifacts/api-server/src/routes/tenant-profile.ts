import { Router } from "express";
import { db, tenantProfilesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth, requireRole } from "../lib/auth.js";
import { UpsertTenantProfileBody } from "@workspace/api-zod";

const router = Router();

router.use(requireAuth);

function resolveTenantId(req: any): number | null {
  return req.user!.tenantId ?? null;
}

function formatProfile(p: any) {
  return {
    id: p.id,
    tenantId: p.tenantId,
    companyName: p.companyName,
    legalCompanyName: p.legalCompanyName ?? null,
    logoPath: p.logoPath ?? null,
    address: p.address ?? null,
    city: p.city ?? null,
    province: p.province ?? null,
    country: p.country ?? null,
    postalCode: p.postalCode ?? null,
    phone: p.phone ?? null,
    email: p.email ?? null,
    website: p.website ?? null,
    npwp: p.npwp ?? null,
    npwpAddress: p.npwpAddress ?? null,
    defaultTermsConditions: p.defaultTermsConditions ?? null,
    createdAt: p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt,
    updatedAt: p.updatedAt instanceof Date ? p.updatedAt.toISOString() : p.updatedAt,
  };
}

router.get("/", async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) {
      res.status(400).json({ error: "Bad Request", message: "No tenant associated with this account." });
      return;
    }
    const [profile] = await db
      .select()
      .from(tenantProfilesTable)
      .where(eq(tenantProfilesTable.tenantId, tenantId))
      .limit(1);

    if (!profile) {
      res.status(404).json({ error: "Not Found", message: "No profile found. Please create one." });
      return;
    }
    res.json(formatProfile(profile));
  } catch (err: any) {
    res.status(500).json({ error: "Internal Server Error", message: err.message });
  }
});

router.put("/", requireRole("superadmin", "admin"), async (req, res) => {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) {
      res.status(400).json({ error: "Bad Request", message: "No tenant associated with this account." });
      return;
    }
    const body = UpsertTenantProfileBody.parse(req.body);

    const [existing] = await db
      .select()
      .from(tenantProfilesTable)
      .where(eq(tenantProfilesTable.tenantId, tenantId))
      .limit(1);

    let profile;
    if (existing) {
      [profile] = await db
        .update(tenantProfilesTable)
        .set({ ...body, updatedAt: new Date() })
        .where(eq(tenantProfilesTable.tenantId, tenantId))
        .returning();
    } else {
      [profile] = await db
        .insert(tenantProfilesTable)
        .values({ tenantId, ...body })
        .returning();
    }
    res.json(formatProfile(profile));
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

export default router;
