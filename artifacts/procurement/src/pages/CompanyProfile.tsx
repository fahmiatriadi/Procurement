import { useState, useRef, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetTenantProfile,
  useUpsertTenantProfile,
  getGetTenantProfileQueryKey,
} from "@workspace/api-client-react";
import { SidebarLayout } from "@/components/layout/SidebarLayout";
import { Button, Input, Label, Card } from "@/components/ui";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Building2, Upload, CheckCircle, AlertCircle, Loader2, X } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";

const BASE = import.meta.env.BASE_URL;

const profileSchema = z.object({
  companyName: z.string().min(1, "Company name is required"),
  legalCompanyName: z.string().optional().or(z.literal("")),
  address: z.string().optional().or(z.literal("")),
  city: z.string().optional().or(z.literal("")),
  province: z.string().optional().or(z.literal("")),
  country: z.string().optional().or(z.literal("")),
  postalCode: z.string().optional().or(z.literal("")),
  phone: z.string().optional().or(z.literal("")),
  email: z.string().email("Invalid email").optional().or(z.literal("")),
  website: z.string().optional().or(z.literal("")),
  npwp: z.string().optional().or(z.literal("")),
  npwpAddress: z.string().optional().or(z.literal("")),
});
type ProfileForm = z.infer<typeof profileSchema>;

const MAX_LOGO_SIZE = 5 * 1024 * 1024; // 5 MB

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

export default function CompanyProfile() {
  const { user, isSuperadmin } = useAuth();
  const hasTenant = !!user?.tenantId;
  const queryClient = useQueryClient();

  const { data: profile, isLoading, error: loadError } = useGetTenantProfile({
    query: { enabled: hasTenant, retry: false },
  });

  const [logoPath, setLogoPath] = useState<string | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { uploadLogo, isUploading, uploadError, setUploadError } = useLogoUpload();

  const form = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      companyName: "",
      legalCompanyName: "",
      address: "",
      city: "",
      province: "",
      country: "",
      postalCode: "",
      phone: "",
      email: "",
      website: "",
      npwp: "",
      npwpAddress: "",
    },
  });

  useEffect(() => {
    if (profile) {
      form.reset({
        companyName: profile.companyName ?? "",
        legalCompanyName: profile.legalCompanyName ?? "",
        address: profile.address ?? "",
        city: profile.city ?? "",
        province: profile.province ?? "",
        country: profile.country ?? "",
        postalCode: profile.postalCode ?? "",
        phone: profile.phone ?? "",
        email: profile.email ?? "",
        website: profile.website ?? "",
        npwp: profile.npwp ?? "",
        npwpAddress: profile.npwpAddress ?? "",
      });
      setLogoPath(profile.logoPath ?? null);
    }
  }, [profile]);

  const { mutate: upsertProfile, isPending: isSaving } = useUpsertTenantProfile({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetTenantProfileQueryKey() });
        setSuccessMsg("Company profile saved successfully.");
        setSaveError(null);
        setTimeout(() => setSuccessMsg(null), 4000);
      },
      onError: (err: any) => {
        setSaveError(err?.data?.message ?? "Failed to save profile.");
      },
    },
  });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLogoPreview(URL.createObjectURL(file));
    const path = await uploadLogo(file);
    if (path) {
      setLogoPath(path);
    } else {
      setLogoPreview(null);
    }
    e.target.value = "";
  };

  const removeLogo = () => {
    setLogoPath(null);
    setLogoPreview(null);
    setUploadError(null);
  };

  const onSubmit = (data: ProfileForm) => {
    setSaveError(null);
    upsertProfile({
      data: {
        companyName: data.companyName,
        legalCompanyName: data.legalCompanyName || null,
        logoPath: logoPath || null,
        address: data.address || null,
        city: data.city || null,
        province: data.province || null,
        country: data.country || null,
        postalCode: data.postalCode || null,
        phone: data.phone || null,
        email: data.email || null,
        website: data.website || null,
        npwp: data.npwp || null,
        npwpAddress: data.npwpAddress || null,
      },
    });
  };

  if (isSuperadmin && !hasTenant) {
    return (
      <SidebarLayout>
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Building2 className="h-16 w-16 text-muted-foreground/30 mb-4" />
          <h2 className="text-xl font-display font-bold text-primary mb-2">No Tenant Profile</h2>
          <p className="text-muted-foreground max-w-sm">
            As a Superadmin, you are not associated with a specific tenant. Tenant profiles are managed per tenant through the Tenants module.
          </p>
        </div>
      </SidebarLayout>
    );
  }

  const currentLogoUrl = logoPreview ?? (logoPath ? `${BASE}api/storage${logoPath}` : null);

  return (
    <SidebarLayout>
      <div className="flex items-center justify-between mb-8 flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-primary">Company Profile</h1>
          <p className="text-muted-foreground mt-1">Manage your organisation's identity and contact information.</p>
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center gap-2 text-muted-foreground py-8">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>Loading profile...</span>
        </div>
      )}

      {!isLoading && (
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          {successMsg && <SuccessBanner message={successMsg} />}
          {saveError && <ErrorBanner message={saveError} />}

          {/* Logo */}
          <Card className="p-6 bg-white/50 backdrop-blur-sm">
            <h2 className="text-base font-semibold text-foreground mb-4">Company Logo</h2>
            <div className="flex items-center gap-6">
              <div className="w-24 h-24 rounded-2xl border-2 border-dashed border-border flex items-center justify-center overflow-hidden bg-muted/30 shrink-0">
                {currentLogoUrl ? (
                  <img src={currentLogoUrl} alt="Company logo" className="w-full h-full object-contain p-1" />
                ) : (
                  <Building2 className="h-8 w-8 text-muted-foreground/40" />
                )}
              </div>
              <div className="space-y-2">
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    isLoading={isUploading}
                    disabled={isUploading}
                  >
                    <Upload className="h-4 w-4 mr-2" />
                    {isUploading ? "Uploading…" : "Upload Logo"}
                  </Button>
                  {currentLogoUrl && (
                    <Button type="button" variant="ghost" size="sm" onClick={removeLogo}>
                      <X className="h-4 w-4 mr-1" /> Remove
                    </Button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">PNG, JPG, or SVG. Max 5 MB.</p>
                {uploadError && <p className="text-xs text-destructive">{uploadError}</p>}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileChange}
              />
            </div>
          </Card>

          {/* Company Info */}
          <Card className="p-6 bg-white/50 backdrop-blur-sm">
            <h2 className="text-base font-semibold text-foreground mb-4">Company Information</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <Label>Company Name *</Label>
                <Input {...form.register("companyName")} error={!!form.formState.errors.companyName} />
                {form.formState.errors.companyName && (
                  <p className="text-xs text-destructive mt-1">{form.formState.errors.companyName.message}</p>
                )}
              </div>
              <div className="md:col-span-2">
                <Label>Legal Company Name</Label>
                <Input {...form.register("legalCompanyName")} placeholder="Full legal name as registered" />
              </div>
              <div>
                <Label>Phone</Label>
                <Input {...form.register("phone")} placeholder="+62-21-..." />
              </div>
              <div>
                <Label>Email</Label>
                <Input {...form.register("email")} type="email" placeholder="info@company.com" />
              </div>
              <div className="md:col-span-2">
                <Label>Website</Label>
                <Input {...form.register("website")} placeholder="https://www.company.com" />
              </div>
            </div>
          </Card>

          {/* Address */}
          <Card className="p-6 bg-white/50 backdrop-blur-sm">
            <h2 className="text-base font-semibold text-foreground mb-4">Address</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <Label>Street Address</Label>
                <Input {...form.register("address")} placeholder="Jl. Contoh No. 123" />
              </div>
              <div>
                <Label>City</Label>
                <Input {...form.register("city")} placeholder="Jakarta" />
              </div>
              <div>
                <Label>Province</Label>
                <Input {...form.register("province")} placeholder="DKI Jakarta" />
              </div>
              <div>
                <Label>Country</Label>
                <Input {...form.register("country")} placeholder="Indonesia" />
              </div>
              <div>
                <Label>Postal Code</Label>
                <Input {...form.register("postalCode")} placeholder="12345" />
              </div>
            </div>
          </Card>

          {/* Tax */}
          <Card className="p-6 bg-white/50 backdrop-blur-sm">
            <h2 className="text-base font-semibold text-foreground mb-4">Tax Information</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>NPWP</Label>
                <Input {...form.register("npwp")} placeholder="00.000.000.0-000.000" />
              </div>
              <div className="md:col-span-2">
                <Label>NPWP Address</Label>
                <Input {...form.register("npwpAddress")} placeholder="Address as registered with tax authority" />
              </div>
            </div>
          </Card>

          <div className="flex justify-end">
            <Button type="submit" isLoading={isSaving} disabled={isSaving || isUploading}>
              Save Profile
            </Button>
          </div>
        </form>
      )}
    </SidebarLayout>
  );
}
