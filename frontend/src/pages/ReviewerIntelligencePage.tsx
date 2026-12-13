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
        <h1 className="text-xl font-bold text-[#20252D]">Reviewer Activity & Evidence</h1>
        <p className="text-xs text-[#697586] mt-0.5">
          Observable reviewer histories, rating concentrations, and category patterns from available source records
        </p>
      </div>

      {isLoading ? (
        <div className="surface-panel p-6 text-xs text-[#697586]">Loading reviewer profiles...</div>
      ) : !data?.items?.length ? (
        <EmptyState
          icon={UserCheck}
          title="No Reviewer Profiles Recorded"
          description="Analyze or import reviews with reviewer identifiers to inspect observable reviewer activity."
          actionLabel="Open Review Analyzer"
          actionTo="/review-analyzer"
        />
      ) : (
        <div className="surface-panel p-4 overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E4E7EC] text-[#697586]">
                <th className="py-2 pr-3">Reviewer ID</th>
                <th className="py-2 px-2">Marketplace</th>
                <th className="py-2 px-2">Observed Reviews</th>
                <th className="py-2 px-2">Categories</th>
                <th className="py-2 px-2">Avg Rating</th>
                <th className="py-2 px-2">Avg Risk</th>
                <th className="py-2 px-2">Activity Signals</th>
                <th className="py-2 pl-2 text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {data.items.map((rv: any) => (
                <tr key={rv.id} className="hover:bg-[#F5F6F8]">
                  <td className="py-2.5 pr-3 font-semibold text-[#20252D]">{rv.external_reviewer_id}</td>
                  <td className="py-2.5 px-2 text-[#697586]">{rv.marketplace}</td>
                  <td className="py-2.5 px-2">{rv.total_observed_reviews}</td>
                  <td className="py-2.5 px-2 text-[#697586]">{(rv.categories_reviewed || []).join(", ")}</td>
                  <td className="py-2.5 px-2">{rv.average_rating ?? "N/A"}</td>
                  <td className="py-2.5 px-2">
                    <RiskScoreBadge score={rv.average_risk_score} />
                  </td>
                  <td className="py-2.5 px-2 text-[#697586]">
                    {rv.indicators.length ? rv.indicators.join(", ") : "Standard activity"}
                  </td>
                  <td className="py-2.5 pl-2 text-right">
                    <Link to={`/reviewers/${rv.id}`} className="btn-outline px-2.5 py-1 text-[#2457D6]">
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
