import { Router } from "express";
import { db, procurementDocumentsTable, documentItemsTable, approvalLogsTable, documentSequencesTable, vendorsTable, usersTable, tenantsTable } from "@workspace/db";
import { eq, and, or, ilike, count, desc, sql } from "drizzle-orm";
import { requireAuth, requireRole } from "../lib/auth.js";
import { logAudit } from "../lib/audit.js";
import { logDocEvent } from "../lib/doc-log.js";
import { z } from "zod";

const router = Router();
router.use(requireAuth);

const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

async function generateDocumentNo(tenantId: number, documentType: string, branchCode: string, tenantCode: string): Promise<string> {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;

  // Atomically increment counter
  const result = await db.execute(sql`
    INSERT INTO document_sequences (tenant_id, document_type, year, counter)
    VALUES (${tenantId}, ${documentType}, ${year}, 1)
    ON CONFLICT ON CONSTRAINT doc_seq_unique
    DO UPDATE SET counter = document_sequences.counter + 1
    RETURNING counter
  `);
  const counter = (result.rows[0] as any).counter;
  const paddedCounter = String(counter).padStart(4, "0");
  return `${documentType}/${tenantCode}/${branchCode}/${ROMAN[month]}/${year}/${paddedCounter}`;
}

function formatDoc(doc: any, items: any[] = [], vendor: any = null, creator: any = null, approver: any = null) {
  const d = {
    ...doc,
    issueDate: doc.issueDate instanceof Date ? doc.issueDate.toISOString() : doc.issueDate,
    submittedAt: doc.submittedAt instanceof Date ? doc.submittedAt.toISOString() : doc.submittedAt,
    approvedAt: doc.approvedAt instanceof Date ? doc.approvedAt.toISOString() : doc.approvedAt,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : doc.createdAt,
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : doc.updatedAt,
    items: items.map(i => ({
      ...i,
      remark: i.specification ?? null,
      createdAt: i.createdAt instanceof Date ? i.createdAt.toISOString() : i.createdAt,
    })),
    vendor: vendor ? { id: vendor.id, vendorName: vendor.vendorName, vendorCode: vendor.vendorCode, city: vendor.city } : null,
    creator: creator ? { id: creator.id, name: creator.name } : null,
    approver: approver ? { id: approver.id, name: approver.name } : null,
  };
  return d;
}

function applyTenantFilter(caller: any, conditions: any[]) {
  if (caller.roleSlug !== "superadmin") {
    if (!caller.tenantId) return false;
    conditions.push(eq(procurementDocumentsTable.tenantId, caller.tenantId));
  }
  return true;
}

const DocumentBody = z.object({
  documentType: z.enum(["SPK", "PO"]),
  issueDate: z.string().optional(),
  vendorId: z.number().optional().nullable(),
  requesterDepartment: z.string().optional().nullable(),
  requesterName: z.string().optional().nullable(),
  branchCode: z.string().optional().nullable(),
  subject: z.string().min(1),
  currency: z.string().optional().default("IDR"),
  paymentTerms: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

const ItemBody = z.object({
  itemNo: z.number().int().min(1),
  itemType: z.string().optional().nullable(),
  description: z.string().min(1),
  remark: z.string().optional().nullable(),
  specification: z.string().optional().nullable(),
  qty: z.number().min(0).default(1),
  unit: z.string().optional().nullable(),
  unitPrice: z.number().min(0).default(0),
  ppnApplicable: z.boolean().default(false),
  ppnRate: z.number().min(0).max(100).default(11),
  pphApplicable: z.boolean().default(false),
  pphType: z.string().optional().nullable(),
  pphRate: z.number().min(0).max(100).default(0),
  notes: z.string().optional().nullable(),
});

function calcItem(item: z.infer<typeof ItemBody>) {
  const subtotal = item.qty * item.unitPrice;
  const ppnAmount = item.ppnApplicable ? (subtotal * item.ppnRate) / 100 : 0;
  const pphAmount = item.pphApplicable ? (subtotal * item.pphRate) / 100 : 0;
  const totalAfterTax = subtotal + ppnAmount - pphAmount;
  return { subtotal, ppnAmount, pphAmount, totalAfterTax };
}

async function recalcDocTotals(documentId: number) {
  const items = await db.select().from(documentItemsTable).where(eq(documentItemsTable.documentId, documentId));
  let totalBeforeTax = 0, totalPpn = 0, totalPph = 0;
  for (const i of items) {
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
    updatedAt: new Date(),
  }).where(eq(procurementDocumentsTable.id, documentId));
}

// GET /documents — All roles; tenant-scoped
router.get("/", async (req, res) => {
  try {
    const caller = req.user!;
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    const conditions: any[] = [];

    if (!applyTenantFilter(caller, conditions)) {
      res.json({ data: [], total: 0, page, limit });
      return;
    }

    const { search, status, documentType } = req.query as any;
    if (search) {
      const likeTerm = `%${search}%`;
      conditions.push(or(
        ilike(procurementDocumentsTable.subject, likeTerm),
        ilike(procurementDocumentsTable.documentNo, likeTerm),
        ilike(vendorsTable.vendorName, likeTerm),
        ilike(procurementDocumentsTable.requesterName, likeTerm),
        ilike(usersTable.name, likeTerm),
        sql`EXISTS (SELECT 1 FROM approval_logs al WHERE al.document_id = ${procurementDocumentsTable.id} AND al.note ILIKE ${likeTerm})`,
      ));
    }
    if (status) conditions.push(eq(procurementDocumentsTable.status, status));
    if (documentType) conditions.push(eq(procurementDocumentsTable.documentType, documentType));

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [rows, totalResult] = await Promise.all([
      db.select({
        doc: procurementDocumentsTable,
        vendor: vendorsTable,
        creator: { id: usersTable.id, name: usersTable.name },
        statusNote: sql<string | null>`(
          SELECT al.note FROM approval_logs al
          WHERE al.document_id = ${procurementDocumentsTable.id}
          AND al.action = CASE
            WHEN ${procurementDocumentsTable.status} = 'rejected' THEN 'rejected'
            WHEN ${procurementDocumentsTable.status} = 'cancelled' THEN 'cancelled'
            WHEN ${procurementDocumentsTable.status} = 'revision_requested' THEN 'revision_requested'
            ELSE NULL
          END
          ORDER BY al.action_at DESC LIMIT 1
        )`,
      })
        .from(procurementDocumentsTable)
        .leftJoin(vendorsTable, eq(procurementDocumentsTable.vendorId, vendorsTable.id))
        .leftJoin(usersTable, eq(procurementDocumentsTable.createdBy, usersTable.id))
        .where(where)
        .limit(limit).offset(offset)
        .orderBy(desc(procurementDocumentsTable.createdAt)),
      db.select({ count: count() })
        .from(procurementDocumentsTable)
        .leftJoin(vendorsTable, eq(procurementDocumentsTable.vendorId, vendorsTable.id))
        .where(where),
    ]);

    res.json({
      data: rows.map(r => ({ ...formatDoc(r.doc, [], r.vendor, r.creator), statusNote: r.statusNote ?? null })),
      total: Number(totalResult[0]?.count ?? 0),
      page,
      limit,
    });
  } catch (err: any) {
    console.error(err);
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// POST /documents — All authenticated roles can create a draft
router.post("/", async (req, res) => {
  try {
    const body = DocumentBody.parse(req.body);
    const caller = req.user!;

    if (!caller.tenantId && caller.roleSlug !== "superadmin") {
      res.status(403).json({ error: "Forbidden", message: "No tenant associated with your account." });
      return;
    }

    const tenantId = caller.tenantId ?? (req.body.tenantId as number);
    if (!tenantId) {
      res.status(400).json({ error: "Bad Request", message: "tenantId is required." });
      return;
    }

    const [tenant] = await db.select().from(tenantsTable).where(eq(tenantsTable.id, tenantId)).limit(1);
    const branchCode = body.branchCode || tenant?.defaultBranchCode || "HQ";
    const tenantCode = tenant?.code || "SYS";

    const documentNo = await generateDocumentNo(tenantId, body.documentType, branchCode, tenantCode);

    const [doc] = await db.insert(procurementDocumentsTable).values({
      tenantId,
      documentType: body.documentType,
      documentNo,
      issueDate: body.issueDate ? new Date(body.issueDate) : new Date(),
      vendorId: body.vendorId ?? null,
      requesterDepartment: body.requesterDepartment ?? null,
      requesterName: body.requesterName ?? null,
      branchCode,
      subject: body.subject,
      currency: body.currency ?? "IDR",
      paymentTerms: body.paymentTerms ?? null,
      notes: body.notes ?? null,
      status: "draft",
      createdBy: caller.id,
    }).returning();

    await logAudit(caller, "created", "document", doc.id, `Created ${doc.documentType} ${doc.documentNo}`);
    await logDocEvent({ documentId: doc.id, actionType: "DOCUMENT_CREATED", newStatus: "draft", actorId: caller.id });
    res.status(201).json(formatDoc(doc));
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// GET /documents/:id — All roles; tenant isolation
router.get("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const caller = req.user!;

    const [row] = await db.select({
      doc: procurementDocumentsTable,
      vendor: vendorsTable,
    })
      .from(procurementDocumentsTable)
      .leftJoin(vendorsTable, eq(procurementDocumentsTable.vendorId, vendorsTable.id))
      .where(eq(procurementDocumentsTable.id, id))
      .limit(1);

    if (!row) {
      res.status(404).json({ error: "Not Found" });
      return;
    }

    if (caller.roleSlug !== "superadmin" && row.doc.tenantId !== caller.tenantId) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    const items = await db.select().from(documentItemsTable).where(eq(documentItemsTable.documentId, id)).orderBy(documentItemsTable.itemNo);
    const approvalLogs = await db.select({
      log: approvalLogsTable,
      user: { id: usersTable.id, name: usersTable.name },
    })
      .from(approvalLogsTable)
      .leftJoin(usersTable, eq(approvalLogsTable.actionBy, usersTable.id))
      .where(eq(approvalLogsTable.documentId, id))
      .orderBy(desc(approvalLogsTable.actionAt));

    let creator = null, approver = null;
    if (row.doc.createdBy) {
      const [u] = await db.select().from(usersTable).where(eq(usersTable.id, row.doc.createdBy)).limit(1);
      creator = u ?? null;
    }
    if (row.doc.approvedBy) {
      const [u] = await db.select().from(usersTable).where(eq(usersTable.id, row.doc.approvedBy)).limit(1);
      approver = u ?? null;
    }

    res.json({
      ...formatDoc(row.doc, items, row.vendor, creator, approver),
      approvalLogs: approvalLogs.map(l => ({
        ...l.log,
        actionAt: l.log.actionAt instanceof Date ? l.log.actionAt.toISOString() : l.log.actionAt,
        actionByUser: l.user,
      })),
    });
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// PUT /documents/:id — Edit draft (only if draft/revision_requested/revised, and only by creator or admin+)
router.put("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const body = DocumentBody.partial().parse(req.body);
    const caller = req.user!;

    const [doc] = await db.select().from(procurementDocumentsTable).where(eq(procurementDocumentsTable.id, id)).limit(1);
    if (!doc) {
      res.status(404).json({ error: "Not Found" });
      return;
    }

    if (caller.roleSlug !== "superadmin" && doc.tenantId !== caller.tenantId) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    const editableStatuses = ["draft", "revision_requested", "revised"];
    if (!editableStatuses.includes(doc.status)) {
      res.status(409).json({ error: "Conflict", message: `Cannot edit a document with status: ${doc.status}` });
      return;
    }

    // GA can only edit their own documents
    if (caller.roleSlug === "ga" && doc.createdBy !== caller.id) {
      res.status(403).json({ error: "Forbidden", message: "You can only edit documents you created." });
      return;
    }

    const [updated] = await db.update(procurementDocumentsTable).set({
      ...body,
      issueDate: body.issueDate ? new Date(body.issueDate) : undefined,
      updatedAt: new Date(),
    }).where(eq(procurementDocumentsTable.id, id)).returning();

    await logAudit(caller, "updated", "document", id, `Updated ${doc.documentType} ${doc.documentNo}`);
    await logDocEvent({ documentId: id, actionType: "HEADER_UPDATED", actorId: caller.id });
    res.json(formatDoc(updated));
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// POST /documents/:id/submit — Submit for approval
router.post("/:id/submit", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const caller = req.user!;

    const [doc] = await db.select().from(procurementDocumentsTable).where(eq(procurementDocumentsTable.id, id)).limit(1);
    if (!doc) {
      res.status(404).json({ error: "Not Found" });
      return;
    }
    if (caller.roleSlug !== "superadmin" && doc.tenantId !== caller.tenantId) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    if (caller.roleSlug === "ga" && doc.createdBy !== caller.id) {
      res.status(403).json({ error: "Forbidden", message: "You can only submit documents you created." });
      return;
    }

    const submittableStatuses = ["draft", "revision_requested", "revised"];
    if (!submittableStatuses.includes(doc.status)) {
      res.status(409).json({ error: "Conflict", message: `Document cannot be submitted from status: ${doc.status}` });
      return;
    }

    const prevStatus = doc.status;
    const newStatus = doc.status === "revision_requested" ? "revised" : "submitted";

    const [updated] = await db.update(procurementDocumentsTable).set({
      status: newStatus,
      submittedAt: new Date(),
      updatedAt: new Date(),
    }).where(eq(procurementDocumentsTable.id, id)).returning();

    await db.insert(approvalLogsTable).values({
      documentId: id,
      action: "submitted",
      actionBy: caller.id,
      note: req.body?.note ?? null,
      previousStatus: prevStatus,
      newStatus,
    });

    await logAudit(caller, "submitted", "document", id, `Submitted ${doc.documentType} ${doc.documentNo}`);
    await logDocEvent({ documentId: id, actionType: "DOCUMENT_SUBMITTED", oldStatus: prevStatus, newStatus, actorId: caller.id });
    res.json(formatDoc(updated));
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// POST /documents/:id/approve — Admin and Superadmin only
router.post("/:id/approve", requireRole("superadmin", "admin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const caller = req.user!;
    const { note } = req.body ?? {};

    const [doc] = await db.select().from(procurementDocumentsTable).where(eq(procurementDocumentsTable.id, id)).limit(1);
    if (!doc) {
      res.status(404).json({ error: "Not Found" });
      return;
    }
    if (caller.roleSlug !== "superadmin" && doc.tenantId !== caller.tenantId) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    const approvableStatuses = ["submitted", "revised"];
    if (!approvableStatuses.includes(doc.status)) {
      res.status(409).json({ error: "Conflict", message: `Cannot approve document with status: ${doc.status}` });
      return;
    }

    const [updated] = await db.update(procurementDocumentsTable).set({
      status: "approved",
      approvedBy: caller.id,
      approvedAt: new Date(),
      updatedAt: new Date(),
    }).where(eq(procurementDocumentsTable.id, id)).returning();

    await db.insert(approvalLogsTable).values({
      documentId: id,
      action: "approved",
      actionBy: caller.id,
      note: note ?? null,
      previousStatus: doc.status,
      newStatus: "approved",
    });

    await logAudit(caller, "approved", "document", id, `Approved ${doc.documentType} ${doc.documentNo}`);
    await logDocEvent({ documentId: id, actionType: "DOCUMENT_APPROVED", oldStatus: doc.status, newStatus: "approved", actorId: caller.id, note: note ?? null });
    res.json(formatDoc(updated));
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// POST /documents/:id/reject — Admin and Superadmin only
router.post("/:id/reject", requireRole("superadmin", "admin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const caller = req.user!;
    const { note } = req.body ?? {};

    const [doc] = await db.select().from(procurementDocumentsTable).where(eq(procurementDocumentsTable.id, id)).limit(1);
    if (!doc) {
      res.status(404).json({ error: "Not Found" });
      return;
    }
    if (caller.roleSlug !== "superadmin" && doc.tenantId !== caller.tenantId) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    if (!["submitted", "revised"].includes(doc.status)) {
      res.status(409).json({ error: "Conflict", message: `Cannot reject document with status: ${doc.status}` });
      return;
    }

    const [updated] = await db.update(procurementDocumentsTable).set({
      status: "rejected",
      updatedAt: new Date(),
    }).where(eq(procurementDocumentsTable.id, id)).returning();

    await db.insert(approvalLogsTable).values({
      documentId: id,
      action: "rejected",
      actionBy: caller.id,
      note: note ?? null,
      previousStatus: doc.status,
      newStatus: "rejected",
    });

    await logAudit(caller, "rejected", "document", id, `Rejected ${doc.documentType} ${doc.documentNo}`);
    await logDocEvent({ documentId: id, actionType: "DOCUMENT_REJECTED", oldStatus: doc.status, newStatus: "rejected", actorId: caller.id, note: note ?? null });
    res.json(formatDoc(updated));
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// POST /documents/:id/request-revision — Admin and Superadmin only; note required
router.post("/:id/request-revision", requireRole("superadmin", "admin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const caller = req.user!;
    const { note } = req.body ?? {};

    if (!note || String(note).trim() === "") {
      res.status(400).json({ error: "Bad Request", message: "A revision note is required." });
      return;
    }

    const [doc] = await db.select().from(procurementDocumentsTable).where(eq(procurementDocumentsTable.id, id)).limit(1);
    if (!doc) {
      res.status(404).json({ error: "Not Found" });
      return;
    }
    if (caller.roleSlug !== "superadmin" && doc.tenantId !== caller.tenantId) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    if (!["submitted", "revised"].includes(doc.status)) {
      res.status(409).json({ error: "Conflict", message: `Cannot request revision on document with status: ${doc.status}` });
      return;
    }

    const [updated] = await db.update(procurementDocumentsTable).set({
      status: "revision_requested",
      updatedAt: new Date(),
    }).where(eq(procurementDocumentsTable.id, id)).returning();

    await db.insert(approvalLogsTable).values({
      documentId: id,
      action: "revision_requested",
      actionBy: caller.id,
      note,
      previousStatus: doc.status,
      newStatus: "revision_requested",
    });

    await logAudit(caller, "revision_requested", "document", id, `Revision requested for ${doc.documentType} ${doc.documentNo}`);
    res.json(formatDoc(updated));
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// POST /documents/:id/cancel — Admin+ only; GA cannot cancel; Superadmin can cancel any non-cancelled; Admin can cancel any non-cancelled in own tenant (including approved)
router.post("/:id/cancel", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const caller = req.user!;

    if (caller.roleSlug === "ga") {
      res.status(403).json({ error: "Forbidden", message: "GA users cannot cancel documents." });
      return;
    }

    const [doc] = await db.select().from(procurementDocumentsTable).where(eq(procurementDocumentsTable.id, id)).limit(1);
    if (!doc) {
      res.status(404).json({ error: "Not Found" });
      return;
    }
    if (caller.roleSlug !== "superadmin" && doc.tenantId !== caller.tenantId) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    if (doc.status === "cancelled") {
      res.status(409).json({ error: "Conflict", message: "Document is already cancelled." });
      return;
    }
    if (doc.status === "closed") {
      res.status(409).json({ error: "Conflict", message: "Cannot cancel a closed document." });
      return;
    }

    const [updated] = await db.update(procurementDocumentsTable).set({
      status: "cancelled",
      updatedAt: new Date(),
    }).where(eq(procurementDocumentsTable.id, id)).returning();

    await db.insert(approvalLogsTable).values({
      documentId: id,
      action: "cancelled",
      actionBy: caller.id,
      note: req.body.note ?? null,
      previousStatus: doc.status,
      newStatus: "cancelled",
    });

    await logAudit(caller, "cancelled", "document", id, `Cancelled ${doc.documentType} ${doc.documentNo}`);
    await logDocEvent({
      documentId: id,
      actorId: caller.id,
      action: "DOCUMENT_CANCELLED",
      oldStatus: doc.status,
      newStatus: "cancelled",
      note: req.body.note ?? undefined,
      metadata: { cancellationReason: req.body.note ?? null },
    });
    res.json(formatDoc(updated));
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// POST /documents/:id/pdf-generated — Audit log entry for PDF generation
router.post("/:id/pdf-generated", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const caller = req.user!;
    const [doc] = await db.select({ tenantId: procurementDocumentsTable.tenantId, documentNo: procurementDocumentsTable.documentNo, documentType: procurementDocumentsTable.documentType, status: procurementDocumentsTable.status, currentRevisionNo: procurementDocumentsTable.currentRevisionNo })
      .from(procurementDocumentsTable).where(eq(procurementDocumentsTable.id, id)).limit(1);
    if (!doc) { res.status(404).json({ error: "Not Found" }); return; }
    if (caller.roleSlug !== "superadmin" && doc.tenantId !== caller.tenantId) {
      res.status(403).json({ error: "Forbidden" }); return;
    }
    await logAudit(caller, "pdf_generated", "document", id,
      `Generated PDF for ${doc.documentType} ${doc.documentNo}${doc.currentRevisionNo > 0 ? ` Rev ${doc.currentRevisionNo}` : ""}`
    );
    await logDocEvent({
      documentId: id,
      actorId: caller.id,
      action: "PDF_GENERATED",
      note: `PDF generated — status: ${doc.status}, rev: ${doc.currentRevisionNo}`,
      metadata: {
        documentId: id,
        revisionNo: doc.currentRevisionNo,
        generatedBy: caller.id,
        generatedAt: new Date().toISOString(),
        documentStatus: doc.status,
        source: req.body.source ?? "unknown",
      },
    });
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// DELETE /documents/:id — Superadmin + Admin only; document must be Draft
router.delete("/:id", requireRole("admin", "superadmin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const caller = req.user!;

    const [doc] = await db.select().from(procurementDocumentsTable).where(eq(procurementDocumentsTable.id, id)).limit(1);
    if (!doc) {
      res.status(404).json({ error: "Not Found" });
      return;
    }
    if (caller.roleSlug !== "superadmin" && doc.tenantId !== caller.tenantId) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    if (doc.status !== "draft") {
      res.status(409).json({ error: "Conflict", message: "Only Draft documents can be deleted." });
      return;
    }

    // Write audit log before deletion (audit_logs has no FK to documents)
    await logAudit(caller, "deleted", "document", id, `Permanently deleted ${doc.documentType} ${doc.documentNo}`);

    // All related tables (items, approval_logs, document_revisions, document_logs, realizations) cascade automatically
    await db.delete(procurementDocumentsTable).where(eq(procurementDocumentsTable.id, id));

    res.json({ success: true, message: "Document deleted." });
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

// ── Document Items ──────────────────────────────────────────────────────────

async function assertDocEditAccess(id: number, caller: any, res: any): Promise<any | null> {
  const [doc] = await db.select().from(procurementDocumentsTable).where(eq(procurementDocumentsTable.id, id)).limit(1);
  if (!doc) {
    res.status(404).json({ error: "Not Found", message: "Document not found." });
    return null;
  }
  if (caller.roleSlug !== "superadmin" && doc.tenantId !== caller.tenantId) {
    res.status(403).json({ error: "Forbidden" });
    return null;
  }
  const editableStatuses = ["draft", "revision_requested", "revised"];
  if (!editableStatuses.includes(doc.status)) {
    res.status(409).json({ error: "Conflict", message: `Cannot modify items on a document with status: ${doc.status}` });
    return null;
  }
  if (caller.roleSlug === "ga" && doc.createdBy !== caller.id) {
    res.status(403).json({ error: "Forbidden", message: "You can only modify items on documents you created." });
    return null;
  }
  return doc;
}

router.post("/:id/items", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const caller = req.user!;
    const doc = await assertDocEditAccess(id, caller, res);
    if (!doc) return;

    const body = ItemBody.parse(req.body);
    const calc = calcItem(body);

    const [item] = await db.insert(documentItemsTable).values({
      documentId: id,
      itemNo: body.itemNo,
      itemType: body.itemType ?? null,
      description: body.description,
      specification: body.remark ?? body.specification ?? null,
      qty: String(body.qty),
      unit: body.unit ?? null,
      unitPrice: String(body.unitPrice),
      subtotal: String(calc.subtotal),
      ppnApplicable: body.ppnApplicable,
      ppnRate: String(body.ppnRate),
      ppnAmount: String(calc.ppnAmount),
      pphApplicable: body.pphApplicable,
      pphType: body.pphType ?? null,
      pphRate: String(body.pphRate),
      pphAmount: String(calc.pphAmount),
      totalAfterTax: String(calc.totalAfterTax),
      notes: body.notes ?? null,
    }).returning();

    await recalcDocTotals(id);
    await logDocEvent({ documentId: id, actionType: "ITEM_ADDED", actorId: caller.id, metadata: { itemId: item.id, description: body.description } });
    res.status(201).json(item);
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

router.put("/:id/items/:itemId", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const itemId = Number(req.params.itemId);
    const caller = req.user!;
    const doc = await assertDocEditAccess(id, caller, res);
    if (!doc) return;

    const body = ItemBody.parse(req.body);
    const calc = calcItem(body);

    const [item] = await db.update(documentItemsTable).set({
      itemNo: body.itemNo,
      itemType: body.itemType ?? null,
      description: body.description,
      specification: body.remark ?? body.specification ?? null,
      qty: String(body.qty),
      unit: body.unit ?? null,
      unitPrice: String(body.unitPrice),
      subtotal: String(calc.subtotal),
      ppnApplicable: body.ppnApplicable,
      ppnRate: String(body.ppnRate),
      ppnAmount: String(calc.ppnAmount),
      pphApplicable: body.pphApplicable,
      pphType: body.pphType ?? null,
      pphRate: String(body.pphRate),
      pphAmount: String(calc.pphAmount),
      totalAfterTax: String(calc.totalAfterTax),
      notes: body.notes ?? null,
    }).where(and(eq(documentItemsTable.id, itemId), eq(documentItemsTable.documentId, id))).returning();

    if (!item) {
      res.status(404).json({ error: "Not Found" });
      return;
    }

    await recalcDocTotals(id);
    await logDocEvent({ documentId: id, actionType: "ITEM_UPDATED", actorId: caller.id, metadata: { itemId } });
    res.json(item);
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

router.delete("/:id/items/:itemId", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const itemId = Number(req.params.itemId);
    const caller = req.user!;
    const doc = await assertDocEditAccess(id, caller, res);
    if (!doc) return;

    await db.delete(documentItemsTable).where(and(eq(documentItemsTable.id, itemId), eq(documentItemsTable.documentId, id)));
    await recalcDocTotals(id);
    await logDocEvent({ documentId: id, actionType: "ITEM_REMOVED", actorId: caller.id, metadata: { itemId } });
    res.json({ message: "Item deleted" });
  } catch (err: any) {
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

export default router;
