import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { SidebarLayout } from "@/components/layout/SidebarLayout";
import { Button, Input, Label, Modal, Card } from "@/components/ui";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Search, Edit2, Trash2, Store, AlertCircle, CheckCircle, Globe, Info } from "lucide-react";
import { ExportToSheetsButton } from "@/components/ExportToSheetsButton";
import { useAuth } from "@/hooks/use-auth";

const BASE = import.meta.env.BASE_URL;

function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-3 p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm">
      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /><span>{message}</span>
    </div>
  );
}

const vendorSchema = z.object({
  vendorName: z.string().min(1, "Vendor name is required"),
  vendorType: z.string().optional().or(z.literal("")),
  category: z.string().optional().or(z.literal("")),
  city: z.string().optional().or(z.literal("")),
  phone: z.string().optional().or(z.literal("")),
  email: z.string().optional().or(z.literal("")),
  npwp: z.string().optional().or(z.literal("")),
  picName: z.string().optional().or(z.literal("")),
  paymentTerms: z.string().optional().or(z.literal("")),
  bankName: z.string().optional().or(z.literal("")),
  accountName: z.string().optional().or(z.literal("")),
  accountNumber: z.string().optional().or(z.literal("")),
  notes: z.string().optional().or(z.literal("")),
  isGlobal: z.boolean().optional(),
  isActive: z.boolean().default(true),
});
type VendorForm = z.infer<typeof vendorSchema>;

async function apiFetch(path: string, options?: RequestInit) {
  try {
    return await customFetch(`${BASE}api${path}`, options);
  } catch (err: any) {
    throw new Error(err.message || "Request failed");
  }
}

function VendorFormFields({ form }: { form: any }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div className="sm:col-span-2">
        <Label>Vendor Name *</Label>
        <Input {...form.register("vendorName")} placeholder="e.g. PT Maju Bersama" />
        {form.formState.errors.vendorName && (
          <p className="text-destructive text-xs mt-1">{form.formState.errors.vendorName.message}</p>
        )}
      </div>
      <div>
        <Label>Type</Label>
        <select {...form.register("vendorType")} className="flex h-11 w-full rounded-xl border-2 border-border bg-white px-4 py-2 text-sm focus:outline-none focus:border-primary">
          <option value="">Select type</option>
          <option value="goods">Goods</option>
          <option value="services">Services</option>
          <option value="both">Both</option>
        </select>
      </div>
      <div><Label>Category</Label><Input {...form.register("category")} placeholder="e.g. IT, Construction" /></div>
      <div><Label>City</Label><Input {...form.register("city")} /></div>
      <div><Label>Phone</Label><Input {...form.register("phone")} type="tel" /></div>
      <div><Label>Email</Label><Input {...form.register("email")} type="email" /></div>
      <div><Label>NPWP</Label><Input {...form.register("npwp")} placeholder="00.000.000.0-000.000" /></div>
      <div><Label>PIC Name</Label><Input {...form.register("picName")} /></div>
      <div><Label>Payment Terms</Label><Input {...form.register("paymentTerms")} placeholder="e.g. NET 30" /></div>
      <div><Label>Bank Name</Label><Input {...form.register("bankName")} /></div>
      <div><Label>Account Number</Label><Input {...form.register("accountNumber")} /></div>
      <div className="sm:col-span-2"><Label>Account Name</Label><Input {...form.register("accountName")} /></div>
      <div className="sm:col-span-2"><Label>Notes</Label><Input {...form.register("notes")} /></div>
      <div className="sm:col-span-2 flex items-center gap-2 pt-1">
        <input type="checkbox" id="vendor-active" {...form.register("isActive")} className="w-4 h-4 rounded" />
        <Label htmlFor="vendor-active" className="mb-0 cursor-pointer font-normal">Mark as Active</Label>
      </div>
    </div>
  );
}

export default function Vendors() {
  const { isSuperadmin, isGA } = useAuth();
  const [search, setSearch] = useState("");
  const [isCreateOpen, setCreateOpen] = useState(false);
  const [editingVendor, setEditingVendor] = useState<any>(null);
  const [deletingVendor, setDeletingVendor] = useState<any>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["vendors", search],
    queryFn: () => apiFetch(`/vendors?search=${encodeURIComponent(search)}&limit=100`),
  });

  const showSuccess = (msg: string) => { setSuccessMsg(msg); setTimeout(() => setSuccessMsg(null), 4000); };

  const createForm = useForm<VendorForm>({ resolver: zodResolver(vendorSchema), defaultValues: { isActive: true } });
  const editForm = useForm<VendorForm>({ resolver: zodResolver(vendorSchema) });

  const createMutation = useMutation({
    mutationFn: (body: any) => apiFetch("/vendors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["vendors"] });
      setCreateOpen(false);
      createForm.reset({ isActive: true });
      setCreateError(null);
      showSuccess("Vendor created successfully!");
    },
    onError: (e: any) => setCreateError(e.message),
  });

  const editMutation = useMutation({
    mutationFn: ({ id, body }: any) => apiFetch(`/vendors/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["vendors"] });
      setEditingVendor(null);
      setEditError(null);
      showSuccess("Vendor updated!");
    },
    onError: (e: any) => setEditError(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/vendors/${id}`, { method: "DELETE" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["vendors"] }); setDeletingVendor(null); showSuccess("Vendor deleted!"); },
    onError: (e: any) => alert(e.message),
  });

  const openCreate = () => { createForm.reset({ isActive: true }); setCreateError(null); setCreateOpen(true); };
  const openEdit = (v: any) => {
    const { vendorCode: _, ...rest } = v;
    editForm.reset(rest);
    setEditError(null);
    setEditingVendor(v);
  };

  const vendors: any[] = (data as any)?.data ?? [];

  return (
    <SidebarLayout>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-display font-bold text-primary">Vendors</h1>
          <p className="text-muted-foreground mt-1">Manage your vendor master data.</p>
        </div>
        <div className="flex items-center gap-2">
          <ExportToSheetsButton module="vendors" filters={{ search }} label="Export to Sheets" />
          {!isGA && (
            <Button onClick={openCreate} className="w-full md:w-auto">
              <Plus className="mr-2 h-4 w-4" /> Add Vendor
            </Button>
          )}
        </div>
      </div>

      {successMsg && (
        <div className="mb-4 flex items-start gap-3 p-3 rounded-xl bg-green-50 border border-green-200 text-green-700 text-sm">
          <CheckCircle className="h-4 w-4 shrink-0 mt-0.5" /><span>{successMsg}</span>
        </div>
      )}

      <Card className="overflow-hidden bg-white/50 backdrop-blur-sm">
        <div className="p-4 border-b border-border bg-white flex items-center gap-4">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search vendors..." className="pl-9 bg-secondary/30" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-muted-foreground uppercase bg-secondary/30 border-b border-border">
              <tr>
                <th className="px-6 py-4 font-semibold">Code</th>
                <th className="px-6 py-4 font-semibold">Name</th>
                <th className="px-6 py-4 font-semibold">Type</th>
                <th className="px-6 py-4 font-semibold">City</th>
                <th className="px-6 py-4 font-semibold">Status</th>
                {isSuperadmin && <th className="px-6 py-4 font-semibold">Scope</th>}
                {!isGA && <th className="px-6 py-4 font-semibold text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr><td colSpan={7} className="px-6 py-8 text-center text-muted-foreground">Loading vendors...</td></tr>
              ) : vendors.length === 0 ? (
                <tr><td colSpan={7} className="px-6 py-12 text-center">
                  <Store className="mx-auto h-12 w-12 text-muted-foreground/50 mb-3" />
                  <p className="text-lg font-medium">No vendors yet</p>
                  {!isGA && <p className="text-muted-foreground text-sm mt-1">Add your first vendor to get started.</p>}
                </td></tr>
              ) : vendors.map((v: any) => (
                <tr key={v.id} className="hover:bg-secondary/20 transition-colors">
                  <td className="px-6 py-4 font-mono text-xs font-medium text-primary">{v.vendorCode}</td>
                  <td className="px-6 py-4 font-semibold">{v.vendorName}</td>
                  <td className="px-6 py-4 text-muted-foreground capitalize">{v.vendorType || "—"}</td>
                  <td className="px-6 py-4 text-muted-foreground">{v.city || "—"}</td>
                  <td className="px-6 py-4">
                    {v.isActive
                      ? <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-green-100 text-green-700">Active</span>
                      : <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-red-100 text-red-700">Inactive</span>}
                  </td>
                  {isSuperadmin && (
                    <td className="px-6 py-4">
                      {v.isGlobal
                        ? <span className="inline-flex items-center gap-1 text-xs text-blue-600 font-medium"><Globe className="h-3 w-3" />Global</span>
                        : <span className="text-xs text-muted-foreground">Tenant</span>}
                    </td>
                  )}
                  {!isGA && (
                    <td className="px-6 py-4 text-right space-x-2">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(v)} className="h-8 w-8 text-blue-600 hover:bg-blue-50">
                        <Edit2 className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => setDeletingVendor(v)} className="h-8 w-8 text-destructive hover:bg-destructive/10">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* CREATE MODAL */}
      <Modal isOpen={isCreateOpen} onClose={() => { setCreateOpen(false); setCreateError(null); }} title="Add Vendor">
        <form onSubmit={createForm.handleSubmit(d => createMutation.mutate(d))} className="space-y-5">
          {createError && <ErrorBanner message={createError} />}

          {isSuperadmin && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-blue-50 border border-blue-100">
              <input type="checkbox" id="create-global" {...createForm.register("isGlobal")} className="w-4 h-4" />
              <Label htmlFor="create-global" className="mb-0 cursor-pointer text-blue-700 text-sm font-normal">
                Global Vendor (shared across all tenants)
              </Label>
            </div>
          )}

          <div className="flex items-start gap-2 p-3 rounded-xl bg-secondary/50 border border-border text-sm text-muted-foreground">
            <Info className="h-4 w-4 shrink-0 mt-0.5 text-primary/60" />
            <span>Vendor code will be generated automatically after saving.</span>
          </div>

          <VendorFormFields form={createForm} />

          <div className="pt-2 flex flex-col-reverse sm:flex-row justify-end gap-3 border-t border-border">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={createMutation.isPending}>Create Vendor</Button>
          </div>
        </form>
      </Modal>

      {/* EDIT MODAL */}
      <Modal isOpen={!!editingVendor} onClose={() => { setEditingVendor(null); setEditError(null); }} title="Edit Vendor">
        <form onSubmit={editForm.handleSubmit(d => editMutation.mutate({ id: editingVendor?.id, body: d }))} className="space-y-5">
          {editError && <ErrorBanner message={editError} />}

          {editingVendor?.vendorCode && (
            <div>
              <Label className="text-xs text-muted-foreground uppercase tracking-wide">Vendor Code</Label>
              <div className="flex h-11 w-full items-center rounded-xl border-2 border-border bg-secondary/40 px-4 font-mono text-sm font-semibold text-primary select-all">
                {editingVendor.vendorCode}
              </div>
              <p className="text-xs text-muted-foreground mt-1">Vendor code cannot be changed after creation.</p>
            </div>
          )}

          <VendorFormFields form={editForm} />

          <div className="pt-2 flex flex-col-reverse sm:flex-row justify-end gap-3 border-t border-border">
            <Button type="button" variant="outline" onClick={() => setEditingVendor(null)}>Cancel</Button>
            <Button type="submit" isLoading={editMutation.isPending}>Save Changes</Button>
          </div>
        </form>
      </Modal>

      {/* DELETE CONFIRM */}
      <Modal isOpen={!!deletingVendor} onClose={() => setDeletingVendor(null)} title="Delete Vendor">
        <p className="text-muted-foreground">
          Are you sure you want to delete <strong className="text-foreground">{deletingVendor?.vendorName}</strong>?
          {" "}<span className="font-mono text-xs text-primary">{deletingVendor?.vendorCode}</span>
          {" "}This action cannot be undone.
        </p>
        <div className="pt-6 flex flex-col-reverse sm:flex-row justify-end gap-3">
          <Button variant="outline" onClick={() => setDeletingVendor(null)}>Cancel</Button>
          <Button variant="destructive" onClick={() => deleteMutation.mutate(deletingVendor.id)} isLoading={deleteMutation.isPending}>Delete</Button>
        </div>
      </Modal>
    </SidebarLayout>
  );
}
