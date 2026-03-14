import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { SidebarLayout } from "@/components/layout/SidebarLayout";
import { Button, Input, Card } from "@/components/ui";
import { Plus, Search, FileText, Eye } from "lucide-react";
import { format } from "date-fns";
import { Link, useLocation } from "wouter";

const BASE = import.meta.env.BASE_URL;

async function apiFetch(path: string) {
  try {
    return await customFetch(`${BASE}api${path}`);
  } catch (err: any) {
    throw new Error(err.message || "Request failed");
  }
}

const STATUS_STYLE: Record<string, string> = {
  draft: "bg-gray-100 text-gray-600",
  submitted: "bg-blue-100 text-blue-700",
  revision_requested: "bg-amber-100 text-amber-700",
  revised: "bg-indigo-100 text-indigo-700",
  approved: "bg-green-100 text-green-700",
  rejected: "bg-red-100 text-red-700",
  in_progress: "bg-cyan-100 text-cyan-700",
  partially_realized: "bg-teal-100 text-teal-700",
  fully_realized: "bg-emerald-100 text-emerald-700",
  closed: "bg-slate-100 text-slate-600",
  cancelled: "bg-rose-100 text-rose-700",
};

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft", submitted: "Submitted", revision_requested: "Revision", revised: "Revised",
  approved: "Approved", rejected: "Rejected", in_progress: "In Progress",
  partially_realized: "Partial", fully_realized: "Realized", closed: "Closed", cancelled: "Cancelled",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold ${STATUS_STYLE[status] || "bg-gray-100 text-gray-600"}`}>
      {STATUS_LABELS[status] || status}
    </span>
  );
}

export default function Documents() {
  const [, navigate] = useLocation();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["documents", search, statusFilter, typeFilter],
    queryFn: () => apiFetch(`/documents?search=${encodeURIComponent(search)}&status=${statusFilter}&documentType=${typeFilter}&limit=50`),
  });

  const docs: any[] = data?.data ?? [];

  return (
    <SidebarLayout>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-display font-bold text-primary">Procurement Documents</h1>
          <p className="text-muted-foreground mt-1">Manage SPK and PO documents.</p>
        </div>
        <Link href="/documents/new">
          <Button className="w-full md:w-auto"><Plus className="mr-2 h-4 w-4" /> Create Document</Button>
        </Link>
      </div>

      <Card className="overflow-hidden bg-white/50 backdrop-blur-sm">
        <div className="p-4 border-b border-border bg-white flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by subject..." className="pl-9 bg-secondary/30" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)} className="h-11 rounded-xl border-2 border-border bg-white px-3 text-sm min-w-[100px]">
            <option value="">All Types</option>
            <option value="SPK">SPK</option>
            <option value="PO">PO</option>
          </select>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="h-11 rounded-xl border-2 border-border bg-white px-3 text-sm min-w-[160px]">
            <option value="">All Statuses</option>
            {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-muted-foreground uppercase bg-secondary/30 border-b border-border">
              <tr>
                <th className="px-6 py-4 font-semibold">Document No</th>
                <th className="px-6 py-4 font-semibold">Subject</th>
                <th className="px-6 py-4 font-semibold">Vendor</th>
                <th className="px-6 py-4 font-semibold">Type</th>
                <th className="px-6 py-4 font-semibold">Status</th>
                <th className="px-6 py-4 font-semibold">Date</th>
                <th className="px-6 py-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr><td colSpan={7} className="px-6 py-8 text-center text-muted-foreground">Loading documents...</td></tr>
              ) : docs.length === 0 ? (
                <tr><td colSpan={7} className="px-6 py-12 text-center">
                  <FileText className="mx-auto h-12 w-12 text-muted-foreground/50 mb-3" />
                  <p className="text-lg font-medium">No documents found</p>
                  <p className="text-muted-foreground text-sm mt-1">Create your first SPK or PO document.</p>
                </td></tr>
              ) : docs.map((d: any) => (
                <tr key={d.id} className="hover:bg-secondary/20 transition-colors cursor-pointer" onClick={() => navigate(`/documents/${d.id}`)}>
                  <td className="px-6 py-4 font-mono text-xs font-medium text-primary">{d.documentNo}</td>
                  <td className="px-6 py-4 max-w-xs truncate font-medium">{d.subject}</td>
                  <td className="px-6 py-4 text-muted-foreground">{d.vendor?.vendorName || "—"}</td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold ${d.documentType === "SPK" ? "bg-blue-100 text-blue-700" : "bg-purple-100 text-purple-700"}`}>
                      {d.documentType}
                    </span>
                  </td>
                  <td className="px-6 py-4"><StatusBadge status={d.status} /></td>
                  <td className="px-6 py-4 text-muted-foreground text-xs">
                    {d.issueDate ? format(new Date(d.issueDate), "MMM dd, yyyy") : "—"}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-primary" onClick={e => { e.stopPropagation(); navigate(`/documents/${d.id}`); }}>
                      <Eye className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {(data?.total ?? 0) > 0 && (
          <div className="px-6 py-3 border-t border-border bg-secondary/10 text-xs text-muted-foreground">
            Showing {docs.length} of {data?.total} documents
          </div>
        )}
      </Card>
    </SidebarLayout>
  );
}
