import { Router } from "express";
import { db, letterheadsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth, requireRole } from "../lib/auth.js";
import {
  CreateLetterheadBody,
  UpdateLetterheadBody,
  GetLetterheadParams,
  UpdateLetterheadParams,
  DeleteLetterheadParams,
  SetDefaultLetterheadParams,
} from "@workspace/api-zod";

const router = Router();

router.use(requireAuth);

function formatLetterhead(l: any) {
  return {
    id: l.id,
    tenantId: l.tenantId,
    name: l.name,
    logoPath: l.logoPath ?? null,
    headerText: l.headerText ?? null,
    address: l.address ?? null,
    phone: l.phone ?? null,
    email: l.email ?? null,
    npwp: l.npwp ?? null,
    isDefault: l.isDefault,
    createdAt: l.createdAt instanceof Date ? l.createdAt.toISOString() : l.createdAt,
    updatedAt: l.updatedAt instanceof Date ? l.updatedAt.toISOString() : l.updatedAt,
  };
}

router.get("/", async (req, res) => {
  try {
    const tenantId = req.user!.tenantId;
    if (!tenantId) {
      res.status(400).json({ error: "Bad Request", message: "No tenant associated with this account." });
      return;
    }
    const rows = await db
      .select()
      .from(letterheadsTable)
      .where(eq(letterheadsTable.tenantId, tenantId))
      .orderBy(letterheadsTable.name);
    res.json(rows.map(formatLetterhead));
  } catch (err: any) {
    res.status(500).json({ error: "Internal Server Error", message: err.message });
  }
});

router.post("/", requireRole("superadmin", "admin"), async (req, res) => {
  try {
    const tenantId = req.user!.tenantId;
    if (!tenantId) {
      res.status(400).json({ error: "Bad Request", message: "No tenant associated with this account." });
      return;
    }
    const body = CreateLetterheadBody.parse(req.body);

    if (body.isDefault) {
      await db
        .update(letterheadsTable)
        .set({ isDefault: false, updatedAt: new Date() })
        .where(eq(letterheadsTable.tenantId, tenantId));
    }

    const [letterhead] = await db
      .insert(letterheadsTable)
      .values({ tenantId, ...body })
      .returning();

    res.status(201).json(formatLetterhead(letterhead));
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const tenantId = req.user!.tenantId;
    const { id } = GetLetterheadParams.parse(req.params);
    const [row] = await db
      .select()
      .from(letterheadsTable)
      .where(eq(letterheadsTable.id, id))
      .limit(1);

    if (!row) {
      res.status(404).json({ error: "Not Found", message: "Letterhead not found." });
      return;
    }
    if (tenantId && row.tenantId !== tenantId && req.user!.roleSlug !== "superadmin") {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    res.json(formatLetterhead(row));
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

router.put("/:id", requireRole("superadmin", "admin"), async (req, res) => {
  try {
    const tenantId = req.user!.tenantId;
    const { id } = UpdateLetterheadParams.parse(req.params);
    const body = UpdateLetterheadBody.parse(req.body);

    const [existing] = await db
      .select()
      .from(letterheadsTable)
      .where(eq(letterheadsTable.id, id))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: "Not Found", message: "Letterhead not found." });
      return;
    }
    if (tenantId && existing.tenantId !== tenantId && req.user!.roleSlug !== "superadmin") {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    if (body.isDefault) {
      await db
        .update(letterheadsTable)
        .set({ isDefault: false, updatedAt: new Date() })
        .where(eq(letterheadsTable.tenantId, existing.tenantId));
    }

    const [updated] = await db
      .update(letterheadsTable)
      .set({ ...body, updatedAt: new Date() })
      .where(eq(letterheadsTable.id, id))
      .returning();

    res.json(formatLetterhead(updated));
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

router.delete("/:id", requireRole("superadmin", "admin"), async (req, res) => {
  try {
    const tenantId = req.user!.tenantId;
    const { id } = DeleteLetterheadParams.parse(req.params);

    const [existing] = await db
      .select()
      .from(letterheadsTable)
      .where(eq(letterheadsTable.id, id))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: "Not Found", message: "Letterhead not found." });
      return;
    }
    if (tenantId && existing.tenantId !== tenantId && req.user!.roleSlug !== "superadmin") {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    await db.delete(letterheadsTable).where(eq(letterheadsTable.id, id));
    res.json({ message: "Letterhead deleted successfully." });
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

router.put("/:id/set-default", requireRole("superadmin", "admin"), async (req, res) => {
  try {
    const tenantId = req.user!.tenantId;
    const { id } = SetDefaultLetterheadParams.parse(req.params);

    const [existing] = await db
      .select()
      .from(letterheadsTable)
      .where(eq(letterheadsTable.id, id))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: "Not Found", message: "Letterhead not found." });
      return;
    }
    const effectiveTenantId = existing.tenantId;
    if (tenantId && effectiveTenantId !== tenantId && req.user!.roleSlug !== "superadmin") {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    await db
      .update(letterheadsTable)
      .set({ isDefault: false, updatedAt: new Date() })
      .where(eq(letterheadsTable.tenantId, effectiveTenantId));

    const [updated] = await db
      .update(letterheadsTable)
      .set({ isDefault: true, updatedAt: new Date() })
      .where(eq(letterheadsTable.id, id))
      .returning();

    res.json(formatLetterhead(updated));
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

export default router;
