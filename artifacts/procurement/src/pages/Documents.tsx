import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { SidebarLayout } from "@/components/layout/SidebarLayout";
import { Button, Input, Card, Label, Textarea } from "@/components/ui";
import { Plus, Search, FileText, Eye, XCircle, Trash2, FileDown } from "lucide-react";
import { ExportToSheetsButton } from "@/components/ExportToSheetsButton";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";

const BASE = import.meta.env.BASE_URL;

async function apiFetch(path: string, opts?: RequestInit) {
  try {
    return await customFetch(`${BASE}api${path}`, opts);
  } catch (err: any) {
    throw new Error(err.message || "Request failed");
  }
}

function fmtIDR(val: string | number | null | undefined): string {
  const n = typeof val === "string" ? parseFloat(val) : (val ?? 0);
  if (!n && n !== 0) return "—";
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
}

const STATUS_STYLE: Record<string, string> = {
  draft: "bg-gray-100 text-gray-600",
  submitted: "bg-blue-100 text-blue-700",
  revision_requested: "bg-amber-100 text-amber-700",
  revised: "bg-indigo-100 text-indigo-700",
  approved: "bg-green-100 text-green-700",
  rejected: "bg-red-100 text-red-700",
  in_progress: "bg-cyan-100 text-cyan-700",
  partially_realized: "bg-teal-100 text-teal-700",
  fully_realized: "bg-emerald-100 text-emerald-700",
  closed: "bg-slate-100 text-slate-600",
  cancelled: "bg-rose-100 text-rose-700",
};

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft", submitted: "Submitted", revision_requested: "Revision", revised: "Revised",
  approved: "Approved", rejected: "Rejected", in_progress: "In Progress",
  partially_realized: "Partial", fully_realized: "Realized", closed: "Closed", cancelled: "Cancelled",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold ${STATUS_STYLE[status] ?? "bg-gray-100 text-gray-600"}`}>
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

export default function Documents() {
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const { user } = useAuth();
  const role = user?.role?.slug ?? "";
  const isAdminOrAbove = role === "admin" || role === "superadmin";

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");

  const [cancelTarget, setCancelTarget] = useState<any>(null);
  const [cancelNote, setCancelNote] = useState("");
  const [cancelError, setCancelError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [deleteError, setDeleteError] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["documents", search, statusFilter, typeFilter],
    queryFn: () => apiFetch(`/documents?search=${encodeURIComponent(search)}&status=${statusFilter}&documentType=${typeFilter}&limit=50`),
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, note }: { id: number; note: string }) =>
      apiFetch(`/documents/${id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["documents"] });
      setCancelTarget(null);
      setCancelNote("");
      setCancelError("");
    },
    onError: (err: any) => setCancelError(err.message ?? "Failed to cancel."),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/documents/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["documents"] });
      setDeleteTarget(null);
      setDeleteError("");
    },
    onError: (err: any) => setDeleteError(err.message ?? "Failed to delete."),
  });

  function openCancel(e: React.MouseEvent, doc: any) {
    e.stopPropagation();
    setCancelTarget(doc);
    setCancelNote("");
    setCancelError("");
  }

  function openDelete(e: React.MouseEvent, doc: any) {
    e.stopPropagation();
    setDeleteTarget(doc);
    setDeleteError("");
  }

  function submitCancel() {
    if (!cancelNote.trim()) { setCancelError("A cancellation reason is required."); return; }
    cancelMutation.mutate({ id: cancelTarget.id, note: cancelNote.trim() });
  }

  const docs: any[] = data?.data ?? [];

  return (
    <SidebarLayout>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-display font-bold text-primary">Procurement Documents</h1>
          <p className="text-muted-foreground mt-1">Manage SPK and PO documents.</p>
        </div>
        <div className="flex items-center gap-2">
          <ExportToSheetsButton
            module="documents"
            filters={{ search, status: statusFilter, documentType: typeFilter }}
            label="Export to Sheets"
          />
          <Link href="/documents/new">
            <Button className="w-full md:w-auto"><Plus className="mr-2 h-4 w-4" /> Create Document</Button>
          </Link>
        </div>
      </div>

      <Card className="overflow-hidden bg-white/50 backdrop-blur-sm">
        <div className="p-4 border-b border-border bg-white flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search documents..."
              className="pl-9 bg-secondary/30"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)} className="h-11 rounded-xl border-2 border-border bg-white px-3 text-sm min-w-[100px]">
            <option value="">All Types</option>
            <option value="SPK">SPK</option>
            <option value="PO">PO</option>
          </select>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="h-11 rounded-xl border-2 border-border bg-white px-3 text-sm min-w-[160px]">
            <option value="">All Statuses</option>
            {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-muted-foreground uppercase bg-secondary/30 border-b border-border">
              <tr>
                <th className="px-4 py-4 font-semibold whitespace-nowrap">Document No</th>
                <th className="px-4 py-4 font-semibold">Subject</th>
                <th className="px-4 py-4 font-semibold whitespace-nowrap">Requester</th>
                <th className="px-4 py-4 font-semibold whitespace-nowrap">Created By</th>
                <th className="px-4 py-4 font-semibold">Vendor</th>
                <th className="px-4 py-4 font-semibold">Status</th>
                <th className="px-4 py-4 font-semibold text-right whitespace-nowrap">Total</th>
                <th className="px-4 py-4 font-semibold text-right whitespace-nowrap">Total PPN</th>
                <th className="px-4 py-4 font-semibold max-w-[180px]">Note</th>
                <th className="px-4 py-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr><td colSpan={10} className="px-6 py-8 text-center text-muted-foreground">Loading documents...</td></tr>
              ) : docs.length === 0 ? (
                <tr><td colSpan={10} className="px-6 py-12 text-center">
                  <FileText className="mx-auto h-12 w-12 text-muted-foreground/50 mb-3" />
                  <p className="text-lg font-medium">No documents found</p>
                  <p className="text-muted-foreground text-sm mt-1">Create your first SPK or PO document.</p>
                </td></tr>
              ) : docs.map((d: any) => {
                const canCancel = isAdminOrAbove && d.status !== "cancelled" && d.status !== "closed";
                const canDelete = isAdminOrAbove && d.status === "draft";
                return (
                  <tr key={d.id} className="hover:bg-secondary/20 transition-colors cursor-pointer" onClick={() => navigate(`/documents/${d.id}`)}>
                    <td className="px-4 py-4 font-mono text-xs font-medium text-primary whitespace-nowrap">
                      <span className={`inline-flex items-center mr-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${d.documentType === "SPK" ? "bg-blue-100 text-blue-700" : "bg-purple-100 text-purple-700"}`}>
                        {d.documentType}
                      </span>
                      {d.documentNo}
                    </td>
                    <td className="px-4 py-4 max-w-[180px] truncate font-medium">{d.subject}</td>
                    <td className="px-4 py-4 max-w-[140px] truncate">{d.requesterName || <span className="text-muted-foreground/40">—</span>}</td>
                    <td className="px-4 py-4 max-w-[140px] truncate text-muted-foreground">{d.creator?.name || <span className="text-muted-foreground/40">—</span>}</td>
                    <td className="px-4 py-4 text-muted-foreground max-w-[150px] truncate">{d.vendor?.vendorName || "—"}</td>
                    <td className="px-4 py-4"><StatusBadge status={d.status} /></td>
                    <td className="px-4 py-4 text-right font-mono text-xs whitespace-nowrap">
                      {fmtIDR(d.totalBeforeTax)}
                    </td>
                    <td className="px-4 py-4 text-right font-mono text-xs whitespace-nowrap text-blue-700">
                      {fmtIDR(d.totalPpn)}
                    </td>
                    <td className="px-4 py-4 max-w-[180px]">
                      {d.statusNote
                        ? <span className="text-xs text-muted-foreground line-clamp-2 leading-relaxed" title={d.statusNote}>{d.statusNote}</span>
                        : <span className="text-xs text-muted-foreground/40">—</span>}
                    </td>
                    <td className="px-4 py-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost" size="icon" className="h-8 w-8 text-primary"
                          title="View document"
                          onClick={e => { e.stopPropagation(); navigate(`/documents/${d.id}`); }}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        {(d.status === "draft" || d.status === "submitted" || d.status === "approved") && (
                          <Button
                            variant="ghost" size="icon"
                            className="h-8 w-8 text-blue-600 hover:text-blue-800 hover:bg-blue-50"
                            title="Generate PDF"
                            onClick={e => { e.stopPropagation(); window.open(`${BASE}documents/${d.id}/pdf?source=list_action`, "_blank"); }}
                          >
                            <FileDown className="h-4 w-4" />
                          </Button>
                        )}
                        {canCancel && (
                          <Button
                            variant="ghost" size="icon"
                            className="h-8 w-8 text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                            title="Cancel document"
                            onClick={e => openCancel(e, d)}
                          >
                            <XCircle className="h-4 w-4" />
                          </Button>
                        )}
                        {canDelete && (
                          <Button
                            variant="ghost" size="icon"
                            className="h-8 w-8 text-red-600 hover:text-red-800 hover:bg-red-50"
                            title="Delete draft"
                            onClick={e => openDelete(e, d)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {(data?.total ?? 0) > 0 && (
          <div className="px-6 py-3 border-t border-border bg-secondary/10 text-xs text-muted-foreground">
            Showing {docs.length} of {data?.total} documents
          </div>
        )}
      </Card>

      {/* ── Cancel Modal ────────────────────────────────────────────── */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <div className="flex items-center gap-3 mb-4">
              <span className="flex items-center justify-center w-10 h-10 rounded-full bg-rose-100">
                <XCircle className="h-5 w-5 text-rose-600" />
              </span>
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Cancel Document</h2>
                <p className="text-sm text-muted-foreground font-mono">{cancelTarget.documentNo}</p>
              </div>
            </div>
            <p className="text-sm text-gray-600 mb-4">
              This will mark the document as <span className="font-semibold text-rose-600">Cancelled</span>. The document and its full history will be preserved. This action cannot be undone.
            </p>
            <div className="mb-4">
              <Label htmlFor="cancel-reason" className="mb-1.5 block text-sm font-medium">
                Cancellation Reason <span className="text-rose-500">*</span>
              </Label>
              <Textarea
                id="cancel-reason"
                rows={3}
                placeholder="Enter a reason for cancellation..."
                value={cancelNote}
                onChange={e => { setCancelNote(e.target.value); setCancelError(""); }}
                className="resize-none"
              />
              {cancelError && <p className="mt-1.5 text-xs text-rose-600">{cancelError}</p>}
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                onClick={() => { setCancelTarget(null); setCancelNote(""); setCancelError(""); }}
                disabled={cancelMutation.isPending}
              >
                Keep Document
              </Button>
              <Button
                data-testid="cancel-confirm-btn"
                variant="destructive"
                onClick={submitCancel}
                disabled={cancelMutation.isPending}
              >
                {cancelMutation.isPending ? "Cancelling..." : "Cancel Document"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Delete Modal ────────────────────────────────────────────── */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <div className="flex items-center gap-3 mb-4">
              <span className="flex items-center justify-center w-10 h-10 rounded-full bg-red-100">
                <Trash2 className="h-5 w-5 text-red-600" />
              </span>
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Delete Document</h2>
                <p className="text-sm text-muted-foreground font-mono">{deleteTarget.documentNo}</p>
              </div>
            </div>
            <div className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 mb-4">
              <p className="text-sm text-amber-800 font-medium">This action is permanent and cannot be undone.</p>
              <p className="text-xs text-amber-700 mt-1">The document, all its line items, approval history, and audit records will be permanently removed from the system.</p>
            </div>
            <p className="text-sm text-gray-600 mb-5">
              Only <span className="font-semibold">Draft</span> documents can be deleted. Are you sure you want to permanently delete this document?
            </p>
            {deleteError && <p className="mb-3 text-xs text-red-600">{deleteError}</p>}
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                onClick={() => { setDeleteTarget(null); setDeleteError(""); }}
                disabled={deleteMutation.isPending}
              >
                Keep Document
              </Button>
              <Button
                data-testid="delete-confirm-btn"
                variant="destructive"
                onClick={() => deleteMutation.mutate(deleteTarget.id)}
                disabled={deleteMutation.isPending}
              >
                {deleteMutation.isPending ? "Deleting..." : "Delete Permanently"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </SidebarLayout>
  );
}
