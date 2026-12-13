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
          <h1 className="text-xl font-bold text-[#20252D]">Review & Product Investigations</h1>
          <p className="text-xs text-[#697586] mt-0.5">
            Track suspicious review evidence, timelines, and case resolutions with an audit trail
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-[#E4E7EC] rounded bg-white"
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
            className="btn-primary px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> New Investigation
          </button>
        </div>
      </div>

      {showCreate && (
        <form onSubmit={handleCreate} className="surface-panel p-4 space-y-3 text-xs">
          <input
            required
            placeholder="Investigation Title *"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-1.5 border border-[#E4E7EC] rounded"
          />
          <textarea
            rows={2}
            placeholder="Initial observations and scope..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-1.5 border border-[#E4E7EC] rounded"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="btn-outline px-3 py-1.5">
              Cancel
            </button>
            <button type="submit" className="btn-primary px-4 py-1.5">
              Create Case
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="surface-panel p-6 text-xs text-[#697586]">Loading investigations...</div>
      ) : !data?.items?.length ? (
        <EmptyState
          icon={ShieldAlert}
          title="No Active Investigations"
          description="Open an investigation from any flagged customer review or create one above."
        />
      ) : (
        <div className="surface-panel p-4 overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E4E7EC] text-[#697586]">
                <th className="py-2 pr-3">Case</th>
                <th className="py-2 px-2">Status</th>
                <th className="py-2 px-2">Evidence Items</th>
                <th className="py-2 px-2">Updated</th>
                <th className="py-2 pl-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {data.items.map((inv: any) => (
                <tr key={inv.id} className="hover:bg-[#F5F6F8]">
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-[#20252D]">#{inv.id} · {inv.title}</div>
                    {inv.description && <div className="text-[#697586] truncate max-w-md">{inv.description}</div>}
                  </td>
                  <td className="py-2.5 px-2">
                    <span className="px-2 py-0.5 rounded bg-[#F5F6F8] border border-[#E4E7EC] text-[#20252D] font-medium">
                      {inv.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-2">{inv.evidence_count}</td>
                  <td className="py-2.5 px-2 text-[#697586]">{new Date(inv.updated_at).toLocaleString()}</td>
                  <td className="py-2.5 pl-2 text-right">
                    <Link to={`/investigations/${inv.id}`} className="btn-outline px-2.5 py-1 text-[#2457D6]">
                      Open Case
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
