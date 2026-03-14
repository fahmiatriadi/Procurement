import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { SidebarLayout } from "@/components/layout/SidebarLayout";
import { Button, Input, Label, Card } from "@/components/ui";
import { ArrowLeft, Plus, Trash2, AlertCircle } from "lucide-react";
import { useLocation, useParams } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { format } from "date-fns";
import { VendorCombobox } from "@/components/VendorCombobox";

const BASE = import.meta.env.BASE_URL;

async function apiFetch(path: string, options?: RequestInit) {
  try {
    return await customFetch(`${BASE}api${path}`, options);
  } catch (err: any) {
    throw new Error(err.message || "Request failed");
  }
}

const EMPTY_ITEM = { itemNo: 1, description: "", remark: "", qty: 1, unit: "unit", unitPrice: 0, ppnApplicable: false, ppnRate: 11, pphApplicable: false, pphType: "", pphRate: 0, notes: "" };

function calcItem(item: any) {
  const subtotal = Number(item.qty) * Number(item.unitPrice);
  const ppnAmount = item.ppnApplicable ? (subtotal * Number(item.ppnRate)) / 100 : 0;
  const pphAmount = item.pphApplicable ? (subtotal * Number(item.pphRate)) / 100 : 0;
  return { subtotal, ppnAmount, pphAmount, totalAfterTax: subtotal + ppnAmount - pphAmount };
}

function formatIDR(n: number) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n);
}

export default function DocumentForm() {
  const { id } = useParams<{ id: string }>();
  const isEdit = !!id && id !== "new";
  const [, navigate] = useLocation();
  const { user, isSuperadmin } = useAuth();

  const [docType, setDocType] = useState("SPK");
  const [subject, setSubject] = useState("");
  const [vendorId, setVendorId] = useState<number | null>(null);
  const [issueDate, setIssueDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [branchCode, setBranchCode] = useState("");
  const [requesterName, setRequesterName] = useState("");
  const [requesterDept, setRequesterDept] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [currency, setCurrency] = useState("IDR");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState([{ ...EMPTY_ITEM }]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: existingDoc } = useQuery({
    queryKey: ["document", id],
    queryFn: () => apiFetch(`/documents/${id}`),
    enabled: isEdit,
  });

  const [initialVendor, setInitialVendor] = useState<any>(null);

  useEffect(() => {
    if (existingDoc && isEdit) {
      setDocType((existingDoc as any).documentType);
      setSubject((existingDoc as any).subject || "");
      setVendorId((existingDoc as any).vendorId ?? null);
      setInitialVendor((existingDoc as any).vendor ?? null);
      setIssueDate((existingDoc as any).issueDate ? format(new Date((existingDoc as any).issueDate), "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd"));
      setBranchCode((existingDoc as any).branchCode || "");
      setRequesterName((existingDoc as any).requesterName || "");
      setRequesterDept((existingDoc as any).requesterDepartment || "");
      setPaymentTerms((existingDoc as any).paymentTerms || "");
      setCurrency((existingDoc as any).currency || "IDR");
      setNotes((existingDoc as any).notes || "");
      if ((existingDoc as any).items?.length > 0) {
        setItems((existingDoc as any).items.map((i: any) => ({
          itemNo: i.itemNo, description: i.description, remark: i.remark || "",
          qty: Number(i.qty), unit: i.unit || "unit",
          unitPrice: Number(i.unitPrice), ppnApplicable: i.ppnApplicable, ppnRate: Number(i.ppnRate),
          pphApplicable: i.pphApplicable, pphType: i.pphType || "", pphRate: Number(i.pphRate), notes: i.notes || "",
          _id: i.id,
        })));
      }
    }
  }, [existingDoc]);

  const addItem = () => setItems(prev => [...prev, { ...EMPTY_ITEM, itemNo: prev.length + 1 }]);
  const removeItem = (idx: number) => setItems(prev => prev.filter((_, i) => i !== idx).map((x, i) => ({ ...x, itemNo: i + 1 })));
  const updateItem = (idx: number, field: string, value: any) => setItems(prev => prev.map((x, i) => i === idx ? { ...x, [field]: value } : x));

  const totals = items.reduce((acc, item) => {
    const c = calcItem(item);
    return { subtotal: acc.subtotal + c.subtotal, ppn: acc.ppn + c.ppnAmount, pph: acc.pph + c.pphAmount };
  }, { subtotal: 0, ppn: 0, pph: 0 });
  const grandTotal = totals.subtotal + totals.ppn;
  const netPayable = grandTotal - totals.pph;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) { setError("Subject is required."); return; }
    setSaving(true); setError(null);
    try {
      let docId: number;
      if (isEdit) {
        const updated = await apiFetch(`/documents/${id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ documentType: docType, subject, vendorId, issueDate, branchCode, requesterName, requesterDepartment: requesterDept, paymentTerms, currency, notes }),
        });
        docId = updated.id;
      } else {
        const created = await apiFetch("/documents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ documentType: docType, subject, vendorId, issueDate, branchCode, requesterName, requesterDepartment: requesterDept, paymentTerms, currency, notes }),
        });
        docId = created.id;
      }

      // Delete existing items and recreate (simplified approach for edit)
      if (isEdit && existingDoc?.items) {
        for (const old of existingDoc.items) {
          await apiFetch(`/documents/${docId}/items/${old.id}`, { method: "DELETE" }).catch(() => {});
        }
      }

      // Create all items
      for (const item of items) {
        await apiFetch(`/documents/${docId}/items`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...item, qty: Number(item.qty), unitPrice: Number(item.unitPrice) }),
        });
      }

      navigate(`/documents/${docId}`);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const editableStatuses = ["draft", "revision_requested", "revised"];
  if (isEdit && existingDoc && !editableStatuses.includes(existingDoc.status)) {
    return (
      <SidebarLayout>
        <div className="flex items-center gap-3 mb-6">
          <Button variant="ghost" onClick={() => navigate(`/documents/${id}`)}><ArrowLeft className="h-4 w-4 mr-2" />Back</Button>
        </div>
        <div className="text-center py-16">
          <AlertCircle className="mx-auto h-12 w-12 text-amber-500 mb-4" />
          <h2 className="text-xl font-semibold">Cannot Edit Document</h2>
          <p className="text-muted-foreground mt-2">This document has status <strong>{existingDoc.status}</strong> and cannot be edited.</p>
        </div>
      </SidebarLayout>
    );
  }

  return (
    <SidebarLayout>
      <div className="flex items-center gap-3 mb-6">
        <Button variant="ghost" onClick={() => navigate(isEdit ? `/documents/${id}` : "/documents")}><ArrowLeft className="h-4 w-4 mr-2" />Back</Button>
        <h1 className="text-2xl font-display font-bold text-primary">{isEdit ? "Edit Document" : "Create Document"}</h1>
      </div>

      {error && <div className="mb-4 flex items-start gap-3 p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm"><AlertCircle className="h-4 w-4 mt-0.5 shrink-0" /><span>{error}</span></div>}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Header */}
        <Card className="p-6 bg-white">
          <h2 className="font-semibold text-primary mb-4">Document Information</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <Label>Document Type *</Label>
              <select value={docType} onChange={e => setDocType(e.target.value)} disabled={isEdit} className="flex h-11 w-full rounded-xl border-2 border-border bg-white px-4 py-2 text-sm">
                <option value="SPK">SPK (Service)</option>
                <option value="PO">PO (Purchase Order)</option>
              </select>
            </div>
            <div>
              <Label>Issue Date *</Label>
              <Input type="date" value={issueDate} onChange={e => setIssueDate(e.target.value)} />
            </div>
            <div>
              <Label>Currency</Label>
              <select value={currency} onChange={e => setCurrency(e.target.value)} className="flex h-11 w-full rounded-xl border-2 border-border bg-white px-4 py-2 text-sm">
                <option value="IDR">IDR</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
              </select>
            </div>
            <div className="lg:col-span-3">
              <Label>Subject / Title *</Label>
              <Input value={subject} onChange={e => setSubject(e.target.value)} placeholder="Brief description of the procurement" />
            </div>
            <div>
              <Label>Vendor</Label>
              <VendorCombobox
                value={vendorId}
                onChange={(id) => setVendorId(id)}
                initialVendor={initialVendor}
                placeholder="Search by name or code…"
              />
            </div>
            <div>
              <Label>Branch Code</Label>
              <Input value={branchCode} onChange={e => setBranchCode(e.target.value)} placeholder="e.g. JKT" />
            </div>
            <div>
              <Label>Payment Terms</Label>
              <Input value={paymentTerms} onChange={e => setPaymentTerms(e.target.value)} placeholder="e.g. NET 30" />
            </div>
            <div>
              <Label>Requester Name</Label>
              <Input value={requesterName} onChange={e => setRequesterName(e.target.value)} />
            </div>
            <div>
              <Label>Requester Department</Label>
              <Input value={requesterDept} onChange={e => setRequesterDept(e.target.value)} />
            </div>
            <div className="lg:col-span-3">
              <Label>Notes</Label>
              <Input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Additional notes or terms" />
            </div>
          </div>
        </Card>

        {/* Items */}
        <Card className="p-6 bg-white">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-primary">Line Items</h2>
            <Button type="button" variant="outline" size="sm" onClick={addItem}><Plus className="h-4 w-4 mr-1" />Add Item</Button>
          </div>
          <div className="space-y-4">
            {items.map((item, idx) => {
              const calc = calcItem(item);
              return (
                <div key={idx} className="border-2 border-border rounded-xl p-4 relative">
                  <div className="absolute top-3 right-3 flex items-center gap-2">
                    <span className="text-xs text-muted-foreground font-mono">#{item.itemNo}</span>
                    {items.length > 1 && (
                      <Button type="button" variant="ghost" size="icon" className="h-6 w-6 text-red-500" onClick={() => removeItem(idx)}><Trash2 className="h-3 w-3" /></Button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
                    <div className="lg:col-span-4">
                      <Label>Description *</Label>
                      <Input value={item.description} onChange={e => updateItem(idx, "description", e.target.value)} placeholder="Item description" />
                    </div>
                    <div className="lg:col-span-4">
                      <Label className="flex items-center gap-1.5">
                        Remark
                        <span className="text-xs font-normal text-muted-foreground">(optional)</span>
                      </Label>
                      <textarea
                        value={item.remark || ""}
                        onChange={e => updateItem(idx, "remark", e.target.value)}
                        placeholder="Additional details or technical specifications, e.g. include operator, fuel excluded, location: Balikpapan site."
                        rows={2}
                        className="flex w-full rounded-xl border-2 border-border bg-white px-4 py-2.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors resize-none"
                      />
                    </div>
                    <div>
                      <Label>Qty</Label>
                      <Input type="number" min="0" step="0.01" value={item.qty} onChange={e => updateItem(idx, "qty", e.target.value)} />
                    </div>
                    <div><Label>Unit</Label><Input value={item.unit} onChange={e => updateItem(idx, "unit", e.target.value)} placeholder="e.g. pcs, kg" /></div>
                    <div>
                      <Label>Unit Price</Label>
                      <Input type="number" min="0" step="1" value={item.unitPrice} onChange={e => updateItem(idx, "unitPrice", e.target.value)} />
                    </div>
                    <div className="flex items-end">
                      <div className="w-full rounded-xl bg-secondary/30 px-4 py-3 text-sm">
                        <div className="text-xs text-muted-foreground">Subtotal</div>
                        <div className="font-semibold text-primary">{formatIDR(calc.subtotal)}</div>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="flex items-center gap-2 col-span-2 md:col-span-1">
                      <input type="checkbox" checked={item.ppnApplicable} onChange={e => updateItem(idx, "ppnApplicable", e.target.checked)} className="w-4 h-4" />
                      <Label className="mb-0 text-xs">PPN</Label>
                      {item.ppnApplicable && <Input type="number" value={item.ppnRate} onChange={e => updateItem(idx, "ppnRate", e.target.value)} className="w-16 h-8 text-xs" />}
                      {item.ppnApplicable && <span className="text-xs text-muted-foreground">%</span>}
                    </div>
                    <div className="flex items-center gap-2 col-span-2 md:col-span-1">
                      <input type="checkbox" checked={item.pphApplicable} onChange={e => updateItem(idx, "pphApplicable", e.target.checked)} className="w-4 h-4" />
                      <Label className="mb-0 text-xs">PPh</Label>
                      {item.pphApplicable && <Input type="number" value={item.pphRate} onChange={e => updateItem(idx, "pphRate", e.target.value)} className="w-16 h-8 text-xs" />}
                      {item.pphApplicable && <span className="text-xs text-muted-foreground">%</span>}
                    </div>
                    <div className="col-span-2 text-right">
                      {item.ppnApplicable && <div className="text-xs text-muted-foreground">PPN: {formatIDR(calc.ppnAmount)}</div>}
                      {item.pphApplicable && <div className="text-xs text-muted-foreground">PPh: -{formatIDR(calc.pphAmount)}</div>}
                      <div className="text-sm font-semibold text-primary">Net: {formatIDR(calc.totalAfterTax)}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Totals */}
          <div className="mt-6 flex justify-end">
            <div className="w-full max-w-sm border-2 border-border rounded-xl overflow-hidden">
              <div className="flex justify-between px-4 py-2 bg-secondary/30 text-sm">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-medium">{formatIDR(totals.subtotal)}</span>
              </div>
              <div className="flex justify-between px-4 py-2 text-sm">
                <span className="text-muted-foreground">Total PPN</span>
                <span className="font-medium">{formatIDR(totals.ppn)}</span>
              </div>
              <div className="flex justify-between px-4 py-2 text-sm">
                <span className="text-muted-foreground">Total PPh</span>
                <span className="font-medium text-red-600">-{formatIDR(totals.pph)}</span>
              </div>
              <div className="flex justify-between px-4 py-3 bg-primary text-white">
                <span className="font-semibold">Grand Total</span>
                <span className="font-bold">{formatIDR(grandTotal)}</span>
              </div>
              <div className="flex justify-between px-4 py-2 bg-accent/20 text-sm">
                <span className="text-muted-foreground">Net Payable</span>
                <span className="font-semibold text-primary">{formatIDR(netPayable)}</span>
              </div>
            </div>
          </div>
        </Card>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => navigate(isEdit ? `/documents/${id}` : "/documents")}>Cancel</Button>
          <Button type="submit" isLoading={saving}>{isEdit ? "Save Changes" : "Create Document"}</Button>
        </div>
      </form>
    </SidebarLayout>
  );
}
