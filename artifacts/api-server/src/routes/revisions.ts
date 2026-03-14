import { Router } from "express";
import { db, procurementDocumentsTable, documentItemsTable, documentRevisionsTable, usersTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { requireAuth, requireRole } from "../lib/auth.js";
import { logDocEvent } from "../lib/doc-log.js";
import { z } from "zod";

const router = Router({ mergeParams: true });
router.use(requireAuth);

// ── helpers ──────────────────────────────────────────────────────────────────

async function loadDoc(docId: number, caller: any, res: any) {
  const [doc] = await db
    .select()
    .from(procurementDocumentsTable)
    .where(eq(procurementDocumentsTable.id, docId))
    .limit(1);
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

async function loadRevision(docId: number, revId: number, res: any) {
  const [rev] = await db
    .select()
    .from(documentRevisionsTable)
    .where(and(eq(documentRevisionsTable.id, revId), eq(documentRevisionsTable.documentId, docId)))
    .limit(1);
  if (!rev) {
    res.status(404).json({ error: "Not Found", message: "Revision not found." });
    return null;
  }
  return rev;
}

function formatRevision(rev: any, requestedByUser?: any, reviewedByUser?: any) {
  return {
    ...rev,
    submittedAt: rev.submittedAt instanceof Date ? rev.submittedAt.toISOString() : rev.submittedAt,
    reviewedAt: rev.reviewedAt instanceof Date ? rev.reviewedAt.toISOString() : rev.reviewedAt,
    createdAt: rev.createdAt instanceof Date ? rev.createdAt.toISOString() : rev.createdAt,
    updatedAt: rev.updatedAt instanceof Date ? rev.updatedAt.toISOString() : rev.updatedAt,
    requestedByUser: requestedByUser ? { id: requestedByUser.id, name: requestedByUser.name } : null,
    reviewedByUser: reviewedByUser ? { id: reviewedByUser.id, name: reviewedByUser.name } : null,
  };
}

function calcItem(item: any) {
  const qty = Number(item.qty ?? 1);
  const unitPrice = Number(item.unitPrice ?? 0);
  const subtotal = qty * unitPrice;
  const ppnRate = Number(item.ppnRate ?? 11);
  const pphRate = Number(item.pphRate ?? 0);
  const ppnAmount = item.ppnApplicable ? (subtotal * ppnRate) / 100 : 0;
  const pphAmount = item.pphApplicable ? (subtotal * pphRate) / 100 : 0;
  const totalAfterTax = subtotal + ppnAmount - pphAmount;
  return { subtotal, ppnAmount, pphAmount, totalAfterTax };
}

const RevisionHeaderBody = z.object({
  vendorId: z.number().optional().nullable(),
  subject: z.string().min(1).optional(),
  issueDate: z.string().optional().nullable(),
  currency: z.string().optional(),
  paymentTerms: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  requesterDepartment: z.string().optional().nullable(),
  requesterName: z.string().optional().nullable(),
  branchCode: z.string().optional().nullable(),
});

// ── GET /documents/:docId/revisions ──────────────────────────────────────────

router.get("/", async (req, res) => {
  try {
    const docId = Number(req.params.docId);
    const caller = req.user!;
    const doc = await loadDoc(docId, caller, res);
    if (!doc) return;

    const revisions = await db
      .select()
      .from(documentRevisionsTable)
      .where(eq(documentRevisionsTable.documentId, docId))
      .orderBy(desc(documentRevisionsTable.revisionNo));

    // Enrich with user info
    const userIds = new Set<number>();
    for (const r of revisions) {
      if (r.requestedBy) userIds.add(r.requestedBy);
      if (r.reviewedBy) userIds.add(r.reviewedBy);
    }
    const usersMap = new Map<number, any>();
    if (userIds.size > 0) {
      const users = await db.select().from(usersTable);
      for (const u of users) usersMap.set(u.id, u);
    }

    res.json(
      revisions.map(r =>
        formatRevision(r, r.requestedBy ? usersMap.get(r.requestedBy) : null, r.reviewedBy ? usersMap.get(r.reviewedBy) : null)
      )
    );
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// ── POST /documents/:docId/revisions — Create revision draft ─────────────────

router.post("/", async (req, res) => {
  try {
    const docId = Number(req.params.docId);
    const caller = req.user!;
    const doc = await loadDoc(docId, caller, res);
    if (!doc) return;

    if (doc.status !== "approved") {
      res.status(409).json({ error: "Conflict", message: "Revision requests can only be made on approved documents." });
      return;
    }

    // Only one active revision at a time
    const [existing] = await db
      .select()
      .from(documentRevisionsTable)
      .where(
        and(
          eq(documentRevisionsTable.documentId, docId),
          eq(documentRevisionsTable.status, "draft")
        )
      )
      .limit(1);
    const [existingSubmitted] = await db
      .select()
      .from(documentRevisionsTable)
      .where(
        and(
          eq(documentRevisionsTable.documentId, docId),
          eq(documentRevisionsTable.status, "submitted")
        )
      )
      .limit(1);

    if (existing) {
      res.status(409).json({ error: "Conflict", message: "A draft revision already exists. Edit the existing revision draft instead.", revisionId: existing.id });
      return;
    }
    if (existingSubmitted) {
      res.status(409).json({ error: "Conflict", message: "A revision is already pending review.", revisionId: existingSubmitted.id });
      return;
    }

    // Snapshot current state
    const currentItems = await db
      .select()
      .from(documentItemsTable)
      .where(eq(documentItemsTable.documentId, docId))
      .orderBy(documentItemsTable.itemNo);

    const snapshotHeader = {
      vendorId: doc.vendorId,
      subject: doc.subject,
      issueDate: doc.issueDate instanceof Date ? doc.issueDate.toISOString() : doc.issueDate,
      currency: doc.currency,
      paymentTerms: doc.paymentTerms,
      notes: doc.notes,
      requesterDepartment: doc.requesterDepartment,
      requesterName: doc.requesterName,
      branchCode: doc.branchCode,
    };

    const snapshotItems = currentItems.map(i => ({
      itemNo: i.itemNo,
      itemType: i.itemType,
      description: i.description,
      remark: i.specification,
      qty: Number(i.qty),
      unit: i.unit,
      unitPrice: Number(i.unitPrice),
      ppnApplicable: i.ppnApplicable,
      ppnRate: Number(i.ppnRate),
      pphApplicable: i.pphApplicable,
      pphType: i.pphType,
      pphRate: Number(i.pphRate),
      notes: i.notes,
    }));

    const nextRevNo = (doc.currentRevisionNo ?? 0) + 1;

    const [rev] = await db
      .insert(documentRevisionsTable)
      .values({
        documentId: docId,
        revisionNo: nextRevNo,
        status: "draft",
        changeSummary: req.body?.changeSummary ?? null,
        requestedBy: caller.id,
        snapshotHeaderJson: snapshotHeader,
        snapshotItemsJson: snapshotItems,
      })
      .returning();

    await logDocEvent({
      documentId: docId,
      revisionId: rev.id,
      actionType: "REVISION_CREATED",
      oldStatus: doc.status,
      actorId: caller.id,
      note: `Revision ${nextRevNo} created`,
    });

    res.status(201).json(formatRevision(rev));
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// ── GET /documents/:docId/revisions/:revId ────────────────────────────────────

router.get("/:revId", async (req, res) => {
  try {
    const docId = Number(req.params.docId);
    const revId = Number(req.params.revId);
    const caller = req.user!;
    const doc = await loadDoc(docId, caller, res);
    if (!doc) return;
    const rev = await loadRevision(docId, revId, res);
    if (!rev) return;

    let requestedByUser = null, reviewedByUser = null;
    if (rev.requestedBy) {
      const [u] = await db.select().from(usersTable).where(eq(usersTable.id, rev.requestedBy)).limit(1);
      requestedByUser = u ?? null;
    }
    if (rev.reviewedBy) {
      const [u] = await db.select().from(usersTable).where(eq(usersTable.id, rev.reviewedBy)).limit(1);
      reviewedByUser = u ?? null;
    }

    res.json(formatRevision(rev, requestedByUser, reviewedByUser));
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// ── PUT /documents/:docId/revisions/:revId — Update draft ────────────────────

router.put("/:revId", async (req, res) => {
  try {
    const docId = Number(req.params.docId);
    const revId = Number(req.params.revId);
    const caller = req.user!;
    const doc = await loadDoc(docId, caller, res);
    if (!doc) return;
    const rev = await loadRevision(docId, revId, res);
    if (!rev) return;

    if (rev.status !== "draft") {
      res.status(409).json({ error: "Conflict", message: `Revision cannot be edited with status: ${rev.status}` });
      return;
    }

    // GA can only edit their own revision
    if (caller.roleSlug === "ga" && rev.requestedBy !== caller.id) {
      res.status(403).json({ error: "Forbidden", message: "You can only edit your own revision." });
      return;
    }

    const { changeSummary, header, items } = req.body ?? {};

    const updates: Partial<typeof documentRevisionsTable.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (changeSummary !== undefined) updates.changeSummary = changeSummary;

    if (header !== undefined) {
      const parsed = RevisionHeaderBody.partial().parse(header);
      const existingHeader = (rev.snapshotHeaderJson as any) ?? {};
      updates.snapshotHeaderJson = { ...existingHeader, ...parsed };
    }

    if (items !== undefined) {
      updates.snapshotItemsJson = items;
    }

    const [updated] = await db
      .update(documentRevisionsTable)
      .set(updates)
      .where(eq(documentRevisionsTable.id, revId))
      .returning();

    await logDocEvent({
      documentId: docId,
      revisionId: revId,
      actionType: "REVISION_UPDATED",
      actorId: caller.id,
    });

    res.json(formatRevision(updated));
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// ── POST /documents/:docId/revisions/:revId/submit ───────────────────────────

router.post("/:revId/submit", async (req, res) => {
  try {
    const docId = Number(req.params.docId);
    const revId = Number(req.params.revId);
    const caller = req.user!;
    const doc = await loadDoc(docId, caller, res);
    if (!doc) return;
    const rev = await loadRevision(docId, revId, res);
    if (!rev) return;

    if (rev.status !== "draft") {
      res.status(409).json({ error: "Conflict", message: `Revision cannot be submitted from status: ${rev.status}` });
      return;
    }
    if (caller.roleSlug === "ga" && rev.requestedBy !== caller.id) {
      res.status(403).json({ error: "Forbidden", message: "You can only submit your own revision." });
      return;
    }

    const [updated] = await db
      .update(documentRevisionsTable)
      .set({ status: "submitted", submittedAt: new Date(), updatedAt: new Date() })
      .where(eq(documentRevisionsTable.id, revId))
      .returning();

    await logDocEvent({
      documentId: docId,
      revisionId: revId,
      actionType: "REVISION_SUBMITTED",
      oldStatus: "draft",
      newStatus: "submitted",
      actorId: caller.id,
    });

    res.json(formatRevision(updated));
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// ── POST /documents/:docId/revisions/:revId/approve ──────────────────────────

router.post("/:revId/approve", requireRole("superadmin", "admin"), async (req, res) => {
  try {
    const docId = Number(req.params.docId);
    const revId = Number(req.params.revId);
    const caller = req.user!;
    const doc = await loadDoc(docId, caller, res);
    if (!doc) return;
    const rev = await loadRevision(docId, revId, res);
    if (!rev) return;

    if (rev.status !== "submitted") {
      res.status(409).json({ error: "Conflict", message: `Revision cannot be approved from status: ${rev.status}` });
      return;
    }

    const header = (rev.snapshotHeaderJson as any) ?? {};
    const items: any[] = (rev.snapshotItemsJson as any[]) ?? [];

    // Apply header snapshot to document
    const headerUpdate: any = { updatedAt: new Date() };
    if (header.vendorId !== undefined) headerUpdate.vendorId = header.vendorId;
    if (header.subject !== undefined) headerUpdate.subject = header.subject;
    if (header.issueDate !== undefined) headerUpdate.issueDate = header.issueDate ? new Date(header.issueDate) : null;
    if (header.currency !== undefined) headerUpdate.currency = header.currency;
    if (header.paymentTerms !== undefined) headerUpdate.paymentTerms = header.paymentTerms;
    if (header.notes !== undefined) headerUpdate.notes = header.notes;
    if (header.requesterDepartment !== undefined) headerUpdate.requesterDepartment = header.requesterDepartment;
    if (header.requesterName !== undefined) headerUpdate.requesterName = header.requesterName;
    if (header.branchCode !== undefined) headerUpdate.branchCode = header.branchCode;
    headerUpdate.currentRevisionNo = (doc.currentRevisionNo ?? 0) + 1;

    await db.update(procurementDocumentsTable).set(headerUpdate).where(eq(procurementDocumentsTable.id, docId));

    // Replace all items with snapshot items
    await db.delete(documentItemsTable).where(eq(documentItemsTable.documentId, docId));

    if (items.length > 0) {
      await db.insert(documentItemsTable).values(
        items.map(item => {
          const calc = calcItem(item);
          return {
            documentId: docId,
            itemNo: item.itemNo,
            itemType: item.itemType ?? null,
            description: item.description,
            specification: item.remark ?? item.specification ?? null,
            qty: String(item.qty ?? 1),
            unit: item.unit ?? null,
            unitPrice: String(item.unitPrice ?? 0),
            subtotal: String(calc.subtotal),
            ppnApplicable: Boolean(item.ppnApplicable),
            ppnRate: String(item.ppnRate ?? 11),
            ppnAmount: String(calc.ppnAmount),
            pphApplicable: Boolean(item.pphApplicable),
            pphType: item.pphType ?? null,
            pphRate: String(item.pphRate ?? 0),
            pphAmount: String(calc.pphAmount),
            totalAfterTax: String(calc.totalAfterTax),
            notes: item.notes ?? null,
          };
        })
      );
    }

    // Recalculate document totals
    const allItems = await db.select().from(documentItemsTable).where(eq(documentItemsTable.documentId, docId));
    let totalBeforeTax = 0, totalPpn = 0, totalPph = 0;
    for (const i of allItems) {
      totalBeforeTax += Number(i.subtotal);
      totalPpn += Number(i.ppnAmount);
      totalPph += Number(i.pphAmount);
    }
    const grandTotal = totalBeforeTax + totalPpn;
    const netPayable = grandTotal - totalPph;
    await db.update(procurementDocumentsTable).set({
      totalBeforeTax: String(totalBeforeTax),
      totalPpn: String(totalPpn),
      totalPph: String(totalPph),
      grandTotal: String(grandTotal),
      netPayable: String(netPayable),
    }).where(eq(procurementDocumentsTable.id, docId));

    // Mark revision approved
    const [updatedRev] = await db
      .update(documentRevisionsTable)
      .set({
        status: "approved",
        reviewedBy: caller.id,
        reviewedAt: new Date(),
        reviewNote: req.body?.note ?? null,
        updatedAt: new Date(),
      })
      .where(eq(documentRevisionsTable.id, revId))
      .returning();

    await logDocEvent({
      documentId: docId,
      revisionId: revId,
      actionType: "REVISION_APPROVED",
      oldStatus: "submitted",
      newStatus: "approved",
      actorId: caller.id,
      note: req.body?.note ?? null,
      metadata: { newRevisionNo: headerUpdate.currentRevisionNo },
    });

    res.json(formatRevision(updatedRev));
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// ── POST /documents/:docId/revisions/:revId/reject ───────────────────────────

router.post("/:revId/reject", requireRole("superadmin", "admin"), async (req, res) => {
  try {
    const docId = Number(req.params.docId);
    const revId = Number(req.params.revId);
    const caller = req.user!;
    const doc = await loadDoc(docId, caller, res);
    if (!doc) return;
    const rev = await loadRevision(docId, revId, res);
    if (!rev) return;

    if (rev.status !== "submitted") {
      res.status(409).json({ error: "Conflict", message: `Revision cannot be rejected from status: ${rev.status}` });
      return;
    }

    const [updatedRev] = await db
      .update(documentRevisionsTable)
      .set({
        status: "rejected",
        reviewedBy: caller.id,
        reviewedAt: new Date(),
        reviewNote: req.body?.note ?? null,
        updatedAt: new Date(),
      })
      .where(eq(documentRevisionsTable.id, revId))
      .returning();

    // Document and currentRevisionNo remain UNCHANGED

    await logDocEvent({
      documentId: docId,
      revisionId: revId,
      actionType: "REVISION_REJECTED",
      oldStatus: "submitted",
      newStatus: "rejected",
      actorId: caller.id,
      note: req.body?.note ?? null,
    });

    res.json(formatRevision(updatedRev));
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

export default router;
