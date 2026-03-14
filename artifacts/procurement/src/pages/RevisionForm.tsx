import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { SidebarLayout } from "@/components/layout/SidebarLayout";
import { Button, Input, Label, Card } from "@/components/ui";
import { ArrowLeft, Save, Send, Plus, Trash2, AlertCircle, GitBranch, CheckCircle2 } from "lucide-react";
import { format } from "date-fns";
import { useLocation, useParams } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { VendorCombobox } from "@/components/VendorCombobox";

const BASE = import.meta.env.BASE_URL;

async function apiFetch(path: string, opts?: RequestInit) {
  try {
    return await customFetch(`${BASE}api${path}`, opts);
  } catch (err: any) {
    throw new Error(err.message || "Request failed");
  }
}

const STATUS_STYLE: Record<string, string> = {
  draft: "bg-gray-100 text-gray-600",
  submitted: "bg-blue-100 text-blue-700",
  approved: "bg-green-100 text-green-700",
  rejected: "bg-red-100 text-red-700",
};

function formatIDR(n: number | string) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(Number(n));
}

type ItemRow = {
  _key: string;
  itemNo: number;
  itemType: string;
  description: string;
  remark: string;
  qty: number;
  unit: string;
  unitPrice: number;
  ppnApplicable: boolean;
  ppnRate: number;
  pphApplicable: boolean;
  pphType: string;
  pphRate: number;
  notes: string;
};

function makeKey() {
  return Math.random().toString(36).slice(2);
}

function emptyItem(itemNo: number): ItemRow {
  return { _key: makeKey(), itemNo, itemType: "", description: "", remark: "", qty: 1, unit: "", unitPrice: 0, ppnApplicable: false, ppnRate: 11, pphApplicable: false, pphType: "", pphRate: 0, notes: "" };
}

function calcItem(item: ItemRow) {
  const subtotal = item.qty * item.unitPrice;
  const ppn = item.ppnApplicable ? (subtotal * item.ppnRate) / 100 : 0;
  const pph = item.pphApplicable ? (subtotal * item.pphRate) / 100 : 0;
  return { subtotal, ppn, pph, total: subtotal + ppn - pph };
}

export default function RevisionForm() {
  const { id, revId } = useParams<{ id: string; revId: string }>();
  const [, navigate] = useLocation();
  const { isSuperadmin, isAdmin } = useAuth();
  const qc = useQueryClient();

  const [header, setHeader] = useState({
    vendorId: null as number | null,
    subject: "",
    issueDate: format(new Date(), "yyyy-MM-dd"),
    currency: "IDR",
    paymentTerms: "",
    notes: "",
    requesterDepartment: "",
    requesterName: "",
    branchCode: "",
    changeSummary: "",
  });
  const [items, setItems] = useState<ItemRow[]>([]);
  const [initialVendor, setInitialVendor] = useState<any>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const showSuccess = (m: string) => { setSuccessMsg(m); setTimeout(() => setSuccessMsg(null), 4000); };

  const { data: doc } = useQuery({
    queryKey: ["document", id],
    queryFn: () => apiFetch(`/documents/${id}`),
  });

  const { data: revision, isLoading } = useQuery({
    queryKey: ["revision", id, revId],
    queryFn: () => apiFetch(`/documents/${id}/revisions/${revId}`),
  });

  // Populate form from revision snapshot
  useEffect(() => {
    if (!revision) return;
    const h = (revision.snapshotHeaderJson as any) ?? {};
    setHeader({
      vendorId: h.vendorId ?? null,
      subject: h.subject ?? "",
      issueDate: h.issueDate ? h.issueDate.slice(0, 10) : format(new Date(), "yyyy-MM-dd"),
      currency: h.currency ?? "IDR",
      paymentTerms: h.paymentTerms ?? "",
      notes: h.notes ?? "",
      requesterDepartment: h.requesterDepartment ?? "",
      requesterName: h.requesterName ?? "",
      branchCode: h.branchCode ?? "",
      changeSummary: revision.changeSummary ?? "",
    });
    const snapshotItems: any[] = (revision.snapshotItemsJson as any[]) ?? [];
    setItems(snapshotItems.map((i: any) => ({
      _key: makeKey(),
      itemNo: i.itemNo,
      itemType: i.itemType ?? "",
      description: i.description ?? "",
      remark: i.remark ?? i.specification ?? "",
      qty: Number(i.qty ?? 1),
      unit: i.unit ?? "",
      unitPrice: Number(i.unitPrice ?? 0),
      ppnApplicable: Boolean(i.ppnApplicable),
      ppnRate: Number(i.ppnRate ?? 11),
      pphApplicable: Boolean(i.pphApplicable),
      pphType: i.pphType ?? "",
      pphRate: Number(i.pphRate ?? 0),
      notes: i.notes ?? "",
    })));
    setIsDirty(false);
  }, [revision]);

  // Load initial vendor for combobox
  useEffect(() => {
    const vendorId = (revision?.snapshotHeaderJson as any)?.vendorId;
    if (!vendorId) { setInitialVendor(null); return; }
    apiFetch(`/vendors/${vendorId}`).then(v => setInitialVendor(v)).catch(() => {});
  }, [revision]);

  const isReadOnly = revision && !["draft"].includes(revision.status);
  const isSubmitted = revision?.status === "submitted";

  const saveMutation = useMutation({
    mutationFn: () => apiFetch(`/documents/${id}/revisions/${revId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        changeSummary: header.changeSummary || null,
        header: {
          vendorId: header.vendorId,
          subject: header.subject,
          issueDate: header.issueDate,
          currency: header.currency,
          paymentTerms: header.paymentTerms || null,
          notes: header.notes || null,
          requesterDepartment: header.requesterDepartment || null,
          requesterName: header.requesterName || null,
          branchCode: header.branchCode || null,
        },
        items: items.map((item, idx) => ({
          itemNo: idx + 1,
          itemType: item.itemType || null,
          description: item.description,
          remark: item.remark || null,
          qty: item.qty,
          unit: item.unit || null,
          unitPrice: item.unitPrice,
          ppnApplicable: item.ppnApplicable,
          ppnRate: item.ppnRate,
          pphApplicable: item.pphApplicable,
          pphType: item.pphType || null,
          pphRate: item.pphRate,
          notes: item.notes || null,
        })),
      }),
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["revision", id, revId] });
      setIsDirty(false);
      setSaveError(null);
      showSuccess("Changes saved.");
    },
    onError: (e: any) => setSaveError(e.message),
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (isDirty) await saveMutation.mutateAsync();
      return apiFetch(`/documents/${id}/revisions/${revId}/submit`, { method: "POST" });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["revision", id, revId] });
      qc.invalidateQueries({ queryKey: ["document-revisions", id] });
      showSuccess("Revision submitted for admin review.");
    },
    onError: (e: any) => setSaveError(e.message),
  });

  function setHeaderField(field: keyof typeof header, value: any) {
    setHeader(h => ({ ...h, [field]: value }));
    setIsDirty(true);
  }

  function addItem() {
    setItems(prev => [...prev, emptyItem(prev.length + 1)]);
    setIsDirty(true);
  }

  function updateItem(key: string, field: keyof ItemRow, value: any) {
    setItems(prev => prev.map(i => i._key === key ? { ...i, [field]: value } : i));
    setIsDirty(true);
  }

  function removeItem(key: string) {
    setItems(prev => prev.filter(i => i._key !== key).map((i, idx) => ({ ...i, itemNo: idx + 1 })));
    setIsDirty(true);
  }

  const grandTotal = items.reduce((sum, item) => {
    const { total } = calcItem(item);
    return sum + total;
  }, 0);

  if (isLoading) {
    return (
      <SidebarLayout>
        <div className="flex items-center justify-center py-24">
          <div className="w-10 h-10 border-4 border-primary border-t-accent rounded-full animate-spin" />
        </div>
      </SidebarLayout>
    );
  }

  if (!revision) {
    return (
      <SidebarLayout>
        <div className="text-center py-16">
          <AlertCircle className="mx-auto h-12 w-12 text-destructive mb-4" />
          <h2 className="text-xl font-semibold">Revision Not Found</h2>
          <Button className="mt-6" onClick={() => navigate(`/documents/${id}`)}>Back to Document</Button>
        </div>
      </SidebarLayout>
    );
  }

  return (
    <SidebarLayout>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-6">
        <div className="flex items-start gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate(`/documents/${id}`)} className="mt-1 shrink-0">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-xs text-muted-foreground font-medium">
                {doc?.documentNo || `Document #${id}`}
              </span>
              <GitBranch className="h-4 w-4 text-blue-500" />
              <h1 className="text-xl font-display font-bold text-primary">Rev {revision.revisionNo}</h1>
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${STATUS_STYLE[revision.status] || "bg-gray-100 text-gray-600"}`}>
                {revision.status.charAt(0).toUpperCase() + revision.status.slice(1)}
              </span>
            </div>
            <p className="text-muted-foreground text-sm mt-0.5">
              {doc?.subject || "Revision"}
              {revision.changeSummary && <span className="ml-2 text-muted-foreground">— {revision.changeSummary}</span>}
            </p>
          </div>
        </div>
        {!isReadOnly && (
          <div className="flex gap-2 pl-12 sm:pl-0">
            <Button variant="outline" size="sm" onClick={() => saveMutation.mutate()} isLoading={saveMutation.isPending} disabled={!isDirty}>
              <Save className="h-4 w-4 mr-2" />Save
            </Button>
            <Button size="sm" onClick={() => submitMutation.mutate()} isLoading={submitMutation.isPending}>
              <Send className="h-4 w-4 mr-2" />Submit for Approval
            </Button>
          </div>
        )}
        {isSubmitted && (isSuperadmin || isAdmin) && (
          <p className="text-sm text-blue-700 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2 pl-12 sm:pl-3">
            Pending review — use the document page to approve or reject.
          </p>
        )}
      </div>

      {successMsg && (
        <div className="mb-6 flex items-center gap-3 p-3 rounded-xl bg-green-50 border border-green-200 text-green-700 text-sm">
          <CheckCircle2 className="h-4 w-4 shrink-0" />{successMsg}
        </div>
      )}
      {saveError && (
        <div className="mb-6 p-3 rounded-xl bg-destructive/10 text-destructive text-sm flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />{saveError}
        </div>
      )}

      {/* Read-only notice for non-draft revisions */}
      {isReadOnly && (
        <div className="mb-6 p-4 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-sm flex items-start gap-3">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">This revision is {revision.status} and cannot be edited.</p>
            {revision.reviewedByUser && (
              <p className="mt-1">Reviewed by {revision.reviewedByUser.name}{revision.reviewNote ? `: "${revision.reviewNote}"` : ""}</p>
            )}
          </div>
        </div>
      )}

      <div className="space-y-6">
        {/* Change Summary */}
        <Card className="p-6 bg-white">
          <h2 className="font-semibold text-primary mb-4">Revision Details</h2>
          <div>
            <Label>Change Summary <span className="text-muted-foreground text-xs">(what is being changed and why)</span></Label>
            <textarea
              className="w-full mt-1 rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
              rows={2}
              disabled={!!isReadOnly}
              value={header.changeSummary}
              onChange={e => setHeaderField("changeSummary", e.target.value)}
              placeholder="Describe what is being changed and why..."
            />
          </div>
        </Card>

        {/* Header Fields */}
        <Card className="p-6 bg-white">
          <h2 className="font-semibold text-primary mb-4">Header Information</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <Label>Subject *</Label>
              <Input
                value={header.subject}
                onChange={e => setHeaderField("subject", e.target.value)}
                placeholder="Document subject"
                disabled={!!isReadOnly}
              />
            </div>
            <div className="md:col-span-2">
              <Label>Vendor</Label>
              <VendorCombobox
                initialVendor={initialVendor}
                onChange={(vendorId) => { setHeaderField("vendorId", vendorId); }}
                disabled={!!isReadOnly}
              />
            </div>
            <div>
              <Label>Issue Date</Label>
              <Input type="date" value={header.issueDate} onChange={e => setHeaderField("issueDate", e.target.value)} disabled={!!isReadOnly} />
            </div>
            <div>
              <Label>Currency</Label>
              <Input value={header.currency} onChange={e => setHeaderField("currency", e.target.value)} disabled={!!isReadOnly} />
            </div>
            <div>
              <Label>Payment Terms</Label>
              <Input value={header.paymentTerms} onChange={e => setHeaderField("paymentTerms", e.target.value)} placeholder="e.g. NET 30" disabled={!!isReadOnly} />
            </div>
            <div>
              <Label>Branch Code</Label>
              <Input value={header.branchCode} onChange={e => setHeaderField("branchCode", e.target.value)} placeholder="e.g. JKT" disabled={!!isReadOnly} />
            </div>
            <div>
              <Label>Requester Department</Label>
              <Input value={header.requesterDepartment} onChange={e => setHeaderField("requesterDepartment", e.target.value)} disabled={!!isReadOnly} />
            </div>
            <div>
              <Label>Requester Name</Label>
              <Input value={header.requesterName} onChange={e => setHeaderField("requesterName", e.target.value)} disabled={!!isReadOnly} />
            </div>
            <div className="md:col-span-2">
              <Label>Notes</Label>
              <textarea
                className="w-full mt-1 rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
                rows={2}
                disabled={!!isReadOnly}
                value={header.notes}
                onChange={e => setHeaderField("notes", e.target.value)}
                placeholder="Additional notes..."
              />
            </div>
          </div>
        </Card>

        {/* Line Items */}
        <Card className="p-6 bg-white">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-primary">Line Items</h2>
            {!isReadOnly && (
              <Button size="sm" variant="outline" onClick={addItem}>
                <Plus className="h-4 w-4 mr-1" />Add Item
              </Button>
            )}
          </div>

          {items.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">No line items. {!isReadOnly && 'Click "Add Item" to start.'}</p>
          ) : (
            <div className="space-y-4">
              {items.map((item) => {
                const { subtotal, ppn, pph, total } = calcItem(item);
                return (
                  <div key={item._key} className="border border-border rounded-xl p-4 space-y-3 bg-secondary/10">
                    {/* Row 1: Item No + Description + Delete */}
                    <div className="grid grid-cols-12 gap-2 items-start">
                      <div className="col-span-1">
                        <Label className="text-xs">No.</Label>
                        <Input className="text-center" value={item.itemNo} readOnly disabled />
                      </div>
                      <div className="col-span-10">
                        <Label className="text-xs">Description *</Label>
                        <Input value={item.description} onChange={e => updateItem(item._key, "description", e.target.value)} placeholder="Item description" disabled={!!isReadOnly} />
                      </div>
                      {!isReadOnly && (
                        <div className="col-span-1 pt-5">
                          <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" onClick={() => removeItem(item._key)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </div>

                    {/* Remark */}
                    <div>
                      <Label className="text-xs">Remark <span className="text-muted-foreground">(optional)</span></Label>
                      <textarea
                        className="w-full mt-0.5 rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
                        rows={2}
                        disabled={!!isReadOnly}
                        value={item.remark}
                        onChange={e => updateItem(item._key, "remark", e.target.value)}
                        placeholder="Additional details or technical specifications..."
                      />
                    </div>

                    {/* Row 2: Qty, Unit, Unit Price */}
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <Label className="text-xs">Qty</Label>
                        <Input type="number" min="0" value={item.qty} onChange={e => updateItem(item._key, "qty", Number(e.target.value))} disabled={!!isReadOnly} />
                      </div>
                      <div>
                        <Label className="text-xs">Unit</Label>
                        <Input value={item.unit} onChange={e => updateItem(item._key, "unit", e.target.value)} placeholder="Unit" disabled={!!isReadOnly} />
                      </div>
                      <div>
                        <Label className="text-xs">Unit Price</Label>
                        <Input type="number" min="0" value={item.unitPrice} onChange={e => updateItem(item._key, "unitPrice", Number(e.target.value))} disabled={!!isReadOnly} />
                      </div>
                    </div>

                    {/* Tax */}
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input type="checkbox" checked={item.ppnApplicable} onChange={e => updateItem(item._key, "ppnApplicable", e.target.checked)} disabled={!!isReadOnly} />
                          <span className="text-xs font-medium">PPN</span>
                        </label>
                        {item.ppnApplicable && (
                          <div className="flex items-center gap-1">
                            <Input type="number" min="0" max="100" className="w-20" value={item.ppnRate} onChange={e => updateItem(item._key, "ppnRate", Number(e.target.value))} disabled={!!isReadOnly} />
                            <span className="text-xs text-muted-foreground">%</span>
                          </div>
                        )}
                      </div>
                      <div className="space-y-1.5">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input type="checkbox" checked={item.pphApplicable} onChange={e => updateItem(item._key, "pphApplicable", e.target.checked)} disabled={!!isReadOnly} />
                          <span className="text-xs font-medium">PPh</span>
                        </label>
                        {item.pphApplicable && (
                          <div className="flex items-center gap-2">
                            <Input value={item.pphType} onChange={e => updateItem(item._key, "pphType", e.target.value)} placeholder="Type" className="w-20" disabled={!!isReadOnly} />
                            <div className="flex items-center gap-1">
                              <Input type="number" min="0" max="100" className="w-20" value={item.pphRate} onChange={e => updateItem(item._key, "pphRate", Number(e.target.value))} disabled={!!isReadOnly} />
                              <span className="text-xs text-muted-foreground">%</span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Calculated totals */}
                    <div className="flex justify-end gap-4 pt-1 text-sm border-t border-border">
                      <span className="text-muted-foreground">Subtotal: <span className="font-medium text-foreground">{formatIDR(subtotal)}</span></span>
                      {item.ppnApplicable && <span className="text-muted-foreground">PPN: <span className="font-medium text-foreground">{formatIDR(ppn)}</span></span>}
                      {item.pphApplicable && <span className="text-muted-foreground">PPh: <span className="font-medium text-foreground">({formatIDR(pph)})</span></span>}
                      <span className="font-semibold text-primary">{formatIDR(total)}</span>
                    </div>
                  </div>
                );
              })}

              {/* Grand Total */}
              <div className="flex justify-end pt-2 border-t-2 border-border">
                <span className="text-base font-bold text-primary">Grand Total: {formatIDR(grandTotal)}</span>
              </div>
            </div>
          )}
        </Card>

        {/* Bottom Action Bar */}
        {!isReadOnly && (
          <div className="flex justify-between items-center py-4">
            <Button variant="outline" onClick={() => navigate(`/documents/${id}`)}>
              <ArrowLeft className="h-4 w-4 mr-2" />Back to Document
            </Button>
            <div className="flex gap-3">
              <Button variant="outline" onClick={() => saveMutation.mutate()} isLoading={saveMutation.isPending} disabled={!isDirty}>
                <Save className="h-4 w-4 mr-2" />Save Changes
              </Button>
              <Button onClick={() => submitMutation.mutate()} isLoading={submitMutation.isPending}>
                <Send className="h-4 w-4 mr-2" />Submit for Approval
              </Button>
            </div>
          </div>
        )}

        {isReadOnly && (
          <div className="flex justify-start py-4">
            <Button variant="outline" onClick={() => navigate(`/documents/${id}`)}>
              <ArrowLeft className="h-4 w-4 mr-2" />Back to Document
            </Button>
          </div>
        )}
      </div>
    </SidebarLayout>
  );
}
