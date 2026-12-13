import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { apiFetch } from "../api/client";
import { RiskScoreBadge } from "../components/RiskBadge";

export function ReviewerDetailPage() {
  const { id } = useParams();
  const { data, isLoading, error } = useQuery({
    queryKey: ["reviewer-detail", id],
    queryFn: () => apiFetch<any>(`/reviewers/${id}`),
  });

  if (isLoading) return <div className="card-surface p-6 text-xs text-slate-500">Loading reviewer profile...</div>;
  if (error || !data) return <div className="card-surface p-6 text-xs text-red-600">Reviewer not found.</div>;

  return (
    <div className="space-y-4">
      <Link to="/reviewer-intelligence" className="inline-flex items-center gap-1.5 text-xs text-[#2563EB] hover:underline">
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Reviewer Intelligence
      </Link>

      <div className="card-surface p-5 space-y-4">
        <div className="border-b border-slate-100 pb-3">
          <h1 className="text-lg font-bold text-slate-900">Reviewer {data.external_reviewer_id}</h1>
          <p className="text-xs text-slate-500">
            Marketplace: {data.marketplace} | First observed: {new Date(data.first_seen_at).toLocaleDateString()}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 bg-slate-50 rounded border border-slate-200">
            <div className="text-slate-500">Observed Reviews</div>
            <div className="text-base font-bold text-slate-900 mt-0.5">{data.total_observed_reviews}</div>
          </div>
          <div className="p-3 bg-slate-50 rounded border border-slate-200">
            <div className="text-slate-500">Average Rating</div>
            <div className="text-base font-bold text-slate-900 mt-0.5">{data.average_rating ?? "N/A"}</div>
          </div>
          <div className="p-3 bg-slate-50 rounded border border-slate-200">
            <div className="text-slate-500">Reviews / Day</div>
            <div className="text-base font-bold text-slate-900 mt-0.5">{data.reviews_per_day ?? "Insufficient span"}</div>
          </div>
          <div className="p-3 bg-slate-50 rounded border border-slate-200">
            <div className="text-slate-500">Categories</div>
            <div className="text-sm font-semibold text-slate-900 mt-0.5">{data.categories_reviewed.join(", ")}</div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3">Product</th>
                <th className="py-2 px-2">Review</th>
                <th className="py-2 px-2">Rating</th>
                <th className="py-2 px-2">Risk Score</th>
                <th className="py-2 pl-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.reviews.map((r: any) => (
                <tr key={r.id}>
                  <td className="py-2 pr-3 font-medium text-slate-800">{r.product_name}</td>
                  <td className="py-2 px-2 max-w-[300px] truncate">{r.review_text}</td>
                  <td className="py-2 px-2">{r.rating ?? "N/A"}</td>
                  <td className="py-2 px-2">
                    <RiskScoreBadge score={r.risk_score} />
                  </td>
                  <td className="py-2 pl-2 text-right">
                    <Link to={`/reviews/${r.id}`} className="text-[#2563EB] hover:underline">
                      Inspect Review
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
