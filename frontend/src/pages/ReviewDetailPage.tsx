import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { apiFetch } from "../api/client";
import { RiskScoreBadge, RiskStatusDot } from "../components/RiskBadge";

export function ReviewDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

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

  if (isLoading) return <div className="card-surface p-6 text-xs text-slate-500">Loading review details...</div>;
  if (error || !data) return <div className="card-surface p-6 text-xs text-red-600">Review not found.</div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Link to="/reviews" className="inline-flex items-center gap-1.5 text-xs text-[#2563EB] hover:underline">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Review Explorer
        </Link>
        <button
          type="button"
          onClick={handleCreateInvestigation}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold rounded-md"
        >
          <ShieldAlert className="w-3.5 h-3.5" /> Open Investigation
        </button>
      </div>

      <div className="card-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">Review #{data.id}</h1>
            <p className="text-xs text-slate-500">
              Source: {data.marketplace.name} | Provenance: {data.source_reference}
            </p>
          </div>
          {data.prediction && (
            <div className="flex items-center gap-2">
              <RiskScoreBadge score={data.prediction.risk_score} />
              <RiskStatusDot score={data.prediction.risk_score} category={data.prediction.risk_category} />
            </div>
          )}
        </div>

        <p className="text-sm text-slate-800 bg-slate-50 p-4 rounded border border-slate-200 leading-relaxed">
          {data.review_text}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-3 bg-white border border-slate-200 rounded space-y-1">
            <div className="font-semibold text-slate-900 mb-1">Metadata</div>
            <div>Product: <Link to={`/products/${data.product.id}`} className="text-[#2563EB] hover:underline">{data.product.canonical_name}</Link></div>
            <div>Rating: {data.rating ?? "Unavailable"}</div>
            <div>Verified Purchase: {data.verified_purchase === null ? "Unavailable" : data.verified_purchase ? "Yes" : "No"}</div>
            <div>Sentiment: {data.sentiment} ({data.sentiment_score})</div>
            <div>Language: {data.language}</div>
            {data.reviewer && (
              <div>
                Reviewer:{" "}
                <Link to={`/reviewers/${data.reviewer.id}`} className="text-[#2563EB] hover:underline">
                  {data.reviewer.external_reviewer_id}
                </Link>
              </div>
            )}
          </div>

          <div className="p-3 bg-white border border-slate-200 rounded space-y-1">
            <div className="font-semibold text-slate-900 mb-1">Evidence & Risk Explanation</div>
            {(data.prediction?.evidence?.main_risk_indicators || []).length === 0 ? (
              <div className="text-emerald-700">No elevated risk indicators triggered.</div>
            ) : (
              data.prediction.evidence.main_risk_indicators.map((ind: any, idx: number) => (
                <div key={idx}>• <strong>{ind.factor}</strong>: {ind.detail}</div>
              ))
            )}
          </div>

          <div className="p-3 bg-white border border-slate-200 rounded space-y-1">
            <div className="font-semibold text-slate-900 mb-1">Similar Reviews Detected</div>
            {data.similar_reviews.length === 0 ? (
              <div className="text-slate-500">No similar reviews detected in stored corpus.</div>
            ) : (
              data.similar_reviews.map((s: any) => (
                <div key={s.review_id} className="border-b border-slate-100 pb-1">
                  <Link to={`/reviews/${s.review_id}`} className="text-[#2563EB] hover:underline font-medium">
                    Review #{s.review_id} ({Math.round(s.similarity * 100)}% match)
                  </Link>
                  <div className="text-slate-500 truncate">{s.snippet}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
