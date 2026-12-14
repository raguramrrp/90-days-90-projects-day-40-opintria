import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CheckCircle2, ChevronDown, ChevronUp, ShieldAlert, Star, ThumbsUp } from "lucide-react";
import { apiFetch, getAuthToken } from "../api/client";

export interface ReviewCardItem {
  id: number;
  review_text: string;
  product_id?: number;
  product_name?: string;
  marketplace_name?: string;
  marketplace_code?: string;
  reviewer_id?: number | null;
  reviewer_external_id?: string;
  rating?: number | null;
  verified_purchase?: boolean | null;
  helpful_votes?: number | null;
  sentiment?: string;
  language?: string;
  risk_score: number;
  risk_category: string;
  confidence?: number | null;
  model_version?: string | null;
  evidence?: any;
  review_date?: string;
  variant_name?: string;
}

export function ReviewCard({ review, showProduct = true }: { review: ReviewCardItem; showProduct?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const navigate = useNavigate();
  const isManager = Boolean(getAuthToken());

  const score = review.risk_score ?? 0;
  const ratingColor =
    (review.rating ?? 0) >= 4
      ? "bg-[#198754]"
      : (review.rating ?? 0) >= 3
        ? "bg-[#E99A20]"
        : "bg-[#D94343]";

  const badgeStyle =
    score >= 60
      ? "text-[#D94343] bg-[#D94343]/10 border-[#D94343]/25"
      : score >= 30
        ? "text-[#B8740B] bg-[#E99A20]/10 border-[#E99A20]/25"
        : "text-[#198754] bg-[#198754]/10 border-[#198754]/25";

  const indicatorLabel =
    score >= 60
      ? "Check review"
      : score >= 30
        ? "Needs review"
        : "Trusted";

  const handleOpenInvestigation = async () => {
    const inv = await apiFetch<{ id: number }>("/investigations", {
      method: "POST",
      body: JSON.stringify({
        title: `Review Investigation #${review.id}${review.product_name ? ` — ${review.product_name}` : ""}`,
        description: `Risk score ${score}/100 (${review.risk_category}).`,
        evidence_type: "review",
        reference_id: review.id,
        notes: review.review_text.slice(0, 200),
      }),
    });
    navigate(`/investigations/${inv.id}`);
  };

  return (
    <article className="bg-white border-b border-[#E4E7EC] py-4 px-4 sm:px-5">
      {/* Top Row: Star Rating + Product/Title + OPINTRIA Indicator */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 flex-wrap">
          {review.rating != null && (
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold text-white ${ratingColor}`}>
              {review.rating.toFixed(1).replace(".0", "")}
              <Star className="w-3 h-3 fill-white" />
            </span>
          )}
          {showProduct && review.product_name && (
            <Link
              to={review.product_id ? `/products/${review.product_id}` : "#"}
              className="text-sm font-semibold text-[#20252D] hover:text-[#2457D6]"
            >
              {review.product_name}
            </Link>
          )}
          {review.variant_name && (
            <span className="text-xs text-[#697586]">Variant: {review.variant_name}</span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium border rounded transition-colors ${badgeStyle}`}
        >
          <span>{indicatorLabel}</span>
          {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
      </div>

      {/* Review Body */}
      <p className="mt-2.5 text-sm text-[#20252D] leading-relaxed">{review.review_text}</p>

      {/* Customer Meta Row */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#697586]">
        <div className="flex flex-wrap items-center gap-3">
          {isManager && review.reviewer_id ? (
            <Link to={`/reviewers/${review.reviewer_id}`} className="font-medium text-[#20252D] hover:text-[#2457D6]">
              {review.reviewer_external_id}
            </Link>
          ) : (
            <span>{review.reviewer_external_id || "Verified Buyer"}</span>
          )}

          {review.verified_purchase === true && (
            <span className="inline-flex items-center gap-1 text-[#198754] font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" /> Verified Purchase
            </span>
          )}
          {review.verified_purchase === false && <span>Unverified Purchase</span>}

          {review.marketplace_name && (
            <span className="px-2 py-0.5 bg-[#F5F6F8] border border-[#E4E7EC] rounded text-[#20252D]">
              {review.marketplace_name}
            </span>
          )}

          {review.review_date && <span>{new Date(review.review_date).toLocaleDateString()}</span>}
          {isManager && review.language && <span className="uppercase">{review.language}</span>}
        </div>

        <div className="flex items-center gap-3">
          {typeof review.helpful_votes === "number" && (
            <span className="inline-flex items-center gap-1">
              <ThumbsUp className="w-3.5 h-3.5" /> {review.helpful_votes} helpful
            </span>
          )}
          {isManager && (
            <Link to={`/reviews/${review.id}`} className="text-[#2457D6] font-medium hover:underline">
              Full Analysis
            </Link>
          )}
        </div>
      </div>

      {/* Expandable Drawer: Plain-English for Shoppers, Full Forensics for Managers */}
      {expanded && (
        <div className="mt-3 pt-3 border-t border-[#E4E7EC] bg-[#F5F6F8] p-3.5 rounded text-xs space-y-2.5">
          {isManager ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-[#20252D]">
                  OPINTRIA Evidence Breakdown · {review.risk_category} · Authenticity Trust:{" "}
                  {Math.max(0, 100 - Math.round(score))}/100
                  {review.confidence != null && ` · Model Confidence: ${Math.round(review.confidence * 100)}%`}
                </div>
                <button
                  type="button"
                  onClick={handleOpenInvestigation}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-[#E4E7EC] text-[#D94343] hover:bg-red-50 rounded font-medium"
                >
                  <ShieldAlert className="w-3.5 h-3.5" /> Open Investigation
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <div className="font-semibold text-[#20252D] mb-1">Detected Indicators & Text Findings</div>
                  {(review.evidence?.main_risk_indicators || []).length === 0 ? (
                    <p className="text-[#198754]">No duplicate, promotional template, or rating-text contradiction patterns detected.</p>
                  ) : (
                    <ul className="space-y-1 text-[#20252D]">
                      {review.evidence.main_risk_indicators.map((ind: any, idx: number) => (
                        <li key={idx}>
                          • <strong>{ind.factor}</strong> (+{ind.weight}): {ind.detail}
                        </li>
                      ))}
                    </ul>
                  )}
                  {(review.evidence?.supporting_evidence || []).map((line: string, i: number) => (
                    <p key={i} className="text-[#697586] mt-1">
                      {line}
                    </p>
                  ))}
                </div>

                <div>
                  <div className="font-semibold text-[#20252D] mb-1">Provenance & Missing Metadata</div>
                  {(review.evidence?.missing_information || []).length > 0 ? (
                    <ul className="space-y-0.5 text-[#697586]">
                      {review.evidence.missing_information.map((m: string, idx: number) => (
                        <li key={idx}>• {m}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[#697586]">All review metadata fields supplied by source.</p>
                  )}
                  {review.evidence?.analysis_timestamp && (
                    <p className="text-[11px] text-[#697586] mt-1.5">
                      Analyzed: {new Date(review.evidence.analysis_timestamp).toLocaleString()}
                      {review.model_version ? ` · Engine: ${review.model_version}` : ""}
                    </p>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-1">
              <div className="font-semibold text-[#20252D]">Why OPINTRIA marked this: {indicatorLabel}</div>
              {(review.evidence?.main_risk_indicators || []).length === 0 ? (
                <p className="text-[#198754]">Reads naturally with no repetitive promotional wording detected.</p>
              ) : (
                <ul className="space-y-1 text-[#697586]">
                  {review.evidence.main_risk_indicators.slice(0, 3).map((ind: any, idx: number) => (
                    <li key={idx}>• {ind.detail}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
