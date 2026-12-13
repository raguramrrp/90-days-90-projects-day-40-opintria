import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Download } from "lucide-react";
import { apiFetch, downloadFile } from "../api/client";

const STATUSES = ["Open", "Under Review", "Escalated", "Resolved", "Closed"];

export function InvestigationDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();

  const [evType, setEvType] = useState("review");
  const [evRefId, setEvRefId] = useState("");
  const [evNotes, setEvNotes] = useState("");

  const { data, isLoading, error } = useQuery({
    queryKey: ["investigation-detail", id],
    queryFn: () => apiFetch<any>(`/investigations/${id}`),
  });

  const handleStatusChange = async (newStatus: string) => {
    await apiFetch(`/investigations/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: newStatus }),
    });
    queryClient.invalidateQueries({ queryKey: ["investigation-detail", id] });
    queryClient.invalidateQueries({ queryKey: ["investigations"] });
  };

  const handleAddEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evRefId) return;
    await apiFetch(`/investigations/${id}/evidence`, {
      method: "POST",
      body: JSON.stringify({
        evidence_type: evType,
        reference_id: Number(evRefId),
        notes: evNotes || null,
      }),
    });
    setEvRefId("");
    setEvNotes("");
    queryClient.invalidateQueries({ queryKey: ["investigation-detail", id] });
  };

  if (isLoading) return <div className="card-surface p-6 text-xs text-slate-500">Loading investigation...</div>;
  if (error || !data) return <div className="card-surface p-6 text-xs text-red-600">Investigation not found.</div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Link to="/investigations" className="inline-flex items-center gap-1.5 text-xs text-[#2563EB] hover:underline">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Investigations
        </Link>
        <button
          type="button"
          onClick={() => downloadFile(`/investigations/${id}/export`, `investigation_${id}.pdf`)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B1E3D] text-white text-xs font-semibold rounded-md"
        >
          <Download className="w-3.5 h-3.5" /> Export PDF Report
        </button>
      </div>

      <div className="card-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">Case #{data.id}: {data.title}</h1>
            <p className="text-xs text-slate-500 mt-0.5">{data.description || "No description recorded."}</p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500">Status:</span>
            <select
              value={data.status}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="px-3 py-1.5 border border-slate-200 rounded-md bg-white font-semibold"
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          {/* Evidence */}
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Attached Evidence ({data.evidence.length})</h2>
            <form onSubmit={handleAddEvidence} className="p-3 bg-slate-50 border border-slate-200 rounded grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={evType}
                onChange={(e) => setEvType(e.target.value)}
                className="px-2 py-1 border border-slate-200 rounded bg-white"
              >
                <option value="review">Review</option>
                <option value="product">Product</option>
                <option value="listing">Listing</option>
                <option value="reviewer">Reviewer</option>
              </select>
              <input
                required
                type="number"
                placeholder="Record ID *"
                value={evRefId}
                onChange={(e) => setEvRefId(e.target.value)}
                className="px-2 py-1 border border-slate-200 rounded"
              />
              <button type="submit" className="px-3 py-1 bg-[#2563EB] text-white font-semibold rounded">
                Attach
              </button>
              <input
                placeholder="Evidence notes (optional)"
                value={evNotes}
                onChange={(e) => setEvNotes(e.target.value)}
                className="sm:col-span-3 px-2 py-1 border border-slate-200 rounded"
              />
            </form>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded">
              {data.evidence.length === 0 ? (
                <div className="p-3 text-slate-500">No evidence attached yet.</div>
              ) : (
                data.evidence.map((ev: any) => (
                  <div key={ev.id} className="p-3">
                    <div className="font-semibold text-slate-800 capitalize">
                      {ev.evidence_type} #{ev.reference_id}
                    </div>
                    {ev.notes && <div className="text-slate-600 mt-0.5">{ev.notes}</div>}
                    <div className="text-[11px] text-slate-400 mt-1">
                      Ref: {ev.source_reference} · {new Date(ev.created_at).toLocaleString()}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Audit History */}
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Audit History</h2>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded">
              {data.audit_history.map((au: any) => (
                <div key={au.id} className="p-3 flex justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-800">{au.action}</span>
                    {au.previous_value && ` (${au.previous_value} -> ${au.new_value})`}
                    {!au.previous_value && au.new_value && `: ${au.new_value}`}
                  </div>
                  <div className="text-[11px] text-slate-400 shrink-0">
                    {new Date(au.created_at).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
