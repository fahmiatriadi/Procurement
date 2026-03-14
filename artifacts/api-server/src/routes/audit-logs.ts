import { Router } from "express";
import { db, auditLogsTable, usersTable } from "@workspace/db";
import { eq, and, desc, count } from "drizzle-orm";
import { requireAuth, requireRole } from "../lib/auth.js";

const router = Router();
router.use(requireAuth);
// Admin and Superadmin only — GA cannot access audit logs
router.use(requireRole("superadmin", "admin"));

router.get("/", async (req, res) => {
  try {
    const caller = req.user!;
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 50;
    const offset = (page - 1) * limit;

    const conditions: any[] = [];

    // Superadmin sees all; Admin sees their tenant only
    if (caller.roleSlug === "admin") {
      if (!caller.tenantId) {
        res.json({ data: [], total: 0, page, limit });
        return;
      }
      conditions.push(eq(auditLogsTable.tenantId, caller.tenantId));
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [rows, totalResult] = await Promise.all([
      db.select({
        log: auditLogsTable,
        user: { id: usersTable.id, name: usersTable.name, email: usersTable.email },
      })
        .from(auditLogsTable)
        .leftJoin(usersTable, eq(auditLogsTable.userId, usersTable.id))
        .where(where)
        .limit(limit)
        .offset(offset)
        .orderBy(desc(auditLogsTable.createdAt)),
      db.select({ count: count() }).from(auditLogsTable).where(where),
    ]);

    res.json({
      data: rows.map(r => ({
        ...r.log,
        createdAt: r.log.createdAt instanceof Date ? r.log.createdAt.toISOString() : r.log.createdAt,
        user: r.user,
      })),
      total: Number(totalResult[0]?.count ?? 0),
      page,
      limit,
    });
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

export default router;
