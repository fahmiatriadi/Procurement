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

  // Log PDF generation once data is ready and status is allowed
  useEffect(() => {
    if (doc && !loggedRef.current && PDF_ALLOWED.has(doc.status)) {
      loggedRef.current = true;
      customFetch(`${API}/documents/${id}/pdf-generated`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source }),
      }).catch(() => {/* non-fatal */});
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
            <svg className="w-8 h-8 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" /></svg>
          </div>
          <p className="text-xl font-bold text-gray-900 mb-2">PDF Not Available</p>
          <p className="text-gray-600 mb-6">{PDF_BLOCKED_REASON[doc.status] ?? "PDF generation is not allowed for this document status."}</p>
          <p className="text-sm text-gray-400 mb-6">Document: <span className="font-mono text-gray-600">{doc.documentNo}</span> — Status: <span className="font-semibold capitalize">{doc.status}</span></p>
          <button onClick={() => window.close()} className="px-6 py-2 bg-gray-900 text-white rounded-xl text-sm font-medium hover:bg-gray-700">Close</button>
        </div>
      </div>
    );
  }

  const docNo = doc.documentNo + (doc.currentRevisionNo > 0 ? ` Rev ${doc.currentRevisionNo}` : "");
  const docTypeLabel = doc.documentType === "SPK" ? "SURAT PERINTAH KERJA" : "PURCHASE ORDER";
  const isDraft = doc.status === "draft";
  const isSubmitted = doc.status === "submitted";
  const items: any[] = doc.items ?? [];

  const statusLabel = isDraft
    ? "Status: DRAFT"
    : isSubmitted
    ? "Status: Submitted (Pending Approval)"
    : null;

  const logoPath = lh?.logoPath ?? profile?.logoPath ?? null;
  const logoUrl = logoPath ? `${BASE}api/storage${logoPath}` : null;
  const companyName = lh?.headerText ?? profile?.companyName ?? "";
  const companyAddress = lh?.address ?? profile?.address ?? "";
  const companyPhone = lh?.phone ?? profile?.phone ?? "";
  const companyNpwp = lh?.npwp ?? profile?.npwp ?? "";

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
        * { box-sizing: border-box; }
        body { font-family: 'Inter', sans-serif; background: #f5f5f5; margin: 0; }
        .page { background: white; width: 210mm; min-height: 297mm; margin: 0 auto; padding: 16mm 14mm; position: relative; }
        .watermark {
          position: fixed; top: 50%; left: 50%;
          transform: translate(-50%, -50%) rotate(-45deg);
          font-size: 110px; font-weight: 900; letter-spacing: 4px;
          color: rgba(180, 0, 0, 0.055); pointer-events: none;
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
        .no-print { }
        @media print {
          body { background: white; }
          .no-print { display: none !important; }
          .page { width: 100%; padding: 12mm 10mm; box-shadow: none; }
          .watermark { position: fixed; }
          @page { size: A4 portrait; margin: 8mm; }
        }
      `}</style>

      {/* Print toolbar — hidden in print */}
      <div className="no-print sticky top-0 z-50 bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-4">
          <button onClick={() => window.history.back()} className="text-sm text-gray-500 hover:text-gray-800 flex items-center gap-1">
            ← Back
          </button>
          <span className="text-sm font-mono text-gray-700 font-medium">{docNo}</span>
          {isDraft && <span className="px-2 py-0.5 rounded text-xs font-bold bg-red-100 text-red-700">DRAFT</span>}
          {isSubmitted && <span className="px-2 py-0.5 rounded text-xs font-bold bg-amber-100 text-amber-700">PENDING APPROVAL</span>}
          {doc.status === "approved" && <span className="px-2 py-0.5 rounded text-xs font-bold bg-green-100 text-green-700">APPROVED</span>}
        </div>
        <button
          onClick={() => window.print()}
          className="flex items-center gap-2 px-5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-sm font-semibold shadow-sm transition-colors"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" /></svg>
          Print / Save as PDF
        </button>
      </div>

      {/* Watermark for Draft */}
      {isDraft && <div className="watermark">DRAFT</div>}

      {/* A4 Paper */}
      <div className="page">
        {/* ── Letterhead ─────────────────────────────────────── */}
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: "8px", paddingBottom: "10px", borderBottom: "3px solid #1e3a5f" }}>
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
              {companyAddress && <div style={{ fontSize: "8pt", color: "#4b5563", marginTop: "2px" }}>{companyAddress}</div>}
              {(companyPhone || companyNpwp) && (
                <div style={{ fontSize: "8pt", color: "#4b5563" }}>
                  {companyPhone && `Tel: ${companyPhone}`}{companyPhone && companyNpwp ? "  |  " : ""}
                  {companyNpwp && `NPWP: ${companyNpwp}`}
                </div>
              )}
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: "14pt", fontWeight: "800", color: "#1e3a5f", letterSpacing: "1px" }}>{docTypeLabel}</div>
            <div style={{ fontFamily: "monospace", fontSize: "9pt", color: "#374151", marginTop: "2px" }}>{docNo}</div>
            {statusLabel && (
              <div style={{
                marginTop: "4px", display: "inline-block", padding: "2px 8px",
                borderRadius: "4px", fontSize: "8pt", fontWeight: "700",
                background: isDraft ? "#fee2e2" : "#fef3c7",
                color: isDraft ? "#b91c1c" : "#92400e",
              }}>
                {statusLabel}
              </div>
            )}
          </div>
        </div>

        {/* ── Document Info ───────────────────────────────────── */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", margin: "12px 0" }}>
          {/* Vendor */}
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
          {/* Document meta */}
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
          <div style={{ marginTop: "14px", padding: "8px 12px", background: "#fafafa", border: "1px solid #e5e7eb", borderRadius: "4px" }}>
            <div style={{ fontSize: "7.5pt", fontWeight: "700", color: "#64748b", textTransform: "uppercase", marginBottom: "4px" }}>Notes</div>
            <div style={{ fontSize: "8.5pt", color: "#374151", lineHeight: 1.5 }}>{doc.notes}</div>
          </div>
        )}

        {/* ── Signatures ──────────────────────────────────────── */}
        <div style={{ marginTop: "24px", display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "16px" }}>
          {["Prepared by", "Verified by", "Approved by"].map(label => (
            <div key={label} style={{ border: "1px solid #d1d5db", borderRadius: "4px", padding: "8px 12px" }}>
              <div style={{ fontSize: "7.5pt", color: "#64748b", marginBottom: "32px" }}>{label}</div>
              <div style={{ borderTop: "1px solid #9ca3af", paddingTop: "4px", fontSize: "8pt", color: "#9ca3af" }}>Name / Date</div>
            </div>
          ))}
        </div>

        {/* ── Footer ──────────────────────────────────────────── */}
        <div style={{ marginTop: "16px", paddingTop: "8px", borderTop: "1px solid #e5e7eb", display: "flex", justifyContent: "space-between", fontSize: "7pt", color: "#9ca3af" }}>
          <span>Generated {format(new Date(), "dd MMM yyyy HH:mm")}</span>
          <span>{docNo}</span>
          {isDraft && <span style={{ color: "#ef4444", fontWeight: "700" }}>DRAFT — NOT FOR OFFICIAL USE</span>}
        </div>
      </div>

      <div className="no-print" style={{ height: "40px" }} />
    </>
  );
}
