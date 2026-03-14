import { Router } from "express";
import { db, procurementDocumentsTable, vendorsTable, auditLogsTable, documentItemsTable, usersTable, sheetsExportLogsTable } from "@workspace/db";
import { eq, and, or, ilike, desc, isNull } from "drizzle-orm";
import { requireAuth } from "../lib/auth.js";
import { isGoogleSheetsConnected, createSpreadsheet, ensureSheet, clearAndWriteSheet } from "../lib/google-sheets.js";

const router = Router();
router.use(requireAuth);

function fmtDate(val: any): string {
  if (!val) return "";
  try {
    const d = new Date(val);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch { return String(val); }
}

function nowLabel(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fmtNum(val: any): number {
  const n = parseFloat(val);
  return isNaN(n) ? 0 : n;
}

// ─── Build export rows for each module ───────────────────────────────────────

async function exportDocuments(caller: any, filters: any): Promise<{ headers: string[]; rows: any[][] }> {
  const conditions: any[] = [];
  if (caller.roleSlug !== "superadmin" && caller.tenantId) {
    conditions.push(eq(procurementDocumentsTable.tenantId, caller.tenantId));
  }
  if (filters.search) {
    const like = `%${filters.search}%`;
    conditions.push(or(
      ilike(procurementDocumentsTable.subject, like),
      ilike(procurementDocumentsTable.documentNo, like),
      ilike(vendorsTable.vendorName, like),
      ilike(procurementDocumentsTable.requesterName, like),
      ilike(usersTable.name, like),
    ));
  }
  if (filters.status) conditions.push(eq(procurementDocumentsTable.status, filters.status));
  if (filters.documentType) conditions.push(eq(procurementDocumentsTable.documentType, filters.documentType));

  const where = conditions.length ? and(...conditions) : undefined;

  const rows = await db.select({
    doc: procurementDocumentsTable,
    vendor: { vendorName: vendorsTable.vendorName },
    creator: { name: usersTable.name },
  })
    .from(procurementDocumentsTable)
    .leftJoin(vendorsTable, eq(procurementDocumentsTable.vendorId, vendorsTable.id))
    .leftJoin(usersTable, eq(procurementDocumentsTable.createdBy, usersTable.id))
    .where(where)
    .orderBy(desc(procurementDocumentsTable.createdAt));

  const headers = ["Document No", "Type", "Subject", "Requester", "Created By", "Vendor", "Status", "Total", "Total PPN", "Note", "Revision No", "Created At", "Updated At"];
  const data = rows.map(r => [
    r.doc.documentNo,
    r.doc.documentType,
    r.doc.subject,
    r.doc.requesterName ?? "",
    r.creator?.name ?? "",
    r.vendor?.vendorName ?? "",
    r.doc.status,
    fmtNum(r.doc.grandTotal),
    fmtNum(r.doc.totalPpn),
    r.doc.notes ?? "",
    r.doc.currentRevisionNo,
    fmtDate(r.doc.createdAt),
    fmtDate(r.doc.updatedAt),
  ]);

  return { headers, rows: data };
}

async function exportDocumentItems(caller: any, filters: any): Promise<{ headers: string[]; rows: any[][] }> {
  const docConditions: any[] = [];
  if (caller.roleSlug !== "superadmin" && caller.tenantId) {
    docConditions.push(eq(procurementDocumentsTable.tenantId, caller.tenantId));
  }
  if (filters.status) docConditions.push(eq(procurementDocumentsTable.status, filters.status));
  if (filters.documentType) docConditions.push(eq(procurementDocumentsTable.documentType, filters.documentType));
  const docWhere = docConditions.length ? and(...docConditions) : undefined;

  const rows = await db.select({
    documentNo: procurementDocumentsTable.documentNo,
    item: documentItemsTable,
  })
    .from(documentItemsTable)
    .innerJoin(procurementDocumentsTable, eq(documentItemsTable.documentId, procurementDocumentsTable.id))
    .where(docWhere)
    .orderBy(procurementDocumentsTable.documentNo, documentItemsTable.itemNo);

  const headers = ["Document No", "Item No", "Description", "Remark", "Qty", "Unit", "Unit Price", "Subtotal", "PPN Amount", "PPh Amount", "Net Amount"];
  const data = rows.map(r => [
    r.documentNo,
    r.item.itemNo,
    r.item.description,
    r.item.specification ?? "",
    fmtNum(r.item.qty),
    r.item.unit ?? "",
    fmtNum(r.item.unitPrice),
    fmtNum(r.item.subtotal),
    fmtNum(r.item.ppnAmount),
    fmtNum(r.item.pphAmount),
    fmtNum(r.item.totalAfterTax),
  ]);
  return { headers, rows: data };
}

async function exportVendors(caller: any, filters: any): Promise<{ headers: string[]; rows: any[][] }> {
  let whereClause: any;
  if (caller.roleSlug === "superadmin") {
    whereClause = undefined;
  } else {
    whereClause = or(eq(vendorsTable.tenantId, caller.tenantId!), isNull(vendorsTable.tenantId));
    if (filters.search) {
      const like = `%${filters.search}%`;
      whereClause = and(whereClause, or(ilike(vendorsTable.vendorCode, like), ilike(vendorsTable.vendorName, like)));
    }
  }

  const rows = await db.select().from(vendorsTable).where(whereClause).orderBy(vendorsTable.vendorCode);

  const headers = ["Vendor Code", "Vendor Name", "Type", "Category", "PIC Name", "Phone", "Email", "NPWP", "Payment Terms", "Bank Name", "Account Number", "Status", "Created At"];
  const data = rows.map(v => [
    v.vendorCode ?? "",
    v.vendorName,
    v.vendorType ?? "",
    v.category ?? "",
    v.picName ?? "",
    v.phone ?? "",
    v.email ?? "",
    v.npwp ?? "",
    v.paymentTerms ?? "",
    v.bankName ?? "",
    v.accountNumber ?? "",
    v.isActive ? "Active" : "Inactive",
    fmtDate(v.createdAt),
  ]);
  return { headers, rows: data };
}

async function exportAuditLogs(caller: any, filters: any): Promise<{ headers: string[]; rows: any[][] }> {
  const conditions: any[] = [];
  if (caller.roleSlug === "admin" && caller.tenantId) {
    conditions.push(eq(auditLogsTable.tenantId, caller.tenantId));
  }
  const where = conditions.length ? and(...conditions) : undefined;

  const rows = await db.select({
    log: auditLogsTable,
    user: { name: usersTable.name },
  })
    .from(auditLogsTable)
    .leftJoin(usersTable, eq(auditLogsTable.userId, usersTable.id))
    .where(where)
    .orderBy(desc(auditLogsTable.createdAt));

  const headers = ["Timestamp", "Module", "Action Type", "Entity ID", "Actor", "Note"];
  const data = rows.map(r => [
    fmtDate(r.log.createdAt),
    r.log.entityType,
    r.log.action,
    r.log.entityId ?? "",
    r.user?.name ?? "",
    r.log.description ?? "",
  ]);
  return { headers, rows: data };
}

// ─── POST /api/sheets/export ──────────────────────────────────────────────────

router.post("/export", async (req, res) => {
  const caller = req.user!;

  if (caller.roleSlug === "ga") {
    res.status(403).json({ error: "Forbidden", message: "GA role cannot perform Google Sheets export." });
    return;
  }

  const { module, filters = {}, spreadsheetId: providedSpreadsheetId } = req.body ?? {};
  const MODULES = ["documents", "vendors", "audit_logs", "document_items"];

  if (!module || !MODULES.includes(module)) {
    res.status(400).json({ error: "Bad Request", message: `module must be one of: ${MODULES.join(", ")}` });
    return;
  }

  const connected = await isGoogleSheetsConnected();
  if (!connected) {
    res.status(503).json({
      error: "Not Connected",
      message: "Google Sheets integration is not connected. Please connect your Google account via the integration settings.",
    });
    return;
  }

  let exportData: { headers: string[]; rows: any[][] };
  const moduleLabels: Record<string, string> = {
    documents: "Procurement Documents",
    vendors: "Vendors",
    audit_logs: "Audit Logs",
    document_items: "Document Items",
  };

  try {
    switch (module) {
      case "documents":
        exportData = await exportDocuments(caller, filters);
        break;
      case "vendors":
        exportData = await exportVendors(caller, filters);
        break;
      case "audit_logs":
        exportData = await exportAuditLogs(caller, filters);
        break;
      case "document_items":
        exportData = await exportDocumentItems(caller, filters);
        break;
      default:
        res.status(400).json({ error: "Bad Request", message: "Unknown module" });
        return;
    }
  } catch (err: any) {
    console.error("[sheets/export] Data fetch error:", err);
    await db.insert(sheetsExportLogsTable).values({
      tenantId: caller.tenantId ?? null,
      triggeredBy: caller.id,
      module,
      rowCount: 0,
      status: "failure",
      errorMessage: err.message,
    });
    res.status(500).json({ error: "Export Failed", message: "Failed to fetch data for export." });
    return;
  }

  const sheetTitle = moduleLabels[module];
  const spreadsheetTitle = `ProcureX Export — ${sheetTitle} — ${nowLabel()}`;

  let spreadsheetId: string;
  let spreadsheetUrl: string;

  try {
    if (providedSpreadsheetId) {
      spreadsheetId = providedSpreadsheetId;
      spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}`;
      await ensureSheet(spreadsheetId, sheetTitle);
    } else {
      const created = await createSpreadsheet(spreadsheetTitle, sheetTitle);
      spreadsheetId = created.spreadsheetId;
      spreadsheetUrl = created.url;
    }

    await clearAndWriteSheet(spreadsheetId, sheetTitle, exportData.headers, exportData.rows);
  } catch (err: any) {
    console.error("[sheets/export] Sheets API error:", err);
    await db.insert(sheetsExportLogsTable).values({
      tenantId: caller.tenantId ?? null,
      triggeredBy: caller.id,
      module,
      rowCount: exportData.rows.length,
      status: "failure",
      errorMessage: err.message,
    });
    res.status(502).json({ error: "Google Sheets Error", message: err.message });
    return;
  }

  await db.insert(sheetsExportLogsTable).values({
    tenantId: caller.tenantId ?? null,
    triggeredBy: caller.id,
    module,
    rowCount: exportData.rows.length,
    spreadsheetId,
    spreadsheetUrl,
    status: "success",
  });

  res.json({
    message: "Export successful",
    rowCount: exportData.rows.length,
    spreadsheetId,
    spreadsheetUrl,
  });
});

export default router;
