import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { useParams } from "wouter";
import { format } from "date-fns";

const BASE = import.meta.env.BASE_URL;
const API = `${BASE}api`;

async function apiFetch(path: string) {
  try {
    return await customFetch(`${API}${path}`);
  } catch (err: any) {
    throw new Error(err.message || "Request failed");
  }
}

const PDF_ALLOWED = new Set(["draft", "submitted", "approved"]);
const PDF_BLOCKED_REASON: Record<string, string> = {
  rejected: "PDF cannot be generated for Rejected documents.",
  cancelled: "PDF cannot be generated for Cancelled documents.",
};

const SYSTEM_DEFAULT_TERMS = `1. Acceptance of Purchase Order / Work Order
By signing this Purchase Order / Work Order or commencing performance of the services or delivery of goods, the Vendor agrees to all terms and conditions stated in this document.

2. Scope of Work / Supply
The Vendor shall supply goods or perform services strictly in accordance with the specifications, quantities, scope, and descriptions stated in this Purchase Order / Work Order. Any deviation must receive prior written approval from the Company.

3. Price and Payment Terms
The price stated in this Purchase Order / Work Order shall be final unless otherwise agreed in writing. Payment will be made according to the payment terms stated in this document after satisfactory completion of goods/services and receipt of a valid invoice where applicable.

4. Down Payment
Any down payment made by the Company shall not release the Vendor from its obligation to complete the work or supply goods in accordance with this Purchase Order / Work Order.

5. Taxes
All applicable taxes shall be handled in accordance with the prevailing tax regulations of the Republic of Indonesia. The Company reserves the right to withhold applicable taxes including PPh in accordance with Indonesian tax law.

6. Delivery and Completion
The Vendor shall deliver goods or complete services within the agreed timeline stated in this document.

7. Inspection and Acceptance
The Company reserves the right to inspect the goods or services and reject any items not meeting the required specifications.

8. Changes or Revisions
Any modification to this Purchase Order / Work Order must be approved through an official written revision issued by the Company.

9. Liability
The Vendor shall be responsible for any loss, damage, or liability caused by negligence or failure to perform services properly.

10. Safety and Compliance
The Vendor must comply with all applicable safety regulations and operational requirements.

11. Termination
The Company reserves the right to terminate this Purchase Order / Work Order if the Vendor fails to perform its obligations.

12. Governing Law
This document shall be governed by the laws of the Republic of Indonesia. Any dispute shall first be resolved through mutual discussion.`;

function fmtIDR(val: string | number | null | undefined): string {
  const n = typeof val === "string" ? parseFloat(val) : (val ?? 0);
  if (!n && n !== 0) return "—";
  return new Intl.NumberFormat("id-ID", {
    style: "currency", currency: "IDR", maximumFractionDigits: 0,
  }).format(n);
}

function fmtDate(d: string | null | undefined) {
  if (!d) return "—";
  try { return format(new Date(d), "dd MMMM yyyy"); } catch { return d; }
}

function fmtNow() {
  try { return format(new Date(), "dd MMM yyyy HH:mm"); } catch { return new Date().toLocaleString(); }
}

export default function DocumentPDF() {
  const { id } = useParams<{ id: string }>();
  const source = new URLSearchParams(window.location.search).get("source") ?? "detail_page";
  const loggedRef = useRef(false);

  const { data: doc, isLoading: docLoading, isError: docError } = useQuery({
    queryKey: ["doc-pdf", id],
    queryFn: () => apiFetch(`/documents/${id}`),
  });
  const { data: letterheads } = useQuery({
    queryKey: ["letterheads-pdf"],
    queryFn: () => apiFetch("/settings/letterheads"),
    enabled: !!doc,
  });
  const { data: profile } = useQuery({
    queryKey: ["profile-pdf"],
    queryFn: () => apiFetch("/settings/profile"),
    enabled: !!doc,
  });

  const lh: any = Array.isArray(letterheads)
    ? (letterheads.find((l: any) => l.isDefault) ?? letterheads[0] ?? null)
    : null;

  useEffect(() => {
    if (doc && !loggedRef.current && PDF_ALLOWED.has(doc.status)) {
      loggedRef.current = true;
      customFetch(`${API}/documents/${id}/pdf-generated`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source }),
      }).catch(() => {});
    }
  }, [doc, id, source]);

  if (docLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-500">Loading document…</p>
        </div>
      </div>
    );
  }

  if (docError || !doc) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center max-w-md p-8">
          <p className="text-2xl font-bold text-red-600 mb-2">Document Not Found</p>
          <p className="text-gray-500">This document could not be loaded.</p>
          <button onClick={() => window.close()} className="mt-4 px-4 py-2 bg-gray-200 rounded-lg text-sm">Close</button>
        </div>
      </div>
    );
  }

  if (!PDF_ALLOWED.has(doc.status)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-lg p-8 text-center border border-red-100">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
            </svg>
          </div>
          <p className="text-xl font-bold text-gray-900 mb-2">PDF Not Available</p>
          <p className="text-gray-600 mb-6">{PDF_BLOCKED_REASON[doc.status] ?? "PDF generation is not allowed for this document status."}</p>
          <p className="text-sm text-gray-400 mb-6">Document: <span className="font-mono text-gray-600">{doc.documentNo}</span> — Status: <span className="font-semibold capitalize">{doc.status}</span></p>
          <button onClick={() => window.close()} className="px-6 py-2 bg-gray-900 text-white rounded-xl text-sm font-medium hover:bg-gray-700">Close</button>
        </div>
      </div>
    );
  }

  const revSuffix = doc.currentRevisionNo > 0 ? ` Rev ${doc.currentRevisionNo}` : "";
  const docNo = doc.documentNo + revSuffix;
  const docTypeLabel = doc.documentType === "SPK" ? "SURAT PERINTAH KERJA" : "PURCHASE ORDER";
  const isDraft = doc.status === "draft";
  const isSubmitted = doc.status === "submitted";
  const isApproved = doc.status === "approved";
  const items: any[] = doc.items ?? [];

  const logoPath = lh?.logoPath ?? (profile as any)?.logoPath ?? null;
  const logoUrl = logoPath ? `${BASE}api/storage${logoPath}` : null;
  const companyName = lh?.headerText ?? (profile as any)?.companyName ?? "";
  const companyAddress = lh?.address ?? (profile as any)?.address ?? "";
  const companyPhone = lh?.phone ?? (profile as any)?.phone ?? "";
  const companyNpwp = lh?.npwp ?? (profile as any)?.npwp ?? "";
  const companyEmail = lh?.email ?? (profile as any)?.email ?? "";
  const companyWebsite = (profile as any)?.website ?? "";

  const termsText: string = (profile as any)?.defaultTermsConditions?.trim()
    ? (profile as any).defaultTermsConditions.trim()
    : SYSTEM_DEFAULT_TERMS;

  const generatedAt = fmtNow();

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
        * { box-sizing: border-box; }
        body { font-family: 'Inter', sans-serif; background: #f5f5f5; margin: 0; }
        .page { background: white; width: 210mm; min-height: 297mm; margin: 0 auto; padding: 14mm 14mm 14mm 14mm; position: relative; }
        .watermark {
          position: fixed; top: 50%; left: 50%;
          transform: translate(-50%, -50%) rotate(-45deg);
          font-size: 96px; font-weight: 900; letter-spacing: 6px;
          color: rgba(180, 0, 0, 0.05); pointer-events: none;
          z-index: 1000; white-space: nowrap; user-select: none;
        }
        table { border-collapse: collapse; width: 100%; }
        th, td { font-size: 9pt; }
        .items-table th { background: #1e3a5f; color: white; padding: 6px 8px; text-align: left; }
        .items-table td { padding: 5px 8px; border-bottom: 1px solid #e5e7eb; }
        .items-table tr:nth-child(even) td { background: #f9fafb; }
        .items-table .num { text-align: right; }
        .totals-row td { padding: 3px 8px; font-size: 9pt; }
        .grand-total td { font-weight: 700; font-size: 10pt; border-top: 2px solid #1e3a5f; }
        .items-table tbody tr { page-break-inside: avoid; }
        .sig-block { page-break-inside: avoid; }
        .vendor-accept { page-break-inside: avoid; }
        .terms-section { page-break-before: auto; }
        .terms-text { white-space: pre-wrap; font-size: 9pt; line-height: 1.6; color: #374151; }
        @page {
          size: A4 portrait;
          margin: 25mm 20mm 22mm 20mm;
          @bottom-left {
            content: "Generated by ProcureX System  |  ${generatedAt}";
            font-size: 7pt;
            color: #9ca3af;
            font-family: 'Inter', sans-serif;
            border-top: 1px solid #e5e7eb;
            padding-top: 3px;
            width: 100%;
          }
          @bottom-right {
            content: "Page " counter(page) " of " counter(pages);
            font-size: 7pt;
            color: #9ca3af;
            font-family: 'Inter', sans-serif;
            white-space: nowrap;
          }
        }
        @media print {
          body { background: white; }
          .no-print { display: none !important; }
          .page { width: 100%; padding: 0; box-shadow: none; margin: 0; background: white; }
          .watermark { position: fixed; }
        }
      `}</style>

      {/* Print toolbar */}
      <div className="no-print sticky top-0 z-50 bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-4">
          <button onClick={() => window.history.back()} className="text-sm text-gray-500 hover:text-gray-800 flex items-center gap-1">
            ← Back
          </button>
          <span className="text-sm font-mono text-gray-700 font-medium">{docNo}</span>
          {isDraft && <span className="px-2 py-0.5 rounded text-xs font-bold bg-red-100 text-red-700">DRAFT</span>}
          {isSubmitted && <span className="px-2 py-0.5 rounded text-xs font-bold bg-amber-100 text-amber-700">PENDING APPROVAL</span>}
          {isApproved && <span className="px-2 py-0.5 rounded text-xs font-bold bg-green-100 text-green-700">APPROVED</span>}
        </div>
        <button
          onClick={() => window.print()}
          className="flex items-center gap-2 px-5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-sm font-semibold shadow-sm transition-colors"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
          </svg>
          Print / Save as PDF
        </button>
      </div>

      {/* Watermark for Draft / Submitted */}
      {(isDraft || isSubmitted) && (
        <div className="watermark">DRAFT DOCUMENT</div>
      )}


      {/* A4 Paper */}
      <div className="page">

        {/* ── Letterhead ──────────────────────────────────────── */}
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: "6px", paddingBottom: "10px", borderBottom: "3px solid #1e3a5f" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            {logoUrl && (
              <img
                src={logoUrl}
                alt="Company logo"
                style={{ height: "52px", width: "auto", objectFit: "contain" }}
                onError={e => { (e.target as HTMLImageElement).style.display = "none"; }}
              />
            )}
            <div>
              <div style={{ fontSize: "14pt", fontWeight: "700", color: "#1e3a5f", lineHeight: 1.2 }}>{companyName}</div>
              {companyAddress && (
                <div style={{ fontSize: "8pt", color: "#4b5563", marginTop: "2px" }}>{companyAddress}</div>
              )}
              {(companyPhone || companyNpwp) && (
                <div style={{ fontSize: "8pt", color: "#4b5563", marginTop: "2px" }}>
                  {companyPhone && `Tel: ${companyPhone}`}
                  {companyPhone && companyNpwp ? "  |  " : ""}
                  {companyNpwp && `NPWP: ${companyNpwp}`}
                </div>
              )}
              {(companyEmail || companyWebsite) && (
                <div style={{ fontSize: "8pt", color: "#4b5563", marginTop: "2px", flexWrap: "wrap", wordBreak: "break-word" }}>
                  {companyEmail && <span>📧 {companyEmail}</span>}
                  {companyEmail && companyWebsite ? <span style={{ margin: "0 6px" }}>|</span> : null}
                  {companyWebsite && <span>🌐 {companyWebsite}</span>}
                </div>
              )}
            </div>
          </div>
          {/* Document title block (right side) */}
          <div style={{ textAlign: "right", minWidth: "180px" }}>
            <div style={{ fontSize: "16pt", fontWeight: "900", color: "#1e3a5f", letterSpacing: "0.5px", lineHeight: 1.1 }}>{docTypeLabel}</div>
            <div style={{ fontFamily: "monospace", fontSize: "9pt", color: "#374151", marginTop: "3px", fontWeight: "600" }}>{docNo}</div>
            {doc.currentRevisionNo > 0 && (
              <div style={{ fontSize: "8pt", color: "#6b7280", marginTop: "1px" }}>Revision {doc.currentRevisionNo}</div>
            )}
            {isDraft && (
              <div style={{ marginTop: "4px", display: "inline-block", padding: "2px 10px", borderRadius: "4px", fontSize: "8pt", fontWeight: "700", background: "#fee2e2", color: "#b91c1c" }}>
                DRAFT
              </div>
            )}
            {isSubmitted && (
              <div style={{ marginTop: "4px", display: "inline-block", padding: "2px 10px", borderRadius: "4px", fontSize: "8pt", fontWeight: "700", background: "#fef3c7", color: "#92400e" }}>
                PENDING APPROVAL
              </div>
            )}
            {isApproved && (
              <div style={{ marginTop: "4px", display: "inline-block", padding: "2px 10px", borderRadius: "4px", fontSize: "8pt", fontWeight: "700", background: "#dcfce7", color: "#166534" }}>
                APPROVED
              </div>
            )}
          </div>
        </div>

        {/* ── Legal binding statement ──────────────────────────── */}
        <div style={{ margin: "8px 0", padding: "6px 10px", background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "4px", fontSize: "8pt", color: "#475569", fontStyle: "italic" }}>
          This {docTypeLabel} constitutes a binding agreement between the Company and the Vendor upon acceptance and/or commencement of work.
        </div>

        {/* ── Document Info ───────────────────────────────────── */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", margin: "10px 0" }}>
          <div style={{ background: "#f8fafc", borderRadius: "6px", padding: "10px 12px", border: "1px solid #e2e8f0" }}>
            <div style={{ fontSize: "7.5pt", fontWeight: "700", color: "#64748b", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "6px" }}>Vendor</div>
            {doc.vendor ? (
              <>
                <div style={{ fontSize: "10pt", fontWeight: "600", color: "#111827" }}>{doc.vendor.vendorName}</div>
                {doc.vendor.vendorCode && <div style={{ fontSize: "8pt", color: "#6b7280" }}>Code: {doc.vendor.vendorCode}</div>}
                {doc.vendor.city && <div style={{ fontSize: "8pt", color: "#6b7280" }}>{doc.vendor.city}</div>}
              </>
            ) : (
              <div style={{ fontSize: "9pt", color: "#9ca3af", fontStyle: "italic" }}>No vendor specified</div>
            )}
          </div>
          <div style={{ background: "#f8fafc", borderRadius: "6px", padding: "10px 12px", border: "1px solid #e2e8f0" }}>
            <div style={{ fontSize: "7.5pt", fontWeight: "700", color: "#64748b", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "6px" }}>Document Details</div>
            <table style={{ width: "100%" }}>
              <tbody>
                {[
                  ["Issue Date", fmtDate(doc.issueDate)],
                  ["Currency", doc.currency ?? "IDR"],
                  ["Payment Terms", doc.paymentTerms ?? "—"],
                  ["Requester", doc.requesterName ?? "—"],
                  ["Department", doc.requesterDepartment ?? "—"],
                  ["Branch", doc.branchCode ?? "—"],
                ].map(([k, v]) => (
                  <tr key={k}>
                    <td style={{ fontSize: "8pt", color: "#6b7280", paddingRight: "8px", paddingBottom: "2px", whiteSpace: "nowrap" }}>{k}</td>
                    <td style={{ fontSize: "8.5pt", color: "#111827", fontWeight: "500" }}>: {v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* ── Subject ─────────────────────────────────────────── */}
        <div style={{ margin: "8px 0", padding: "8px 12px", background: "#eff6ff", borderLeft: "4px solid #2563eb", borderRadius: "0 4px 4px 0" }}>
          <span style={{ fontSize: "7.5pt", fontWeight: "700", color: "#1d4ed8", textTransform: "uppercase", marginRight: "6px" }}>Subject:</span>
          <span style={{ fontSize: "10pt", fontWeight: "600", color: "#1e293b" }}>{doc.subject}</span>
        </div>

        {/* ── Line Items ──────────────────────────────────────── */}
        <div style={{ marginTop: "12px" }}>
          <table className="items-table" style={{ fontSize: "9pt" }}>
            <thead>
              <tr>
                <th style={{ width: "32px" }}>No</th>
                <th>Description</th>
                <th>Remark</th>
                <th style={{ width: "48px" }}>Qty</th>
                <th style={{ width: "40px" }}>Unit</th>
                <th style={{ textAlign: "right", width: "100px" }}>Unit Price</th>
                <th style={{ textAlign: "right", width: "100px" }}>Subtotal</th>
                <th style={{ textAlign: "right", width: "80px" }}>PPN</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr><td colSpan={8} style={{ textAlign: "center", color: "#9ca3af", padding: "16px" }}>No items</td></tr>
              ) : items.map((item: any, idx: number) => (
                <tr key={item.id ?? idx}>
                  <td>{item.itemNo ?? idx + 1}</td>
                  <td style={{ fontWeight: "500" }}>{item.description}</td>
                  <td style={{ color: "#6b7280" }}>{item.remark ?? item.specification ?? "—"}</td>
                  <td className="num">{item.qty}</td>
                  <td>{item.unit ?? "—"}</td>
                  <td className="num">{fmtIDR(item.unitPrice)}</td>
                  <td className="num">{fmtIDR(item.subtotal)}</td>
                  <td className="num" style={{ color: "#2563eb" }}>{item.ppnApplicable ? fmtIDR(item.ppnAmount) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* ── Totals ──────────────────────────────────────────── */}
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "8px" }}>
          <table style={{ width: "280px" }}>
            <tbody className="totals-row">
              <tr>
                <td style={{ color: "#6b7280" }}>Total (Before Tax)</td>
                <td style={{ textAlign: "right", fontFamily: "monospace" }}>{fmtIDR(doc.totalBeforeTax)}</td>
              </tr>
              <tr>
                <td style={{ color: "#2563eb" }}>Total PPN</td>
                <td style={{ textAlign: "right", fontFamily: "monospace", color: "#2563eb" }}>{fmtIDR(doc.totalPpn)}</td>
              </tr>
              {Number(doc.totalPph) > 0 && (
                <tr>
                  <td style={{ color: "#d97706" }}>PPh (deduction)</td>
                  <td style={{ textAlign: "right", fontFamily: "monospace", color: "#d97706" }}>({fmtIDR(doc.totalPph)})</td>
                </tr>
              )}
              <tr className="grand-total">
                <td style={{ paddingTop: "6px" }}>Grand Total</td>
                <td style={{ textAlign: "right", fontFamily: "monospace", paddingTop: "6px" }}>{fmtIDR(doc.grandTotal)}</td>
              </tr>
              {Number(doc.totalPph) > 0 && (
                <tr>
                  <td style={{ color: "#059669", fontSize: "9pt" }}>Net Payable</td>
                  <td style={{ textAlign: "right", fontFamily: "monospace", color: "#059669" }}>{fmtIDR(doc.netPayable)}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* ── Notes ───────────────────────────────────────────── */}
        {doc.notes && (
          <div style={{ marginTop: "12px", padding: "8px 12px", background: "#fafafa", border: "1px solid #e5e7eb", borderRadius: "4px" }}>
            <div style={{ fontSize: "7.5pt", fontWeight: "700", color: "#64748b", textTransform: "uppercase", marginBottom: "4px" }}>Notes</div>
            <div style={{ fontSize: "8.5pt", color: "#374151", lineHeight: 1.5 }}>{doc.notes}</div>
          </div>
        )}

        {/* ── Internal Signatures ─────────────────────────────── */}
        <div className="sig-block" style={{ marginTop: "20px", display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "14px" }}>
          {["Prepared by", "Verified by", "Approved by"].map(label => (
            <div key={label} style={{ border: "1px solid #d1d5db", borderRadius: "4px", padding: "8px 12px" }}>
              <div style={{ fontSize: "7.5pt", color: "#64748b", marginBottom: "32px" }}>{label}</div>
              <div style={{ borderTop: "1px solid #9ca3af", paddingTop: "4px", fontSize: "8pt", color: "#9ca3af" }}>Name / Date</div>
            </div>
          ))}
        </div>

        {/* ── Vendor Acceptance ───────────────────────────────── */}
        <div className="vendor-accept" style={{ marginTop: "18px", border: "1px solid #1e3a5f", borderRadius: "6px", padding: "12px 14px" }}>
          <div style={{ fontSize: "9pt", fontWeight: "700", color: "#1e3a5f", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "6px", borderBottom: "1px solid #e2e8f0", paddingBottom: "6px" }}>
            Vendor Acceptance
          </div>
          <div style={{ fontSize: "8pt", color: "#6b7280", fontStyle: "italic", marginBottom: "12px" }}>
            By signing this document or commencing work, the Vendor agrees to the Terms and Conditions stated in this document.
          </div>
          <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: "0" }}>
            <tbody>
              {[
                ["Vendor Company", ""],
                ["Vendor Representative Name", ""],
                ["Position", ""],
                ["Signature", ""],
                ["Date", ""],
              ].map(([label]) => (
                <tr key={label}>
                  <td style={{ fontSize: "8.5pt", color: "#374151", paddingBottom: "10px", width: "220px", verticalAlign: "bottom" }}>{label}</td>
                  <td style={{ fontSize: "8.5pt", color: "#374151", paddingBottom: "10px", width: "16px", verticalAlign: "bottom" }}>:</td>
                  <td style={{ borderBottom: "1px solid #9ca3af", paddingBottom: "0", verticalAlign: "bottom", minWidth: "200px" }}>&nbsp;</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* ── Terms & Conditions ──────────────────────────────── */}
        <div className="terms-section" style={{ marginTop: "20px", borderTop: "2px solid #1e3a5f", paddingTop: "12px" }}>
          <div style={{ fontSize: "10pt", fontWeight: "700", color: "#1e3a5f", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "8px" }}>
            TERMS AND CONDITIONS
          </div>
          <div className="terms-text">{termsText}</div>
        </div>

        {/* ── Screen footer (non-print) ───────────────────────── */}
        <div className="no-print" style={{ marginTop: "20px", paddingTop: "8px", borderTop: "1px solid #e5e7eb", display: "flex", justifyContent: "space-between", fontSize: "7pt", color: "#9ca3af" }}>
          <span>Generated by ProcureX System | {generatedAt}</span>
          <span>{docNo}</span>
          {(isDraft || isSubmitted) && <span style={{ color: "#ef4444", fontWeight: "700" }}>DRAFT — NOT FOR OFFICIAL USE</span>}
        </div>
      </div>

      <div className="no-print" style={{ height: "40px" }} />
    </>
  );
}
