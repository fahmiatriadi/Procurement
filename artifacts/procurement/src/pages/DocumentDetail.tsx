import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { SidebarLayout } from "@/components/layout/SidebarLayout";
import { Button, Input, Label, Modal, Card } from "@/components/ui";
import {
  ArrowLeft, Edit2, Send, CheckCircle2, XCircle, RotateCcw, Plus, Trash2,
  AlertCircle, Clock, User, FileText, DollarSign, ChevronRight, GitBranch, History, FileDown
} from "lucide-react";
import { format } from "date-fns";
import { useLocation, useParams } from "wouter";
import { useAuth } from "@/hooks/use-auth";

const BASE = import.meta.env.BASE_URL;

async function apiFetch(path: string, opts?: RequestInit) {
  try {
    return await customFetch(`${BASE}api${path}`, opts);
  } catch (err: any) {
    throw new Error(err.message || "Request failed");
  }
}

const STATUS_STYLE: Record<string, string> = {
  draft: "bg-gray-100 text-gray-600", submitted: "bg-blue-100 text-blue-700",
  revision_requested: "bg-amber-100 text-amber-700", revised: "bg-indigo-100 text-indigo-700",
  approved: "bg-green-100 text-green-700", rejected: "bg-red-100 text-red-700",
  in_progress: "bg-cyan-100 text-cyan-700", partially_realized: "bg-teal-100 text-teal-700",
  fully_realized: "bg-emerald-100 text-emerald-700", closed: "bg-slate-100 text-slate-600",
  cancelled: "bg-rose-100 text-rose-700",
};
const STATUS_LABELS: Record<string, string> = {
  draft: "Draft", submitted: "Submitted", revision_requested: "Revision Requested", revised: "Revised",
  approved: "Approved", rejected: "Rejected", in_progress: "In Progress",
  partially_realized: "Partially Realized", fully_realized: "Fully Realized", closed: "Closed", cancelled: "Cancelled",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-semibold ${STATUS_STYLE[status] || "bg-gray-100 text-gray-600"}`}>
      {STATUS_LABELS[status] || status}
    </span>
  );
}

function formatIDR(n: number | string) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(Number(n));
}

function InfoRow({ label, value }: { label: string; value?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-muted-foreground uppercase tracking-wide">{label}</span>
      <span className="text-sm font-medium text-foreground">{value || "—"}</span>
    </div>
  );
}

export default function DocumentDetail() {
  const { id } = useParams<{ id: string }>();
  const [, navigate] = useLocation();
  const { isSuperadmin, isAdmin, isGA, user } = useAuth();
  const qc = useQueryClient();
  const canApprove = isSuperadmin || isAdmin;
  const canRealize = true;

  const [approveOpen, setApproveOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [realizeOpen, setRealizeOpen] = useState(false);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [actionNotes, setActionNotes] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Revision workflow state
  const [requestRevOpen, setRequestRevOpen] = useState(false);
  const [revChangeSummary, setRevChangeSummary] = useState("");
  const [approveRevOpen, setApproveRevOpen] = useState<number | null>(null);
  const [rejectRevOpen, setRejectRevOpen] = useState<number | null>(null);
  const [revReviewNote, setRevReviewNote] = useState("");

  // Realization form state
  const [realAmount, setRealAmount] = useState("");
  const [realNotes, setRealNotes] = useState("");
  const [realReference, setRealReference] = useState("");
  const [realDate, setRealDate] = useState(format(new Date(), "yyyy-MM-dd"));

  // Expense form state
  const [expAmount, setExpAmount] = useState("");
  const [expCategory, setExpCategory] = useState("");
  const [expNotes, setExpNotes] = useState("");
  const [expDate, setExpDate] = useState(format(new Date(), "yyyy-MM-dd"));

  const showSuccess = (m: string) => { setSuccessMsg(m); setTimeout(() => setSuccessMsg(null), 4000); };

  const { data: doc, isLoading } = useQuery({
    queryKey: ["document", id],
    queryFn: () => apiFetch(`/documents/${id}`),
  });

  const { data: realizationsData } = useQuery({
    queryKey: ["document-realizations", id],
    queryFn: () => apiFetch(`/documents/${id}/realizations`),
    enabled: !!doc,
  });

  const { data: expensesData } = useQuery({
    queryKey: ["document-expenses", id],
    queryFn: () => apiFetch(`/documents/${id}/expenses`),
    enabled: !!doc,
  });

  const { data: revisionsData } = useQuery({
    queryKey: ["document-revisions", id],
    queryFn: () => apiFetch(`/documents/${id}/revisions`),
    enabled: !!doc,
  });

  const doAction = async (action: string, notes: string) => {
    setActionError(null);
    const urlAction = action.replace(/_/g, "-");
    try {
      await apiFetch(`/documents/${id}/${urlAction}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: notes }),
      });
      qc.invalidateQueries({ queryKey: ["document", id] });
      qc.invalidateQueries({ queryKey: ["documents"] });
      qc.invalidateQueries({ queryKey: ["document-approvals", id] });
      setApproveOpen(false); setRejectOpen(false); setRevisionOpen(false);
      setActionNotes("");
      showSuccess(`Document ${action}d successfully.`);
    } catch (e: any) {
      setActionError(e.message);
    }
  };

  const submitMutation = useMutation({
    mutationFn: () => apiFetch(`/documents/${id}/submit`, { method: "POST" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["document", id] });
      qc.invalidateQueries({ queryKey: ["documents"] });
      showSuccess("Document submitted for approval!");
    },
    onError: (e: any) => alert(e.message),
  });

  const realizeMutation = useMutation({
    mutationFn: (body: any) => apiFetch(`/documents/${id}/realizations`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["document-realizations", id] });
      qc.invalidateQueries({ queryKey: ["document", id] });
      setRealizeOpen(false); setRealAmount(""); setRealNotes(""); setRealReference("");
      showSuccess("Realization added!");
    },
    onError: (e: any) => alert(e.message),
  });

  const expenseMutation = useMutation({
    mutationFn: (body: any) => apiFetch(`/documents/${id}/expenses`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["document-expenses", id] });
      setExpenseOpen(false); setExpAmount(""); setExpCategory(""); setExpNotes("");
      showSuccess("Expense added!");
    },
    onError: (e: any) => alert(e.message),
  });

  const createRevisionMutation = useMutation({
    mutationFn: () => apiFetch(`/documents/${id}/revisions`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ changeSummary: revChangeSummary || null }),
    }),
    onSuccess: (rev: any) => {
      setRequestRevOpen(false);
      navigate(`/documents/${id}/revisions/${rev.id}`);
    },
    onError: (e: any) => { setActionError(e.message); },
  });

  const approveRevisionMutation = useMutation({
    mutationFn: ({ revId, note }: { revId: number; note: string }) =>
      apiFetch(`/documents/${id}/revisions/${revId}/approve`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ note }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["document", id] });
      qc.invalidateQueries({ queryKey: ["document-revisions", id] });
      setApproveRevOpen(null); setRevReviewNote("");
      showSuccess("Revision approved — document updated to new revision.");
    },
    onError: (e: any) => alert(e.message),
  });

  const rejectRevisionMutation = useMutation({
    mutationFn: ({ revId, note }: { revId: number; note: string }) =>
      apiFetch(`/documents/${id}/revisions/${revId}/reject`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ note }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["document-revisions", id] });
      setRejectRevOpen(null); setRevReviewNote("");
      showSuccess("Revision rejected — approved document remains unchanged.");
    },
    onError: (e: any) => alert(e.message),
  });

  if (isLoading) {
    return (
      <SidebarLayout>
        <div className="flex items-center justify-center py-24">
          <div className="w-10 h-10 border-4 border-primary border-t-accent rounded-full animate-spin" />
        </div>
      </SidebarLayout>
    );
  }

  if (!doc) {
    return (
      <SidebarLayout>
        <div className="text-center py-16">
          <AlertCircle className="mx-auto h-12 w-12 text-destructive mb-4" />
          <h2 className="text-xl font-semibold">Document Not Found</h2>
          <Button className="mt-6" onClick={() => navigate("/documents")}>Back to Documents</Button>
        </div>
      </SidebarLayout>
    );
  }

  const totalAmount = (doc.items || []).reduce((sum: number, item: any) => {
    const subtotal = Number(item.qty) * Number(item.unitPrice);
    const ppn = item.ppnApplicable ? subtotal * Number(item.ppnRate) / 100 : 0;
    return sum + subtotal + ppn;
  }, 0);

  const totalRealized = (realizationsData?.data || []).reduce((sum: number, r: any) => sum + Number(r.amount), 0);

  const isDraft = doc.status === "draft" || doc.status === "revision_requested" || doc.status === "revised";
  const isSubmitted = doc.status === "submitted" || doc.status === "revised";
  const canAddRealization = ["approved", "in_progress", "partially_realized"].includes(doc.status);
  const approvals: any[] = doc?.approvalLogs ?? [];
  const realizations: any[] = realizationsData?.data ?? [];
  const expenses: any[] = expensesData?.data ?? [];
  const revisions: any[] = Array.isArray(revisionsData) ? revisionsData : [];

  return (
    <SidebarLayout>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-6">
        <div className="flex items-start gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate("/documents")} className="mt-1 shrink-0">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-display font-bold text-primary font-mono">
                {doc.documentNo}
                {doc.currentRevisionNo > 0 && (
                  <span className="text-lg font-bold text-blue-600 ml-2">Rev {doc.currentRevisionNo}</span>
                )}
              </h1>
              <StatusBadge status={doc.status} />
            </div>
            <p className="text-muted-foreground mt-1">{doc.subject}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap pl-12 sm:pl-0">
          {/* Edit */}
          {isDraft && (
            <Button variant="outline" size="sm" onClick={() => navigate(`/documents/${id}/edit`)}>
              <Edit2 className="h-4 w-4 mr-2" />Edit
            </Button>
          )}
          {/* Submit for approval */}
          {isDraft && (
            <Button size="sm" onClick={() => submitMutation.mutate()} isLoading={submitMutation.isPending}>
              <Send className="h-4 w-4 mr-2" />Submit
            </Button>
          )}
          {/* Approval actions */}
          {canApprove && isSubmitted && (
            <>
              <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white" onClick={() => { setActionNotes(""); setActionError(null); setApproveOpen(true); }}>
                <CheckCircle2 className="h-4 w-4 mr-2" />Approve
              </Button>
              <Button size="sm" className="bg-amber-500 hover:bg-amber-600 text-white" onClick={() => { setActionNotes(""); setActionError(null); setRevisionOpen(true); }}>
                <RotateCcw className="h-4 w-4 mr-2" />Request Revision
              </Button>
              <Button size="sm" variant="destructive" onClick={() => { setActionNotes(""); setActionError(null); setRejectOpen(true); }}>
                <XCircle className="h-4 w-4 mr-2" />Reject
              </Button>
            </>
          )}
          {/* Create Revision — for approved documents */}
          {doc.status === "approved" && (
            <Button size="sm" variant="outline" onClick={() => { setRevChangeSummary(""); setActionError(null); setRequestRevOpen(true); }}>
              <GitBranch className="h-4 w-4 mr-2" />Create Revision
            </Button>
          )}
          {/* Generate PDF */}
          {(doc.status === "draft" || doc.status === "submitted" || doc.status === "approved") && (
            <Button
              size="sm"
              variant="outline"
              className="border-blue-300 text-blue-700 hover:bg-blue-50"
              onClick={() => window.open(`${BASE}documents/${id}/pdf?source=detail_page`, "_blank")}
            >
              <FileDown className="h-4 w-4 mr-2" />Generate PDF
            </Button>
          )}
          {/* Realization */}
          {canAddRealization && (
            <Button size="sm" variant="secondary" onClick={() => setRealizeOpen(true)}>
              <DollarSign className="h-4 w-4 mr-2" />Add Realization
            </Button>
          )}
          {canAddRealization && (
            <Button size="sm" variant="outline" onClick={() => setExpenseOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />Add Expense
            </Button>
          )}
        </div>
      </div>

      {successMsg && (
        <div className="mb-6 flex items-center gap-3 p-3 rounded-xl bg-green-50 border border-green-200 text-green-700 text-sm">
          <CheckCircle2 className="h-4 w-4 shrink-0" />{successMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Info Card */}
          <Card className="p-6 bg-white">
            <h3 className="font-semibold text-primary mb-4 flex items-center gap-2"><FileText className="h-4 w-4" />Document Information</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <InfoRow label="Document Type" value={<span className={`inline-flex px-2 py-0.5 rounded text-xs font-semibold ${doc.documentType === "SPK" ? "bg-blue-100 text-blue-700" : "bg-purple-100 text-purple-700"}`}>{doc.documentType}</span>} />
              <InfoRow label="Issue Date" value={doc.issueDate ? format(new Date(doc.issueDate), "MMM dd, yyyy") : "—"} />
              <InfoRow label="Currency" value={doc.currency || "IDR"} />
              <InfoRow label="Vendor" value={doc.vendor?.vendorName || "—"} />
              <InfoRow label="Branch" value={doc.branchCode || "—"} />
              <InfoRow label="Payment Terms" value={doc.paymentTerms || "—"} />
              <InfoRow label="Requester" value={doc.requesterName || "—"} />
              <InfoRow label="Department" value={doc.requesterDepartment || "—"} />
              <InfoRow label="Created By" value={doc.creator?.name || "—"} />
            </div>
            {doc.notes && (
              <div className="mt-4 pt-4 border-t border-border">
                <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Notes</p>
                <p className="text-sm text-muted-foreground">{doc.notes}</p>
              </div>
            )}
          </Card>

          {/* Line Items */}
          <Card className="overflow-hidden bg-white">
            <div className="px-6 py-4 border-b border-border">
              <h3 className="font-semibold text-primary">Line Items</h3>
            </div>
            {(doc.items || []).length === 0 ? (
              <div className="px-6 py-8 text-center text-muted-foreground text-sm">No items added yet.</div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-xs uppercase text-muted-foreground bg-secondary/30">
                      <tr>
                        <th className="px-4 py-3 text-left font-semibold">#</th>
                        <th className="px-4 py-3 text-left font-semibold">Description</th>
                        <th className="px-4 py-3 text-right font-semibold">Qty</th>
                        <th className="px-4 py-3 text-left font-semibold">Unit</th>
                        <th className="px-4 py-3 text-right font-semibold">Unit Price</th>
                        <th className="px-4 py-3 text-right font-semibold">Subtotal</th>
                        <th className="px-4 py-3 text-right font-semibold">Tax</th>
                        <th className="px-4 py-3 text-right font-semibold">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {doc.items.map((item: any, idx: number) => {
                        const subtotal = Number(item.qty) * Number(item.unitPrice);
                        const ppn = item.ppnApplicable ? subtotal * Number(item.ppnRate) / 100 : 0;
                        const pph = item.pphApplicable ? subtotal * Number(item.pphRate) / 100 : 0;
                        return (
                          <tr key={item.id || idx}>
                            <td className="px-4 py-3 text-muted-foreground text-xs">{item.itemNo}</td>
                            <td className="px-4 py-3">
                              <div className="font-medium">{item.description}</div>
                              {item.remark && (
                                <div className="mt-0.5 text-xs text-muted-foreground whitespace-pre-line leading-relaxed">{item.remark}</div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">{Number(item.qty).toLocaleString()}</td>
                            <td className="px-4 py-3 text-muted-foreground">{item.unit || "—"}</td>
                            <td className="px-4 py-3 text-right">{formatIDR(item.unitPrice)}</td>
                            <td className="px-4 py-3 text-right">{formatIDR(subtotal)}</td>
                            <td className="px-4 py-3 text-right text-xs text-muted-foreground">
                              {item.ppnApplicable && <div>PPN {item.ppnRate}%</div>}
                              {item.pphApplicable && <div>PPh {item.pphRate}%</div>}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold">{formatIDR(subtotal + ppn - pph)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-border bg-secondary/20">
                        <td colSpan={7} className="px-4 py-3 text-right font-semibold text-primary">Grand Total</td>
                        <td className="px-4 py-3 text-right font-bold text-primary text-base">{formatIDR(totalAmount)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </>
            )}
          </Card>

          {/* Realizations */}
          {(canAddRealization || realizations.length > 0) && (
            <Card className="overflow-hidden bg-white">
              <div className="px-6 py-4 border-b border-border flex items-center justify-between">
                <h3 className="font-semibold text-primary">Realizations</h3>
                <div className="text-sm text-muted-foreground">
                  {formatIDR(totalRealized)} / {formatIDR(totalAmount)}
                  <span className="ml-2 text-xs">({totalAmount > 0 ? Math.round((totalRealized / totalAmount) * 100) : 0}%)</span>
                </div>
              </div>
              {realizations.length === 0 ? (
                <div className="px-6 py-6 text-center text-muted-foreground text-sm">No realizations yet.</div>
              ) : (
                <div className="divide-y divide-border">
                  {realizations.map((r: any) => (
                    <div key={r.id} className="px-6 py-4 flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium">{r.referenceNo || "—"}</p>
                        <p className="text-xs text-muted-foreground">{r.realizationDate ? format(new Date(r.realizationDate), "MMM dd, yyyy") : "—"} · {r.notes || ""}</p>
                      </div>
                      <span className="font-semibold text-green-700">{formatIDR(r.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {/* Expenses */}
          {(canAddRealization || expenses.length > 0) && (
            <Card className="overflow-hidden bg-white">
              <div className="px-6 py-4 border-b border-border">
                <h3 className="font-semibold text-primary">Expenses</h3>
              </div>
              {expenses.length === 0 ? (
                <div className="px-6 py-6 text-center text-muted-foreground text-sm">No expenses recorded.</div>
              ) : (
                <div className="divide-y divide-border">
                  {expenses.map((e: any) => (
                    <div key={e.id} className="px-6 py-4 flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium">{e.category || "—"}</p>
                        <p className="text-xs text-muted-foreground">{e.expenseDate ? format(new Date(e.expenseDate), "MMM dd, yyyy") : "—"} · {e.notes || ""}</p>
                      </div>
                      <span className="font-semibold text-amber-700">{formatIDR(e.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>

        {/* Sidebar: Approval Timeline */}
        <div className="space-y-6">
          <Card className="p-6 bg-white">
            <h3 className="font-semibold text-primary mb-4 flex items-center gap-2"><Clock className="h-4 w-4" />Approval History</h3>
            {approvals.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">No approval history yet.</p>
            ) : (
              <div className="space-y-4">
                {approvals.map((a: any, idx: number) => (
                  <div key={a.id || idx} className="relative pl-6">
                    {idx < approvals.length - 1 && (
                      <div className="absolute left-2.5 top-5 bottom-0 w-px bg-border" />
                    )}
                    <div className={`absolute left-0 top-1 h-5 w-5 rounded-full flex items-center justify-center ${
                      a.action === "approve" ? "bg-green-100" : a.action === "reject" ? "bg-red-100" : a.action === "request_revision" ? "bg-amber-100" : "bg-blue-100"
                    }`}>
                      {a.action === "approve" && <CheckCircle2 className="h-3 w-3 text-green-600" />}
                      {a.action === "reject" && <XCircle className="h-3 w-3 text-red-600" />}
                      {a.action === "request_revision" && <RotateCcw className="h-3 w-3 text-amber-600" />}
                      {(a.action === "submit" || a.action === "revise") && <Send className="h-3 w-3 text-blue-600" />}
                    </div>
                    <div>
                      <p className="text-sm font-medium capitalize">{(a.action || "").replace(/_/g, " ")}</p>
                      {(a.actionByUser?.name) && <p className="text-xs text-muted-foreground flex items-center gap-1"><User className="h-3 w-3" />{a.actionByUser.name}</p>}
                      {a.note && <p className="text-xs text-muted-foreground mt-1 italic">"{a.note}"</p>}
                      {a.actionAt && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {format(new Date(a.actionAt), "MMM dd, yyyy HH:mm")}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Revision History */}
          {revisions.length > 0 && (
            <Card className="p-6 bg-white">
              <h3 className="font-semibold text-primary mb-4 flex items-center gap-2">
                <History className="h-4 w-4" />Revision History
              </h3>
              <div className="space-y-3">
                {revisions.map((rev: any) => (
                  <div key={rev.id} className="border border-border rounded-lg p-3 text-sm">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold">Rev {rev.revisionNo}</span>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                        rev.status === "approved" ? "bg-green-100 text-green-700"
                          : rev.status === "rejected" ? "bg-red-100 text-red-700"
                          : rev.status === "submitted" ? "bg-blue-100 text-blue-700"
                          : "bg-gray-100 text-gray-600"
                      }`}>{rev.status.charAt(0).toUpperCase() + rev.status.slice(1)}</span>
                    </div>
                    {rev.changeSummary && <p className="text-xs text-muted-foreground mb-1">{rev.changeSummary}</p>}
                    <p className="text-xs text-muted-foreground">
                      By {rev.requestedByUser?.name || "—"} · {rev.createdAt ? format(new Date(rev.createdAt), "MMM dd, yyyy") : "—"}
                    </p>
                    {rev.reviewedByUser && (
                      <p className="text-xs text-muted-foreground">
                        Reviewed by {rev.reviewedByUser.name}
                        {rev.reviewNote && <span className="italic"> — "{rev.reviewNote}"</span>}
                      </p>
                    )}
                    <div className="flex gap-2 mt-2 flex-wrap">
                      {(rev.status === "draft" || rev.status === "submitted") && (
                        <Button size="sm" variant="outline" className="h-7 text-xs px-2" onClick={() => navigate(`/documents/${id}/revisions/${rev.id}`)}>
                          <ChevronRight className="h-3 w-3 mr-1" />View / Edit
                        </Button>
                      )}
                      {canApprove && rev.status === "submitted" && (
                        <>
                          <Button size="sm" className="h-7 text-xs px-2 bg-green-600 hover:bg-green-700 text-white" onClick={() => { setRevReviewNote(""); setApproveRevOpen(rev.id); }}>
                            Approve
                          </Button>
                          <Button size="sm" variant="destructive" className="h-7 text-xs px-2" onClick={() => { setRevReviewNote(""); setRejectRevOpen(rev.id); }}>
                            Reject
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Summary Card */}
          <Card className="p-6 bg-white">
            <h3 className="font-semibold text-primary mb-4">Summary</h3>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Total Value</span><span className="font-semibold">{formatIDR(totalAmount)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Realized</span><span className="font-semibold text-green-700">{formatIDR(totalRealized)}</span></div>
              <div className="flex justify-between border-t border-border pt-3">
                <span className="text-muted-foreground">Remaining</span>
                <span className="font-semibold text-primary">{formatIDR(Math.max(0, totalAmount - totalRealized))}</span>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* APPROVE MODAL */}
      <Modal isOpen={approveOpen} onClose={() => setApproveOpen(false)} title="Approve Document">
        {actionError && <div className="mb-4 p-3 rounded-xl bg-destructive/10 text-destructive text-sm">{actionError}</div>}
        <p className="text-muted-foreground text-sm mb-4">Approve document <strong className="text-foreground">{doc.documentNo}</strong>?</p>
        <div><Label>Notes (optional)</Label><Input value={actionNotes} onChange={e => setActionNotes(e.target.value)} placeholder="Approval notes..." /></div>
        <div className="flex justify-end gap-3 mt-6">
          <Button variant="outline" onClick={() => setApproveOpen(false)}>Cancel</Button>
          <Button className="bg-green-600 hover:bg-green-700 text-white" onClick={() => doAction("approve", actionNotes)}>Approve</Button>
        </div>
      </Modal>

      {/* REJECT MODAL */}
      <Modal isOpen={rejectOpen} onClose={() => setRejectOpen(false)} title="Reject Document">
        {actionError && <div className="mb-4 p-3 rounded-xl bg-destructive/10 text-destructive text-sm">{actionError}</div>}
        <p className="text-muted-foreground text-sm mb-4">Reject document <strong className="text-foreground">{doc.documentNo}</strong>? This action is final.</p>
        <div><Label>Reason *</Label><Input value={actionNotes} onChange={e => setActionNotes(e.target.value)} placeholder="Reason for rejection..." /></div>
        <div className="flex justify-end gap-3 mt-6">
          <Button variant="outline" onClick={() => setRejectOpen(false)}>Cancel</Button>
          <Button variant="destructive" onClick={() => doAction("reject", actionNotes)}>Reject</Button>
        </div>
      </Modal>

      {/* REVISION MODAL */}
      <Modal isOpen={revisionOpen} onClose={() => setRevisionOpen(false)} title="Request Revision">
        {actionError && <div className="mb-4 p-3 rounded-xl bg-destructive/10 text-destructive text-sm">{actionError}</div>}
        <p className="text-muted-foreground text-sm mb-4">Request revision on <strong className="text-foreground">{doc.documentNo}</strong>.</p>
        <div><Label>Revision Notes *</Label><Input value={actionNotes} onChange={e => setActionNotes(e.target.value)} placeholder="What needs to be revised?" /></div>
        <div className="flex justify-end gap-3 mt-6">
          <Button variant="outline" onClick={() => setRevisionOpen(false)}>Cancel</Button>
          <Button className="bg-amber-500 hover:bg-amber-600 text-white" onClick={() => doAction("request_revision", actionNotes)}>Request Revision</Button>
        </div>
      </Modal>

      {/* REALIZATION MODAL */}
      <Modal isOpen={realizeOpen} onClose={() => setRealizeOpen(false)} title="Add Realization">
        <div className="space-y-4">
          <div><Label>Amount *</Label><Input type="number" min="0" value={realAmount} onChange={e => setRealAmount(e.target.value)} placeholder="0" /></div>
          <div><Label>Realization Date</Label><Input type="date" value={realDate} onChange={e => setRealDate(e.target.value)} /></div>
          <div><Label>Reference No</Label><Input value={realReference} onChange={e => setRealReference(e.target.value)} placeholder="Invoice or reference number" /></div>
          <div><Label>Notes</Label><Input value={realNotes} onChange={e => setRealNotes(e.target.value)} /></div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setRealizeOpen(false)}>Cancel</Button>
            <Button onClick={() => realizeMutation.mutate({ amount: Number(realAmount), realizationDate: realDate, referenceNo: realReference, notes: realNotes })} isLoading={realizeMutation.isPending}>Add Realization</Button>
          </div>
        </div>
      </Modal>

      {/* EXPENSE MODAL */}
      <Modal isOpen={expenseOpen} onClose={() => setExpenseOpen(false)} title="Add Expense">
        <div className="space-y-4">
          <div><Label>Amount *</Label><Input type="number" min="0" value={expAmount} onChange={e => setExpAmount(e.target.value)} placeholder="0" /></div>
          <div><Label>Expense Date</Label><Input type="date" value={expDate} onChange={e => setExpDate(e.target.value)} /></div>
          <div><Label>Category</Label><Input value={expCategory} onChange={e => setExpCategory(e.target.value)} placeholder="e.g. Transport, Accommodation" /></div>
          <div><Label>Notes</Label><Input value={expNotes} onChange={e => setExpNotes(e.target.value)} /></div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setExpenseOpen(false)}>Cancel</Button>
            <Button onClick={() => expenseMutation.mutate({ amount: Number(expAmount), expenseDate: expDate, category: expCategory, notes: expNotes })} isLoading={expenseMutation.isPending}>Add Expense</Button>
          </div>
        </div>
      </Modal>

      {/* CREATE REVISION MODAL */}
      <Modal isOpen={requestRevOpen} onClose={() => setRequestRevOpen(false)} title="Create Revision Request">
        {actionError && <div className="mb-4 p-3 rounded-xl bg-destructive/10 text-destructive text-sm">{actionError}</div>}
        <p className="text-sm text-muted-foreground mb-4">
          A revision will be created for <strong className="text-foreground">{doc.documentNo}</strong>. You can edit the header and line items before submitting it for admin review. The approved document remains unchanged until the revision is approved.
        </p>
        <div>
          <Label>Change Summary <span className="text-muted-foreground">(optional)</span></Label>
          <Input value={revChangeSummary} onChange={e => setRevChangeSummary(e.target.value)} placeholder="Briefly describe what you intend to change..." />
        </div>
        <div className="flex justify-end gap-3 mt-6">
          <Button variant="outline" onClick={() => setRequestRevOpen(false)}>Cancel</Button>
          <Button onClick={() => createRevisionMutation.mutate()} isLoading={createRevisionMutation.isPending}>
            <GitBranch className="h-4 w-4 mr-2" />Create &amp; Edit Revision
          </Button>
        </div>
      </Modal>

      {/* APPROVE REVISION MODAL */}
      <Modal isOpen={approveRevOpen !== null} onClose={() => setApproveRevOpen(null)} title="Approve Revision">
        <p className="text-sm text-muted-foreground mb-4">
          Approve this revision? The document will be updated with the revision content and the revision number will increment.
        </p>
        <div>
          <Label>Notes <span className="text-muted-foreground">(optional)</span></Label>
          <Input value={revReviewNote} onChange={e => setRevReviewNote(e.target.value)} placeholder="Approval notes..." />
        </div>
        <div className="flex justify-end gap-3 mt-6">
          <Button variant="outline" onClick={() => setApproveRevOpen(null)}>Cancel</Button>
          <Button className="bg-green-600 hover:bg-green-700 text-white"
            onClick={() => approveRevisionMutation.mutate({ revId: approveRevOpen!, note: revReviewNote })}
            isLoading={approveRevisionMutation.isPending}>
            Approve Revision
          </Button>
        </div>
      </Modal>

      {/* REJECT REVISION MODAL */}
      <Modal isOpen={rejectRevOpen !== null} onClose={() => setRejectRevOpen(null)} title="Reject Revision">
        <p className="text-sm text-muted-foreground mb-4">
          Reject this revision? The document will remain at its current approved state, completely unchanged.
        </p>
        <div>
          <Label>Reason <span className="text-muted-foreground">(optional)</span></Label>
          <Input value={revReviewNote} onChange={e => setRevReviewNote(e.target.value)} placeholder="Reason for rejection..." />
        </div>
        <div className="flex justify-end gap-3 mt-6">
          <Button variant="outline" onClick={() => setRejectRevOpen(null)}>Cancel</Button>
          <Button variant="destructive"
            onClick={() => rejectRevisionMutation.mutate({ revId: rejectRevOpen!, note: revReviewNote })}
            isLoading={rejectRevisionMutation.isPending}>
            Reject Revision
          </Button>
        </div>
      </Modal>
    </SidebarLayout>
  );
}
