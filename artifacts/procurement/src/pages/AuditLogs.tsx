import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { SidebarLayout } from "@/components/layout/SidebarLayout";
import { Input, Card } from "@/components/ui";
import { Search, ClipboardList } from "lucide-react";
import { ExportToSheetsButton } from "@/components/ExportToSheetsButton";
import { format } from "date-fns";

const BASE = import.meta.env.BASE_URL;

async function apiFetch(path: string) {
  try {
    return await customFetch(`${BASE}api${path}`);
  } catch (err: any) {
    throw new Error(err.message || "Request failed");
  }
}

const ACTION_STYLE: Record<string, string> = {
  create: "bg-green-100 text-green-700",
  update: "bg-blue-100 text-blue-700",
  delete: "bg-red-100 text-red-700",
  approve: "bg-emerald-100 text-emerald-700",
  reject: "bg-rose-100 text-rose-700",
  submit: "bg-indigo-100 text-indigo-700",
  request_revision: "bg-amber-100 text-amber-700",
};

export default function AuditLogs() {
  const [search, setSearch] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["audit-logs", search],
    queryFn: () => apiFetch(`/audit-logs?search=${encodeURIComponent(search)}&limit=100`),
  });

  const logs: any[] = data?.data ?? [];

  return (
    <SidebarLayout>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-display font-bold text-primary">Audit Logs</h1>
          <p className="text-muted-foreground mt-1">System activity and change history.</p>
        </div>
        <ExportToSheetsButton module="audit_logs" filters={{ search }} label="Export to Sheets" />
      </div>

      <Card className="overflow-hidden bg-white/50 backdrop-blur-sm">
        <div className="p-4 border-b border-border bg-white">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search..." className="pl-9 bg-secondary/30" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-muted-foreground uppercase bg-secondary/30 border-b border-border">
              <tr>
                <th className="px-6 py-4 font-semibold">Time</th>
                <th className="px-6 py-4 font-semibold">User</th>
                <th className="px-6 py-4 font-semibold">Action</th>
                <th className="px-6 py-4 font-semibold">Entity</th>
                <th className="px-6 py-4 font-semibold">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr><td colSpan={5} className="px-6 py-8 text-center text-muted-foreground">Loading audit logs...</td></tr>
              ) : logs.length === 0 ? (
                <tr><td colSpan={5} className="px-6 py-12 text-center">
                  <ClipboardList className="mx-auto h-12 w-12 text-muted-foreground/50 mb-3" />
                  <p className="text-lg font-medium">No audit logs yet</p>
                </td></tr>
              ) : logs.map((log: any) => (
                <tr key={log.id} className="hover:bg-secondary/20 transition-colors">
                  <td className="px-6 py-4 text-xs text-muted-foreground whitespace-nowrap">
                    {log.createdAt ? format(new Date(log.createdAt), "MMM dd HH:mm:ss") : "—"}
                  </td>
                  <td className="px-6 py-4">
                    <p className="font-medium text-sm">{log.user?.name || "System"}</p>
                    <p className="text-xs text-muted-foreground">{log.user?.email || ""}</p>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold ${ACTION_STYLE[log.action] || "bg-gray-100 text-gray-600"}`}>
                      {(log.action || "").replace(/_/g, " ")}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm text-muted-foreground capitalize">{log.entityType?.replace(/_/g, " ")} #{log.entityId}</td>
                  <td className="px-6 py-4 text-xs text-muted-foreground max-w-xs truncate">{log.description || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </SidebarLayout>
  );
}
