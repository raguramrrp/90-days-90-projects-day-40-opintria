import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { UserCheck } from "lucide-react";
import { apiFetch } from "../api/client";
import { EmptyState } from "../components/EmptyState";
import { RiskScoreBadge } from "../components/RiskBadge";

export function ReviewerIntelligencePage() {
  const { data, isLoading } = useQuery({
    queryKey: ["reviewers"],
    queryFn: () => apiFetch<{ total: number; items: any[] }>("/reviewers"),
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-[#0F172A]">Reviewer Intelligence</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Observable reviewer activity patterns, category coverage, and rating distributions
        </p>
      </div>

      {isLoading ? (
        <div className="card-surface p-6 text-xs text-slate-500">Loading reviewer profiles...</div>
      ) : !data?.items?.length ? (
        <EmptyState
          icon={UserCheck}
          title="No Reviewer Profiles Recorded"
          description="Analyze or import reviews with reviewer identifiers to evaluate activity patterns."
          actionLabel="Open Review Analyzer"
          actionTo="/review-analyzer"
        />
      ) : (
        <div className="card-surface p-4 overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3">Reviewer ID</th>
                <th className="py-2 px-2">Marketplace</th>
                <th className="py-2 px-2">Observed Reviews</th>
                <th className="py-2 px-2">Avg Rating</th>
                <th className="py-2 px-2">Avg Risk Score</th>
                <th className="py-2 px-2">Indicators</th>
                <th className="py-2 pl-2 text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((rv: any) => (
                <tr key={rv.id} className="hover:bg-slate-50">
                  <td className="py-2.5 pr-3 font-semibold text-slate-900">{rv.external_reviewer_id}</td>
                  <td className="py-2.5 px-2 text-slate-600">{rv.marketplace}</td>
                  <td className="py-2.5 px-2">{rv.total_observed_reviews}</td>
                  <td className="py-2.5 px-2">{rv.average_rating ?? "N/A"}</td>
                  <td className="py-2.5 px-2">
                    <RiskScoreBadge score={rv.average_risk_score} />
                  </td>
                  <td className="py-2.5 px-2 text-slate-600">
                    {rv.indicators.length ? rv.indicators.join(", ") : "Standard activity"}
                  </td>
                  <td className="py-2.5 pl-2 text-right">
                    <Link
                      to={`/reviewers/${rv.id}`}
                      className="px-2.5 py-1 bg-blue-50 text-[#2563EB] border border-blue-200 rounded font-medium hover:bg-blue-100"
                    >
                      Inspect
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
