import { Router } from "express";
import { db, documentRealizationsTable, documentExpensesTable, procurementDocumentsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { requireAuth } from "../lib/auth.js";
import { logAudit } from "../lib/audit.js";
import { z } from "zod";

const router = Router({ mergeParams: true });
router.use(requireAuth);

async function getDocAndAssertTenantAccess(documentId: number, caller: any, res: any) {
  const [doc] = await db.select().from(procurementDocumentsTable).where(eq(procurementDocumentsTable.id, documentId)).limit(1);
  if (!doc) {
    res.status(404).json({ error: "Not Found", message: "Document not found." });
    return null;
  }
  if (caller.roleSlug !== "superadmin" && doc.tenantId !== caller.tenantId) {
    res.status(403).json({ error: "Forbidden" });
    return null;
  }
  return doc;
}

const RealizationBody = z.object({
  amount: z.number().min(0),
  realizationDate: z.string(),
  referenceNo: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

const ExpenseBody = z.object({
  amount: z.number().min(0),
  expenseDate: z.string(),
  category: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

// GET /documents/:id/realizations
router.get("/realizations", async (req, res) => {
  try {
    const documentId = Number(req.params.id);
    const caller = req.user!;
    const doc = await getDocAndAssertTenantAccess(documentId, caller, res);
    if (!doc) return;

    const rows = await db.select()
      .from(documentRealizationsTable)
      .where(eq(documentRealizationsTable.documentId, documentId))
      .orderBy(desc(documentRealizationsTable.createdAt));

    res.json({
      data: rows.map(r => ({
        ...r,
        realizationDate: r.realizationDate instanceof Date ? r.realizationDate.toISOString() : r.realizationDate,
        createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
      })),
    });
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// POST /documents/:id/realizations
router.post("/realizations", async (req, res) => {
  try {
    const documentId = Number(req.params.id);
    const caller = req.user!;
    const doc = await getDocAndAssertTenantAccess(documentId, caller, res);
    if (!doc) return;

    if (!["approved", "in_progress", "partially_realized"].includes(doc.status)) {
      res.status(409).json({ error: "Conflict", message: `Can only add realizations to approved or in-progress documents. Current status: ${doc.status}` });
      return;
    }

    const body = RealizationBody.parse(req.body);

    const [realization] = await db.insert(documentRealizationsTable).values({
      documentId,
      realizationDate: new Date(body.realizationDate),
      amount: String(body.amount),
      referenceNo: body.referenceNo ?? null,
      notes: body.notes ?? null,
      createdBy: caller.id,
    }).returning();

    // Update document status to in_progress if it was approved
    if (doc.status === "approved") {
      await db.update(procurementDocumentsTable)
        .set({ status: "in_progress", updatedAt: new Date() })
        .where(eq(procurementDocumentsTable.id, documentId));
    }

    await logAudit(caller, "added_realization", "document", documentId, `Added realization for document #${documentId}`);
    res.status(201).json({
      ...realization,
      realizationDate: realization.realizationDate instanceof Date ? realization.realizationDate.toISOString() : realization.realizationDate,
      createdAt: realization.createdAt instanceof Date ? realization.createdAt.toISOString() : realization.createdAt,
    });
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// GET /documents/:id/expenses
router.get("/expenses", async (req, res) => {
  try {
    const documentId = Number(req.params.id);
    const caller = req.user!;
    const doc = await getDocAndAssertTenantAccess(documentId, caller, res);
    if (!doc) return;

    const expenses = await db.select()
      .from(documentExpensesTable)
      .where(eq(documentExpensesTable.documentId, documentId))
      .orderBy(desc(documentExpensesTable.createdAt));

    res.json({
      data: expenses.map(e => ({
        ...e,
        expenseDate: e.expenseDate instanceof Date ? e.expenseDate.toISOString() : e.expenseDate,
        createdAt: e.createdAt instanceof Date ? e.createdAt.toISOString() : e.createdAt,
      })),
    });
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// POST /documents/:id/expenses
router.post("/expenses", async (req, res) => {
  try {
    const documentId = Number(req.params.id);
    const caller = req.user!;
    const doc = await getDocAndAssertTenantAccess(documentId, caller, res);
    if (!doc) return;

    if (!["approved", "in_progress", "partially_realized"].includes(doc.status)) {
      res.status(409).json({ error: "Conflict", message: `Can only add expenses to approved or in-progress documents.` });
      return;
    }

    const body = ExpenseBody.parse(req.body);

    const [expense] = await db.insert(documentExpensesTable).values({
      documentId,
      expenseDate: new Date(body.expenseDate),
      expenseType: body.category ?? null,
      description: body.description ?? body.notes ?? null,
      amount: String(body.amount),
      createdBy: caller.id,
    }).returning();

    await logAudit(caller, "added_expense", "document", documentId, `Added expense for document #${documentId}`);
    res.status(201).json({
      ...expense,
      expenseDate: expense.expenseDate instanceof Date ? expense.expenseDate.toISOString() : expense.expenseDate,
      createdAt: expense.createdAt instanceof Date ? expense.createdAt.toISOString() : expense.createdAt,
    });
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

export { router as realizationsRouter };
