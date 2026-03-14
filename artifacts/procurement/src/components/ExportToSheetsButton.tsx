import { useState } from "react";
import { Button } from "@/components/ui";
import { customFetch } from "@workspace/api-client-react";
import { Sheet, ExternalLink, Loader2, AlertCircle, CheckCircle2 } from "lucide-react";

const BASE = import.meta.env.BASE_URL;

export type ExportModule = "documents" | "vendors" | "audit_logs" | "document_items";

interface ExportToSheetsButtonProps {
  module: ExportModule;
  filters?: Record<string, string | undefined>;
  label?: string;
  className?: string;
}

interface ExportResult {
  rowCount: number;
  spreadsheetUrl: string;
}

export function ExportToSheetsButton({ module, filters = {}, label = "Export to Sheets", className }: ExportToSheetsButtonProps) {
  const [state, setState] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [result, setResult] = useState<ExportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showToast, setShowToast] = useState(false);

  async function handleExport() {
    setState("loading");
    setResult(null);
    setError(null);

    try {
      const data = await customFetch(`${BASE}api/sheets/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ module, filters }),
      });
      setResult({ rowCount: data.rowCount, spreadsheetUrl: data.spreadsheetUrl });
      setState("success");
      setShowToast(true);
      setTimeout(() => setShowToast(false), 8000);
    } catch (err: any) {
      const msg = err?.message ?? "Export failed. Please try again.";
      setError(msg);
      setState("error");
      setShowToast(true);
      setTimeout(() => setShowToast(false), 6000);
    }
  }

  return (
    <div className="relative">
      <Button
        variant="outline"
        className={`gap-2 border-green-600 text-green-700 hover:bg-green-50 hover:text-green-800 ${className ?? ""}`}
        onClick={handleExport}
        disabled={state === "loading"}
        title="Export current view to Google Sheets"
      >
        {state === "loading" ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Sheet className="h-4 w-4" />
        )}
        {state === "loading" ? "Exporting..." : label}
      </Button>

      {showToast && state === "success" && result && (
        <div className="absolute right-0 top-full mt-2 z-50 w-72 rounded-xl bg-white border border-green-200 shadow-lg p-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-gray-900">Export complete</p>
              <p className="text-xs text-gray-500 mt-0.5">{result.rowCount} rows exported to Google Sheets</p>
              <a
                href={result.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-green-700 hover:text-green-800"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open Google Sheet
              </a>
            </div>
            <button className="text-gray-400 hover:text-gray-600 text-xs" onClick={() => setShowToast(false)}>✕</button>
          </div>
        </div>
      )}

      {showToast && state === "error" && error && (
        <div className="absolute right-0 top-full mt-2 z-50 w-72 rounded-xl bg-white border border-red-200 shadow-lg p-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-gray-900">Export failed</p>
              <p className="text-xs text-red-600 mt-0.5 break-words">{error}</p>
            </div>
            <button className="text-gray-400 hover:text-gray-600 text-xs" onClick={() => setShowToast(false)}>✕</button>
          </div>
        </div>
      )}
    </div>
  );
}
