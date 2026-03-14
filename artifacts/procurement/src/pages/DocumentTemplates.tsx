import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { SidebarLayout } from "@/components/layout/SidebarLayout";
import { Button, Textarea, Label } from "@/components/ui";
import { FileText, Save, RotateCcw } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const API = `${BASE}api`;

const DEFAULT_TERMS = `TERMS AND CONDITIONS

1. Acceptance of Purchase Order / Work Order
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

export default function DocumentTemplates() {
  const queryClient = useQueryClient();
  const [terms, setTerms] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);

  const { data: profile, isLoading } = useQuery<any>({
    queryKey: ["settings-profile"],
    queryFn: () => customFetch(`${API}/settings/profile`),
  });

  useEffect(() => {
    if (profile) {
      setTerms(profile.defaultTermsConditions ?? "");
      setDirty(false);
    }
  }, [profile]);

  const mutation = useMutation({
    mutationFn: async (termsValue: string) => {
      return customFetch(`${API}/settings/profile`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...profile, defaultTermsConditions: termsValue }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings-profile"] });
      setSaved(true);
      setDirty(false);
      setTimeout(() => setSaved(false), 3000);
    },
  });

  const handleChange = (val: string) => {
    setTerms(val);
    setDirty(true);
    setSaved(false);
  };

  const handleResetToDefault = () => {
    setTerms(DEFAULT_TERMS);
    setDirty(true);
    setSaved(false);
  };

  const handleSave = () => {
    mutation.mutate(terms);
  };

  return (
    <SidebarLayout>
      <div className="max-w-3xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex items-start justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center">
              <FileText className="h-5 w-5 text-blue-700" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900">Document Templates</h1>
              <p className="text-sm text-muted-foreground">Configure default content for generated PDF documents</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleResetToDefault}
              className="gap-2"
            >
              <RotateCcw className="h-4 w-4" />
              Reset to Default
            </Button>
            <Button
              size="sm"
              onClick={handleSave}
              disabled={!dirty || mutation.isPending}
              className="gap-2"
            >
              <Save className="h-4 w-4" />
              {mutation.isPending ? "Saving…" : saved ? "Saved!" : "Save Changes"}
            </Button>
          </div>
        </div>

        {/* Card */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
          <div className="mb-4">
            <Label className="text-sm font-semibold text-gray-700">Default Terms & Conditions</Label>
            <p className="text-xs text-muted-foreground mt-1">
              This text will appear in all generated PDF documents. If left blank, a system default will be used. You can include numbered clauses and paragraphs.
            </p>
          </div>

          {isLoading ? (
            <div className="h-80 flex items-center justify-center text-muted-foreground text-sm">Loading…</div>
          ) : (
            <Textarea
              value={terms}
              onChange={e => handleChange(e.target.value)}
              rows={28}
              placeholder="Enter your custom terms and conditions here, or click 'Reset to Default' to load the standard template…"
              className="font-mono text-xs leading-relaxed resize-y"
            />
          )}

          {mutation.isError && (
            <p className="mt-2 text-sm text-red-600">Failed to save. Please try again.</p>
          )}

          <div className="mt-4 p-3 bg-blue-50 rounded-lg border border-blue-100">
            <p className="text-xs text-blue-700">
              <strong>How it works:</strong> When generating a PDF, the system will use your custom terms if configured.
              If this field is left blank, the built-in default terms will be printed automatically.
              Changes take effect on the next generated PDF.
            </p>
          </div>
        </div>
      </div>
    </SidebarLayout>
  );
}
