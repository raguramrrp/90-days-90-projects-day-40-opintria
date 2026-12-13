import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Plus, ShieldAlert } from "lucide-react";
import { apiFetch } from "../api/client";
import { EmptyState } from "../components/EmptyState";

const STATUSES = ["", "Open", "Under Review", "Escalated", "Resolved", "Closed"];

export function InvestigationsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["investigations", statusFilter],
    queryFn: () =>
      apiFetch<{ total: number; items: any[] }>(
        `/investigations${statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : ""}`
      ),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/investigations", {
      method: "POST",
      body: JSON.stringify({ title, description }),
    });
    setTitle("");
    setDescription("");
    setShowCreate(false);
    queryClient.invalidateQueries({ queryKey: ["investigations"] });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A]">Investigations</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track suspicious review clusters, attach evidence, and maintain an immutable audit trail
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s || "All Statuses"}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-md"
          >
            <Plus className="w-4 h-4" /> New Investigation
          </button>
        </div>
      </div>

      {showCreate && (
        <form onSubmit={handleCreate} className="card-surface p-4 space-y-3 text-xs">
          <input
            required
            placeholder="Investigation Title *"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-1.5 border border-slate-200 rounded-md"
          />
          <textarea
            rows={2}
            placeholder="Initial observations and scope..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-1.5 border border-slate-200 rounded-md"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-1.5 border border-slate-200 rounded">
              Cancel
            </button>
            <button type="submit" className="px-4 py-1.5 bg-[#0B1E3D] text-white font-semibold rounded">
              Create Case
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="card-surface p-6 text-xs text-slate-500">Loading investigations...</div>
      ) : !data?.items?.length ? (
        <EmptyState
          icon={ShieldAlert}
          title="No Active Investigations"
          description="Open a new investigation here or flag a suspicious review from Review Analyzer or Dashboard."
        />
      ) : (
        <div className="card-surface p-4 overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3">Case</th>
                <th className="py-2 px-2">Status</th>
                <th className="py-2 px-2">Evidence Items</th>
                <th className="py-2 px-2">Updated</th>
                <th className="py-2 pl-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((inv: any) => (
                <tr key={inv.id} className="hover:bg-slate-50">
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-slate-900">#{inv.id} · {inv.title}</div>
                    {inv.description && <div className="text-slate-500 truncate max-w-md">{inv.description}</div>}
                  </td>
                  <td className="py-2.5 px-2">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-medium">{inv.status}</span>
                  </td>
                  <td className="py-2.5 px-2">{inv.evidence_count}</td>
                  <td className="py-2.5 px-2 text-slate-500">{new Date(inv.updated_at).toLocaleString()}</td>
                  <td className="py-2.5 pl-2 text-right">
                    <Link
                      to={`/investigations/${inv.id}`}
                      className="px-2.5 py-1 bg-blue-50 text-[#2563EB] border border-blue-200 rounded font-medium hover:bg-blue-100"
                    >
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
