import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { apiFetch } from "../api/client";
import { ReviewCard } from "../components/ReviewCard";

export function ReviewerDetailPage() {
  const { id } = useParams();
  const { data, isLoading, error } = useQuery({
    queryKey: ["reviewer-detail", id],
    queryFn: () => apiFetch<any>(`/reviewers/${id}`),
  });

  if (isLoading) return <div className="surface-panel p-6 text-xs text-[#697586]">Loading reviewer profile...</div>;
  if (error || !data) return <div className="surface-panel p-6 text-xs text-[#D94343]">Reviewer not found.</div>;

  return (
    <div className="space-y-4">
      <Link to="/reviewer-intelligence" className="inline-flex items-center gap-1.5 text-xs text-[#2457D6] hover:underline font-medium">
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Reviewer Intelligence
      </Link>

      <div className="surface-panel p-5 space-y-4">
        <div className="border-b border-[#E4E7EC] pb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-[#20252D]">Reviewer {data.external_reviewer_id}</h1>
            <p className="text-xs text-[#697586]">
              Marketplace: {data.marketplace} · First observed: {new Date(data.first_seen_at).toLocaleDateString()}
            </p>
          </div>
          <div className="flex flex-wrap gap-4 text-xs">
            <div>
              <span className="text-[#697586]">Observed Reviews:</span>{" "}
              <strong className="text-[#20252D]">{data.total_observed_reviews}</strong>
            </div>
            <div>
              <span className="text-[#697586]">Avg Rating:</span>{" "}
              <strong className="text-[#20252D]">{data.average_rating ?? "N/A"}</strong>
            </div>
            <div>
              <span className="text-[#697586]">Frequency:</span>{" "}
              <strong className="text-[#20252D]">
                {data.reviews_per_day != null ? `${data.reviews_per_day}/day` : "Insufficient span"}
              </strong>
            </div>
            <div>
              <span className="text-[#697586]">Categories:</span>{" "}
              <strong className="text-[#20252D]">{data.categories_reviewed.join(", ")}</strong>
            </div>
          </div>
        </div>

        <div className="divide-y divide-[#E4E7EC]">
          {data.reviews.map((r: any) => (
            <ReviewCard
              key={r.id}
              review={{
                id: r.id,
                product_id: r.product_id,
                product_name: r.product_name,
                review_text: r.review_text,
                rating: r.rating,
                risk_score: r.risk_score,
                risk_category: r.risk_category,
                review_date: r.review_date,
                marketplace_name: data.marketplace,
                reviewer_external_id: data.external_reviewer_id,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
