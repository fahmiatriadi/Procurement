import { useState } from "react";
import { 
  useListTenants, 
  useCreateTenant, 
  useUpdateTenant, 
  useDeleteTenant,
  getListTenantsQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { SidebarLayout } from "@/components/layout/SidebarLayout";
import { Button, Input, Label, Modal, Badge, Card } from "@/components/ui";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { format } from "date-fns";
import { Plus, Search, Edit2, Trash2, Building2, CheckCircle, AlertCircle } from "lucide-react";

const tenantSchema = z.object({
  name: z.string().min(2, "Tenant name must be at least 2 characters"),
  code: z.string().min(2, "Tenant code must be at least 2 characters"),
  email: z.string().email("Invalid email address").optional().or(z.literal("")),
  phone: z.string().optional().or(z.literal("")),
  address: z.string().optional().or(z.literal("")),
  defaultBranchCode: z.string().optional().or(z.literal("")),
  isActive: z.boolean().default(true),
});

type TenantForm = z.infer<typeof tenantSchema>;

function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-3 p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm">
      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
      <span>{message}</span>
    </div>
  );
}

function SuccessBanner({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-3 p-3 rounded-xl bg-green-500/10 border border-green-500/20 text-green-700 text-sm">
      <CheckCircle className="h-4 w-4 shrink-0 mt-0.5" />
      <span>{message}</span>
    </div>
  );
}

export default function Tenants() {
  const [search, setSearch] = useState("");
  const [isCreateModalOpen, setCreateModalOpen] = useState(false);
  const [editingTenant, setEditingTenant] = useState<any>(null);
  const [deletingTenant, setDeletingTenant] = useState<any>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const queryClient = useQueryClient();
  const { data, isLoading } = useListTenants({ search });

  const { mutate: createTenant, isPending: isCreating } = useCreateTenant({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListTenantsQueryKey() });
        setCreateModalOpen(false);
        createForm.reset();
        setCreateError(null);
        setSuccessMessage("Tenant created successfully!");
        setTimeout(() => setSuccessMessage(null), 4000);
      },
      onError: (err: any) => {
        const msg =
          err?.data?.message ||
          err?.message ||
          "Failed to create tenant. Please try again.";
        const isDuplicate =
          msg.toLowerCase().includes("duplicate") ||
          msg.toLowerCase().includes("unique") ||
          msg.toLowerCase().includes("already");
        setCreateError(
          isDuplicate
            ? "A tenant with this code already exists. Please use a different code."
            : msg
        );
      },
    },
  });

  const { mutate: updateTenant, isPending: isUpdating } = useUpdateTenant({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListTenantsQueryKey() });
        setEditingTenant(null);
        setEditError(null);
        setSuccessMessage("Tenant updated successfully!");
        setTimeout(() => setSuccessMessage(null), 4000);
      },
      onError: (err: any) => {
        const msg =
          err?.data?.message ||
          err?.message ||
          "Failed to update tenant. Please try again.";
        const isDuplicate =
          msg.toLowerCase().includes("duplicate") ||
          msg.toLowerCase().includes("unique") ||
          msg.toLowerCase().includes("already");
        setEditError(
          isDuplicate
            ? "A tenant with this code already exists. Please use a different code."
            : msg
        );
      },
    },
  });

  const { mutate: deleteTenant, isPending: isDeleting } = useDeleteTenant({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListTenantsQueryKey() });
        setDeletingTenant(null);
        setSuccessMessage("Tenant deleted successfully!");
        setTimeout(() => setSuccessMessage(null), 4000);
      },
      onError: (err: any) => {
        const msg = err?.data?.message || err?.message || "Failed to delete tenant.";
        setSuccessMessage(null);
        alert(msg);
      },
    },
  });

  const createForm = useForm<TenantForm>({ resolver: zodResolver(tenantSchema), defaultValues: { isActive: true } });
  const editForm = useForm<TenantForm>({ resolver: zodResolver(tenantSchema) });

  const openEdit = (tenant: any) => {
    editForm.reset({
      name: tenant.name,
      code: tenant.code,
      email: tenant.email || "",
      phone: tenant.phone || "",
      address: tenant.address || "",
      defaultBranchCode: tenant.defaultBranchCode || "",
      isActive: tenant.isActive,
    });
    setEditError(null);
    setEditingTenant(tenant);
  };

  const handleCreate = (formData: TenantForm) => {
    setCreateError(null);
    createTenant({
      data: {
        name: formData.name,
        code: formData.code.toUpperCase(),
        email: formData.email || undefined,
        phone: formData.phone || undefined,
        address: formData.address || undefined,
        defaultBranchCode: formData.defaultBranchCode || undefined,
        isActive: formData.isActive,
      },
    });
  };

  const handleEdit = (formData: TenantForm) => {
    setEditError(null);
    updateTenant({
      id: editingTenant.id,
      data: {
        name: formData.name,
        code: formData.code.toUpperCase(),
        email: formData.email || undefined,
        phone: formData.phone || undefined,
        address: formData.address || undefined,
        defaultBranchCode: formData.defaultBranchCode || undefined,
        isActive: formData.isActive,
      },
    });
  };

  return (
    <SidebarLayout>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-display font-bold text-primary">Tenants</h1>
          <p className="text-muted-foreground mt-1">Manage organizations and their branches.</p>
        </div>
        <Button onClick={() => { setCreateModalOpen(true); setCreateError(null); createForm.reset({ isActive: true }); }} className="w-full md:w-auto">
          <Plus className="mr-2 h-4 w-4" /> Add Tenant
        </Button>
      </div>

      {successMessage && (
        <div className="mb-4">
          <SuccessBanner message={successMessage} />
        </div>
      )}

      <Card className="overflow-hidden bg-white/50 backdrop-blur-sm">
        <div className="p-4 border-b border-border bg-white flex items-center gap-4">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input 
              placeholder="Search tenants..." 
              className="pl-9 bg-secondary/30"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-muted-foreground uppercase bg-secondary/30 border-b border-border">
              <tr>
                <th className="px-6 py-4 font-semibold">Tenant Info</th>
                <th className="px-6 py-4 font-semibold">Contact</th>
                <th className="px-6 py-4 font-semibold">Branch Code</th>
                <th className="px-6 py-4 font-semibold">Status</th>
                <th className="px-6 py-4 font-semibold">Created</th>
                <th className="px-6 py-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr><td colSpan={6} className="px-6 py-8 text-center text-muted-foreground">Loading tenants...</td></tr>
              ) : data?.data?.length === 0 ? (
                <tr><td colSpan={6} className="px-6 py-12 text-center">
                  <Building2 className="mx-auto h-12 w-12 text-muted-foreground/50 mb-3" />
                  <p className="text-lg font-medium text-foreground">No tenants found</p>
                  <p className="text-muted-foreground">Get started by creating a new tenant.</p>
                </td></tr>
              ) : (
                data?.data?.map((tenant) => (
                  <tr key={tenant.id} className="hover:bg-secondary/20 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-semibold text-foreground">{tenant.name}</div>
                      <div className="text-xs text-muted-foreground font-mono mt-0.5">{tenant.code}</div>
                    </td>
                    <td className="px-6 py-4 text-muted-foreground">
                      <div>{tenant.email || '-'}</div>
                      <div className="text-xs mt-0.5">{tenant.phone || '-'}</div>
                    </td>
                    <td className="px-6 py-4 font-mono text-xs">{tenant.defaultBranchCode || '-'}</td>
                    <td className="px-6 py-4">
                      <Badge variant={tenant.isActive ? "success" : "destructive"}>
                        {tenant.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    <td className="px-6 py-4 text-muted-foreground text-xs">
                      {format(new Date(tenant.createdAt), 'MMM dd, yyyy')}
                    </td>
                    <td className="px-6 py-4 text-right space-x-2">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(tenant)} className="h-8 w-8 text-blue-600 hover:text-blue-700 hover:bg-blue-50">
                        <Edit2 className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => setDeletingTenant(tenant)} className="h-8 w-8 text-red-600 hover:text-red-700 hover:bg-red-50">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* CREATE MODAL */}
      <Modal isOpen={isCreateModalOpen} onClose={() => { setCreateModalOpen(false); setCreateError(null); }} title="Create New Tenant">
        <form onSubmit={createForm.handleSubmit(handleCreate)} className="space-y-4">
          {createError && <ErrorBanner message={createError} />}
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <Label>Tenant Name *</Label>
              <Input {...createForm.register("name")} placeholder="Acme Corp" error={!!createForm.formState.errors.name} />
              {createForm.formState.errors.name && <p className="text-xs text-destructive mt-1">{createForm.formState.errors.name.message}</p>}
            </div>
            <div>
              <Label>Tenant Code * <span className="text-xs font-normal text-muted-foreground">(auto-uppercased)</span></Label>
              <Input {...createForm.register("code")} placeholder="ACME" className="uppercase" error={!!createForm.formState.errors.code} />
              {createForm.formState.errors.code && <p className="text-xs text-destructive mt-1">{createForm.formState.errors.code.message}</p>}
            </div>
            <div>
              <Label>Default Branch Code</Label>
              <Input {...createForm.register("defaultBranchCode")} placeholder="HQ-01" />
            </div>
            <div>
              <Label>Email</Label>
              <Input {...createForm.register("email")} type="email" placeholder="contact@acme.com" error={!!createForm.formState.errors.email} />
              {createForm.formState.errors.email && <p className="text-xs text-destructive mt-1">{createForm.formState.errors.email.message}</p>}
            </div>
            <div>
              <Label>Phone</Label>
              <Input {...createForm.register("phone")} placeholder="+1 234 567 890" />
            </div>
            <div className="col-span-2">
              <Label>Address</Label>
              <Input {...createForm.register("address")} placeholder="123 Business Rd..." />
            </div>
            <div className="col-span-2 flex items-center gap-2 mt-2">
              <input type="checkbox" id="isActive" {...createForm.register("isActive")} defaultChecked className="w-4 h-4 rounded border-border text-accent focus:ring-accent" />
              <Label htmlFor="isActive" className="mb-0 cursor-pointer">Active Tenant</Label>
            </div>
          </div>
          <div className="pt-4 flex justify-end gap-3 border-t border-border mt-6">
            <Button type="button" variant="outline" onClick={() => { setCreateModalOpen(false); setCreateError(null); }}>Cancel</Button>
            <Button type="submit" isLoading={isCreating}>
              {isCreating ? "Creating..." : "Create Tenant"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* EDIT MODAL */}
      <Modal isOpen={!!editingTenant} onClose={() => { setEditingTenant(null); setEditError(null); }} title="Edit Tenant">
        <form onSubmit={editForm.handleSubmit(handleEdit)} className="space-y-4">
          {editError && <ErrorBanner message={editError} />}
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <Label>Tenant Name *</Label>
              <Input {...editForm.register("name")} error={!!editForm.formState.errors.name} />
              {editForm.formState.errors.name && <p className="text-xs text-destructive mt-1">{editForm.formState.errors.name.message}</p>}
            </div>
            <div>
              <Label>Tenant Code *</Label>
              <Input {...editForm.register("code")} className="uppercase" error={!!editForm.formState.errors.code} />
              {editForm.formState.errors.code && <p className="text-xs text-destructive mt-1">{editForm.formState.errors.code.message}</p>}
            </div>
            <div>
              <Label>Default Branch Code</Label>
              <Input {...editForm.register("defaultBranchCode")} />
            </div>
            <div>
              <Label>Email</Label>
              <Input {...editForm.register("email")} type="email" error={!!editForm.formState.errors.email} />
              {editForm.formState.errors.email && <p className="text-xs text-destructive mt-1">{editForm.formState.errors.email.message}</p>}
            </div>
            <div>
              <Label>Phone</Label>
              <Input {...editForm.register("phone")} />
            </div>
            <div className="col-span-2">
              <Label>Address</Label>
              <Input {...editForm.register("address")} />
            </div>
            <div className="col-span-2 flex items-center gap-2 mt-2">
              <input type="checkbox" id="edit-isActive" {...editForm.register("isActive")} className="w-4 h-4 rounded border-border text-accent focus:ring-accent" />
              <Label htmlFor="edit-isActive" className="mb-0 cursor-pointer">Active Tenant</Label>
            </div>
          </div>
          <div className="pt-4 flex justify-end gap-3 border-t border-border mt-6">
            <Button type="button" variant="outline" onClick={() => { setEditingTenant(null); setEditError(null); }}>Cancel</Button>
            <Button type="submit" isLoading={isUpdating}>
              {isUpdating ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* DELETE MODAL */}
      <Modal isOpen={!!deletingTenant} onClose={() => setDeletingTenant(null)} title="Delete Tenant">
        <p className="text-foreground">Are you sure you want to delete <strong>{deletingTenant?.name}</strong>?</p>
        <p className="text-muted-foreground text-sm mt-2">This action cannot be undone. All users and data associated with this tenant will be permanently removed.</p>
        <div className="pt-6 flex justify-end gap-3 mt-4">
          <Button type="button" variant="outline" onClick={() => setDeletingTenant(null)}>Cancel</Button>
          <Button variant="destructive" onClick={() => deleteTenant({ id: deletingTenant.id })} isLoading={isDeleting}>
            {isDeleting ? "Deleting..." : "Yes, Delete Tenant"}
          </Button>
        </div>
      </Modal>
    </SidebarLayout>
  );
}
