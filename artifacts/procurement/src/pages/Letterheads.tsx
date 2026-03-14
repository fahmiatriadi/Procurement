import { useState, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListLetterheads,
  useCreateLetterhead,
  useUpdateLetterhead,
  useDeleteLetterhead,
  useSetDefaultLetterhead,
  getListLetterheadsQueryKey,
} from "@workspace/api-client-react";
import { SidebarLayout } from "@/components/layout/SidebarLayout";
import { Button, Input, Label, Modal, Badge, Card } from "@/components/ui";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Plus,
  Edit2,
  Trash2,
  Star,
  Upload,
  FileText,
  CheckCircle,
  AlertCircle,
  Loader2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";

const BASE = import.meta.env.BASE_URL;
const MAX_LOGO_SIZE = 5 * 1024 * 1024;

const letterheadSchema = z.object({
  name: z.string().min(1, "Name is required"),
  headerText: z.string().optional().or(z.literal("")),
  address: z.string().optional().or(z.literal("")),
  phone: z.string().optional().or(z.literal("")),
  email: z.string().email("Invalid email").optional().or(z.literal("")),
  npwp: z.string().optional().or(z.literal("")),
  isDefault: z.boolean().default(false),
});
type LetterheadForm = z.infer<typeof letterheadSchema>;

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

function useLogoUpload() {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const uploadLogo = async (file: File): Promise<string | null> => {
    if (!file.type.startsWith("image/")) {
      setUploadError("Only image files are allowed.");
      return null;
    }
    if (file.size > MAX_LOGO_SIZE) {
      setUploadError("Image must be under 5 MB.");
      return null;
    }
    setUploadError(null);
    setIsUploading(true);
    try {
      const metaRes = await fetch(`${BASE}api/storage/uploads/request-url`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: file.name, size: file.size, contentType: file.type }),
      });
      if (!metaRes.ok) throw new Error("Failed to get upload URL.");
      const { uploadURL, objectPath } = await metaRes.json();
      const putRes = await fetch(uploadURL, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!putRes.ok) throw new Error("Failed to upload file.");
      return objectPath as string;
    } catch (err: any) {
      setUploadError(err.message ?? "Upload failed.");
      return null;
    } finally {
      setIsUploading(false);
    }
  };

  return { uploadLogo, isUploading, uploadError, setUploadError };
}

function LogoUploader({
  currentPath,
  onPathChange,
}: {
  currentPath: string | null;
  onPathChange: (path: string | null) => void;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { uploadLogo, isUploading, uploadError, setUploadError } = useLogoUpload();

  const handleChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPreview(URL.createObjectURL(file));
    const path = await uploadLogo(file);
    if (path) {
      onPathChange(path);
    } else {
      setPreview(null);
    }
    e.target.value = "";
  };

  const remove = () => {
    setPreview(null);
    onPathChange(null);
    setUploadError(null);
  };

  const displaySrc = preview ?? (currentPath ? `${BASE}api/storage${currentPath}` : null);

  return (
    <div>
      <Label>Logo</Label>
      <div className="flex items-center gap-4 mt-1">
        <div className="w-16 h-16 rounded-xl border-2 border-dashed border-border flex items-center justify-center overflow-hidden bg-muted/30 shrink-0">
          {displaySrc ? (
            <img src={displaySrc} alt="logo" className="w-full h-full object-contain p-1" />
          ) : (
            <FileText className="h-5 w-5 text-muted-foreground/40" />
          )}
        </div>
        <div className="space-y-1">
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} disabled={isUploading}>
              {isUploading ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <Upload className="h-3 w-3 mr-1" />}
              {isUploading ? "Uploading…" : "Upload"}
            </Button>
            {displaySrc && (
              <Button type="button" variant="ghost" size="sm" onClick={remove}>
                <X className="h-3 w-3 mr-1" /> Remove
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">PNG, JPG, or SVG. Max 5 MB.</p>
          {uploadError && <p className="text-xs text-destructive">{uploadError}</p>}
        </div>
      </div>
      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleChange} />
    </div>
  );
}

function LetterheadFormFields({
  form,
  logoPath,
  onLogoPathChange,
}: {
  form: any;
  logoPath: string | null;
  onLogoPathChange: (p: string | null) => void;
}) {
  return (
    <div className="space-y-4">
      <div>
        <Label>Name *</Label>
        <Input {...form.register("name")} error={!!form.formState.errors.name} />
        {form.formState.errors.name && (
          <p className="text-xs text-destructive mt-1">{form.formState.errors.name.message}</p>
        )}
      </div>
      <LogoUploader currentPath={logoPath} onPathChange={onLogoPathChange} />
      <div>
        <Label>Header Text</Label>
        <Input {...form.register("headerText")} placeholder="e.g. PT Contoh Perusahaan — Wholesale Division" />
      </div>
      <div>
        <Label>Address</Label>
        <Input {...form.register("address")} placeholder="Jl. Contoh No. 1, Jakarta 12345" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Phone</Label>
          <Input {...form.register("phone")} placeholder="+62-21-..." />
        </div>
        <div>
          <Label>Email</Label>
          <Input {...form.register("email")} type="email" placeholder="info@company.com" />
        </div>
      </div>
      <div>
        <Label>NPWP</Label>
        <Input {...form.register("npwp")} placeholder="00.000.000.0-000.000" />
      </div>
      <div className="flex items-center gap-2 pt-1">
        <input
          id="lh-isDefault"
          type="checkbox"
          {...form.register("isDefault")}
          className="w-4 h-4 rounded border-border text-accent"
        />
        <Label htmlFor="lh-isDefault" className="mb-0 cursor-pointer">Set as default letterhead</Label>
      </div>
    </div>
  );
}

export default function Letterheads() {
  const { user, isSuperadmin } = useAuth();
  const hasTenant = !!user?.tenantId;
  const queryClient = useQueryClient();

  const [isCreateOpen, setCreateOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [deletingItem, setDeletingItem] = useState<any>(null);
  const [createLogoPath, setCreateLogoPath] = useState<string | null>(null);
  const [editLogoPath, setEditLogoPath] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const { data: letterheads, isLoading } = useListLetterheads({
    query: { enabled: hasTenant },
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: getListLetterheadsQueryKey() });
  const showSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const createForm = useForm<LetterheadForm>({
    resolver: zodResolver(letterheadSchema),
    defaultValues: { name: "", headerText: "", address: "", phone: "", email: "", npwp: "", isDefault: false },
  });

  const editForm = useForm<LetterheadForm>({
    resolver: zodResolver(letterheadSchema),
    defaultValues: { name: "", headerText: "", address: "", phone: "", email: "", npwp: "", isDefault: false },
  });

  const { mutate: createLetterhead, isPending: isCreating } = useCreateLetterhead({
    mutation: {
      onSuccess: () => {
        invalidate();
        setCreateOpen(false);
        setCreateLogoPath(null);
        createForm.reset();
        setCreateError(null);
        showSuccess("Letterhead created successfully.");
      },
      onError: (err: any) => setCreateError(err?.data?.message ?? "Failed to create letterhead."),
    },
  });

  const { mutate: updateLetterhead, isPending: isUpdating } = useUpdateLetterhead({
    mutation: {
      onSuccess: () => {
        invalidate();
        setEditingItem(null);
        setEditLogoPath(null);
        editForm.reset();
        setEditError(null);
        showSuccess("Letterhead updated successfully.");
      },
      onError: (err: any) => setEditError(err?.data?.message ?? "Failed to update letterhead."),
    },
  });

  const { mutate: deleteLetterhead, isPending: isDeleting } = useDeleteLetterhead({
    mutation: {
      onSuccess: () => {
        invalidate();
        setDeletingItem(null);
        showSuccess("Letterhead deleted.");
      },
      onError: () => setDeletingItem(null),
    },
  });

  const { mutate: setDefault } = useSetDefaultLetterhead({
    mutation: {
      onSuccess: () => {
        invalidate();
        showSuccess("Default letterhead updated.");
      },
    },
  });

  const openCreate = () => {
    createForm.reset();
    setCreateLogoPath(null);
    setCreateError(null);
    setCreateOpen(true);
  };

  const openEdit = (item: any) => {
    editForm.reset({
      name: item.name ?? "",
      headerText: item.headerText ?? "",
      address: item.address ?? "",
      phone: item.phone ?? "",
      email: item.email ?? "",
      npwp: item.npwp ?? "",
      isDefault: item.isDefault ?? false,
    });
    setEditLogoPath(item.logoPath ?? null);
    setEditError(null);
    setEditingItem(item);
  };

  const submitCreate = (data: LetterheadForm) => {
    createLetterhead({
      data: {
        ...data,
        logoPath: createLogoPath ?? null,
        headerText: data.headerText || null,
        address: data.address || null,
        phone: data.phone || null,
        email: data.email || null,
        npwp: data.npwp || null,
      },
    });
  };

  const submitEdit = (data: LetterheadForm) => {
    updateLetterhead({
      id: editingItem.id,
      data: {
        ...data,
        logoPath: editLogoPath ?? null,
        headerText: data.headerText || null,
        address: data.address || null,
        phone: data.phone || null,
        email: data.email || null,
        npwp: data.npwp || null,
      },
    });
  };

  if (isSuperadmin && !hasTenant) {
    return (
      <SidebarLayout>
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <FileText className="h-16 w-16 text-muted-foreground/30 mb-4" />
          <h2 className="text-xl font-display font-bold text-primary mb-2">No Tenant</h2>
          <p className="text-muted-foreground max-w-sm">
            Letterheads belong to specific tenants. As a Superadmin without a tenant, you can manage letterheads by accessing individual tenant accounts.
          </p>
        </div>
      </SidebarLayout>
    );
  }

  return (
    <SidebarLayout>
      <div className="flex items-center justify-between mb-8 flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-primary">Letterheads</h1>
          <p className="text-muted-foreground mt-1">Manage document letterheads for SPK, PO, and other print outputs.</p>
        </div>
        <Button onClick={openCreate} className="w-full md:w-auto">
          <Plus className="mr-2 h-4 w-4" /> Add Letterhead
        </Button>
      </div>

      {successMsg && (
        <div className="mb-4">
          <SuccessBanner message={successMsg} />
        </div>
      )}

      {isLoading && (
        <div className="flex items-center gap-2 text-muted-foreground py-8">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>Loading letterheads...</span>
        </div>
      )}

      {!isLoading && (!letterheads || letterheads.length === 0) && (
        <Card className="p-12 text-center bg-white/50 backdrop-blur-sm">
          <FileText className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
          <p className="text-muted-foreground font-medium">No letterheads yet.</p>
          <p className="text-sm text-muted-foreground/70 mt-1">Create your first letterhead to use in documents.</p>
          <Button onClick={openCreate} className="mt-4" variant="outline">
            <Plus className="mr-2 h-4 w-4" /> Create Letterhead
          </Button>
        </Card>
      )}

      {!isLoading && letterheads && letterheads.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {letterheads.map((lh: any) => (
            <Card
              key={lh.id}
              className={cn(
                "p-5 bg-white/50 backdrop-blur-sm border-2 transition-all",
                lh.isDefault ? "border-accent/40 bg-accent/5" : "border-border"
              )}
            >
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="flex items-center gap-2 min-w-0">
                  {lh.logoPath && (
                    <img
                      src={`${BASE}api/storage${lh.logoPath}`}
                      alt="logo"
                      className="h-8 w-8 rounded object-contain bg-white border"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground truncate">{lh.name}</p>
                    {lh.isDefault && (
                      <Badge className="bg-accent/10 text-accent border-accent/20 text-xs mt-0.5">
                        <Star className="h-3 w-3 mr-1 fill-current" /> Default
                      </Badge>
                    )}
                  </div>
                </div>
                <div className="flex gap-1 shrink-0">
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-blue-600 hover:bg-blue-50" onClick={() => openEdit(lh)}>
                    <Edit2 className="h-3.5 w-3.5" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-red-600 hover:bg-red-50" onClick={() => setDeletingItem(lh)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              {lh.headerText && <p className="text-xs text-muted-foreground mb-2 line-clamp-2">{lh.headerText}</p>}
              <div className="space-y-0.5 text-xs text-muted-foreground">
                {lh.address && <p className="truncate">{lh.address}</p>}
                {lh.phone && <p>{lh.phone}</p>}
                {lh.email && <p>{lh.email}</p>}
              </div>

              {!lh.isDefault && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3 w-full text-xs h-7"
                  onClick={() => setDefault({ id: lh.id })}
                >
                  <Star className="h-3 w-3 mr-1" /> Set as Default
                </Button>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* CREATE MODAL */}
      <Modal isOpen={isCreateOpen} onClose={() => { setCreateOpen(false); setCreateError(null); }} title="New Letterhead">
        <form onSubmit={createForm.handleSubmit(submitCreate)} className="space-y-4">
          {createError && <ErrorBanner message={createError} />}
          <LetterheadFormFields form={createForm} logoPath={createLogoPath} onLogoPathChange={setCreateLogoPath} />
          <div className="pt-4 flex justify-end gap-3 border-t border-border mt-6">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={isCreating}>Create</Button>
          </div>
        </form>
      </Modal>

      {/* EDIT MODAL */}
      <Modal isOpen={!!editingItem} onClose={() => { setEditingItem(null); setEditError(null); }} title="Edit Letterhead">
        <form onSubmit={editForm.handleSubmit(submitEdit)} className="space-y-4">
          {editError && <ErrorBanner message={editError} />}
          <LetterheadFormFields form={editForm} logoPath={editLogoPath} onLogoPathChange={setEditLogoPath} />
          <div className="pt-4 flex justify-end gap-3 border-t border-border mt-6">
            <Button type="button" variant="outline" onClick={() => setEditingItem(null)}>Cancel</Button>
            <Button type="submit" isLoading={isUpdating}>Save Changes</Button>
          </div>
        </form>
      </Modal>

      {/* DELETE MODAL */}
      <Modal isOpen={!!deletingItem} onClose={() => setDeletingItem(null)} title="Delete Letterhead">
        <p className="text-muted-foreground mb-6">
          Are you sure you want to delete <strong className="text-foreground">"{deletingItem?.name}"</strong>? This action cannot be undone.
        </p>
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={() => setDeletingItem(null)}>Cancel</Button>
          <Button
            variant="destructive"
            isLoading={isDeleting}
            onClick={() => deleteLetterhead({ id: deletingItem.id })}
          >
            Delete
          </Button>
        </div>
      </Modal>
    </SidebarLayout>
  );
}
