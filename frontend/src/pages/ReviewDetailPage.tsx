import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ShieldAlert, Star } from "lucide-react";
import { apiFetch, getAuthToken } from "../api/client";
import { RiskScoreBadge, RiskStatusDot } from "../components/RiskBadge";

export function ReviewDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isManager = Boolean(getAuthToken());

  const { data, isLoading, error } = useQuery({
    queryKey: ["review-detail", id],
    queryFn: () => apiFetch<any>(`/reviews/${id}`),
  });

  const handleCreateInvestigation = async () => {
    if (!data) return;
    const inv = await apiFetch<{ id: number }>("/investigations", {
      method: "POST",
      body: JSON.stringify({
        title: `Investigation: Review #${data.id} (${data.product.canonical_name})`,
        description: `Risk score ${data.prediction?.risk_score ?? 0}/100 on ${data.marketplace.name}.`,
        evidence_type: "review",
        reference_id: data.id,
        notes: data.review_text.slice(0, 180),
      }),
    });
    navigate(`/investigations/${inv.id}`);
  };

  if (isLoading) return <div className="surface-panel p-6 text-xs text-[#697586]">Loading review details...</div>;
  if (error || !data) return <div className="surface-panel p-6 text-xs text-[#D94343]">Review not found.</div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs">
        <Link to="/reviews" className="inline-flex items-center gap-1.5 text-[#2457D6] hover:underline font-medium">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Reviews
        </Link>
        {isManager && (
          <button
            type="button"
            onClick={handleCreateInvestigation}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#D94343] hover:bg-[#b93434] text-white font-semibold rounded"
          >
            <ShieldAlert className="w-3.5 h-3.5" /> Open Investigation
          </button>
        )}
      </div>

      <div className="surface-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] pb-3">
          <div>
            <div className="flex items-center gap-2">
              {data.rating != null && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#198754] text-white text-xs font-bold">
                  {data.rating} <Star className="w-3 h-3 fill-white" />
                </span>
              )}
              <h1 className="text-lg font-bold text-[#20252D]">Review #{data.id}</h1>
            </div>
            <p className="text-xs text-[#697586] mt-0.5">
              Source: {data.marketplace.name} · Provenance: {data.source_reference}
            </p>
          </div>
          {data.prediction && (
            <div className="flex items-center gap-2">
              <RiskScoreBadge score={data.prediction.risk_score} />
              <RiskStatusDot score={data.prediction.risk_score} category={data.prediction.risk_category} />
            </div>
          )}
        </div>

        <p className="text-sm text-[#20252D] bg-[#F5F6F8] p-4 rounded border border-[#E4E7EC] leading-relaxed">
          {data.review_text}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-3.5 border border-[#E4E7EC] rounded space-y-1.5">
            <div className="font-bold text-[#20252D]">Review Context</div>
            <div>
              Product:{" "}
              <Link to={`/products/${data.product.id}`} className="text-[#2457D6] hover:underline font-medium">
                {data.product.canonical_name}
              </Link>
            </div>
            <div>Verified Purchase: {data.verified_purchase === null ? "Unavailable" : data.verified_purchase ? "Yes" : "No"}</div>
            <div>Sentiment: {data.sentiment} ({data.sentiment_score})</div>
            <div>Language: {data.language}</div>
            {isManager && data.reviewer && (
              <div>
                Reviewer:{" "}
                <Link to={`/reviewers/${data.reviewer.id}`} className="text-[#2457D6] hover:underline font-medium">
                  {data.reviewer.external_reviewer_id}
                </Link>
              </div>
            )}
          </div>

          <div className="p-3.5 border border-[#E4E7EC] rounded space-y-1.5">
            <div className="font-bold text-[#20252D]">Evidence & Pattern Findings</div>
            {(data.prediction?.evidence?.main_risk_indicators || []).length === 0 ? (
              <div className="text-[#198754]">No elevated risk indicators triggered.</div>
            ) : (
              data.prediction.evidence.main_risk_indicators.map((ind: any, idx: number) => (
                <div key={idx}>• <strong>{ind.factor}</strong>: {ind.detail}</div>
              ))
            )}
          </div>

          <div className="p-3.5 border border-[#E4E7EC] rounded space-y-1.5">
            <div className="font-bold text-[#20252D]">Similar Reviews Detected</div>
            {data.similar_reviews.length === 0 ? (
              <div className="text-[#697586]">No similar reviews detected in stored corpus.</div>
            ) : (
              data.similar_reviews.map((s: any) => (
                <div key={s.review_id} className="border-b border-[#E4E7EC] pb-1">
                  <Link to={`/reviews/${s.review_id}`} className="text-[#2457D6] hover:underline font-medium">
                    Review #{s.review_id} ({Math.round(s.similarity * 100)}% match)
                  </Link>
                  <div className="text-[#697586] truncate">{s.snippet}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
