import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { AlertTriangle, GitCompare, ShieldCheck, Star, UserCheck } from "lucide-react";
import { apiFetch, getAuthToken } from "../api/client";
import { EmptyState } from "../components/EmptyState";
import { ProductVisual } from "../components/ProductVisual";

export function TrustIntelligencePage() {
  const [searchParams] = useSearchParams();
  const initialProductId = searchParams.get("product_id") || "";
  const [selectedProductId, setSelectedProductId] = useState(initialProductId);
  const [selectedVariantId, setSelectedVariantId] = useState("");
  const isManager = Boolean(getAuthToken());

  const { data: products, isLoading: productsLoading } = useQuery({
    queryKey: ["trust-products-list"],
    queryFn: () => apiFetch<{ items: any[] }>("/products"),
  });

  const defaultProd =
    products?.items?.find((p: any) => p.review_count > 0 || p.marketplaces?.length > 0) ||
    products?.items?.[0];
  const activeProductId = selectedProductId || (defaultProd?.id ? String(defaultProd.id) : "");

  const { data: detail, isLoading } = useQuery({
    queryKey: ["trust-product-detail", activeProductId, selectedVariantId],
    queryFn: () =>
      apiFetch<any>(
        `/products/${activeProductId}${selectedVariantId ? `?variant_id=${selectedVariantId}` : ""}`
      ),
    enabled: Boolean(activeProductId),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-[#20252D]">Cross-Marketplace Review & Trust Comparison</h1>
          <p className="text-sm text-[#697586] mt-0.5">
            Compare customer ratings, review distributions, sentiment, and authenticity indicators across marketplaces
          </p>
        </div>
        {Boolean(getAuthToken()) && (
          <div className="flex items-center gap-2 text-sm">
            <Link to="/reviewer-intelligence" className="btn-outline px-3.5 py-2 inline-flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-[#2457D6]" /> Reviewer Intelligence
            </Link>
            <Link to="/review-analyzer" className="btn-primary px-3.5 py-2">
              Analyze Review
            </Link>
          </div>
        )}
      </div>

      {productsLoading ? (
        <div className="surface-panel p-6 text-sm text-[#697586]">Loading products...</div>
      ) : !products?.items?.length ? (
        <EmptyState
          icon={GitCompare}
          title="No Products Available for Comparison"
          description="Search or add products first to compare buyer ratings and feedback across stores."
          actionLabel={isManager ? "Import Catalog Feed" : "Go to Discover"}
          actionTo={isManager ? "/data-sources" : "/dashboard"}
        />
      ) : (
        <>
          {/* Product + Exact Variant Selection */}
          <div className="surface-panel p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
            <div>
              <label className="block font-semibold text-[#20252D] mb-1.5">1. Select Product</label>
              <select
                value={activeProductId}
                onChange={(e) => {
                  setSelectedProductId(e.target.value);
                  setSelectedVariantId("");
                }}
                className="w-full px-3.5 py-2.5 border border-[#E4E7EC] rounded bg-white"
              >
                {products.items.map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.canonical_name} ({p.brand}) — {p.review_count} review(s)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#20252D] mb-1.5">2. Confirm Exact Variant</label>
              <select
                value={selectedVariantId}
                onChange={(e) => setSelectedVariantId(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-[#E4E7EC] rounded bg-white"
              >
                <option value="">All Confirmed Variants</option>
                {(detail?.variants || []).map((v: any) => (
                  <option key={v.id} value={v.id}>
                    {v.variant_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {isLoading ? (
            <div className="surface-panel p-6 text-xs text-[#697586]">Loading marketplace review comparison...</div>
          ) : (
            detail && (
              <>
                {/* Selected Product Strip */}
                <div className="surface-panel p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <ProductVisual
                      imageUrl={detail.product.image_url}
                      name={detail.product.canonical_name}
                      brand={detail.product.brand}
                      category={detail.product.category}
                      className="w-16 h-16 shrink-0"
                    />
                    <div>
                      <div className="text-xs text-[#697586]">{detail.product.brand} · {detail.product.category}</div>
                      <Link to={`/products/${detail.product.id}`} className="text-base font-bold text-[#20252D] hover:text-[#2457D6]">
                        {detail.product.canonical_name}
                      </Link>
                      <div className="text-xs text-[#697586]">
                        {detail.review_overview.total_reviews} total analyzed reviews · {detail.listings.length} marketplace listing(s)
                      </div>
                    </div>
                  </div>
                  <div className="text-right text-xs">
                    <div className="text-[#697586]">
                      {isManager ? "OPINTRIA Overall Trust" : "Verified Buyer Rating"}
                    </div>
                    <div className="text-lg font-bold text-[#2457D6] inline-flex items-center gap-1">
                      <ShieldCheck className="w-4 h-4" />
                      {isManager
                        ? detail.trust_assessment.overall_trust_score != null
                          ? `${detail.trust_assessment.overall_trust_score}/100`
                          : "No Reviews"
                        : detail.insights?.verified_adjusted_rating != null
                          ? `${detail.insights.verified_adjusted_rating} ★`
                          : "No Reviews"}
                    </div>
                  </div>
                </div>

                {detail.insights?.trust_notice && (
                  <div className="p-3.5 bg-[#E99A20]/10 border border-[#E99A20]/30 rounded flex items-center gap-2.5 text-sm text-[#20252D]">
                    <AlertTriangle className="w-4 h-4 text-[#E99A20] shrink-0" />
                    <span>{detail.insights.trust_notice}</span>
                  </div>
                )}

                {/* Aligned Marketplace Panels */}
                {detail.cross_platform_reviews.length === 0 ? (
                  <div className="surface-panel p-6 text-xs text-[#697586]">
                    This product has {detail.listings.length} listing(s), but no customer reviews have been retrieved or imported for it yet. Marketplaces without public review APIs require an authorized review export in Review Analyzer.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {detail.cross_platform_reviews.map((panel: any) => {
                      const pos = panel.sentiment_breakdown?.positive || 0;
                      const neg = panel.sentiment_breakdown?.negative || 0;
                      return (
                        <div key={panel.marketplace} className="surface-panel p-4 space-y-3 text-xs">
                          <div className="flex items-center justify-between border-b border-[#E4E7EC] pb-2.5">
                            <div>
                              <div className="text-sm font-bold text-[#20252D]">{panel.marketplace}</div>
                              <div className="text-[#697586]">{panel.review_count} analyzed review(s)</div>
                            </div>
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#198754] text-white font-bold">
                              {panel.avg_rating ?? "N/A"} <Star className="w-3 h-3 fill-white" />
                            </span>
                          </div>

                          <div className="space-y-1">
                            {[5, 4, 3, 2, 1].map((s) => {
                              const pct = panel[`${s}_star_pct`] ?? 0;
                              return (
                                <div key={s} className="flex items-center gap-2">
                                  <span className="w-7 text-[#697586]">{s}★</span>
                                  <div className="flex-1 h-1.5 bg-[#F5F6F8] rounded-full overflow-hidden">
                                    <div className="h-full bg-[#2457D6]" style={{ width: `${pct}%` }} />
                                  </div>
                                  <span className="w-10 text-right text-[#697586]">{pct}%</span>
                                </div>
                              );
                            })}
                          </div>

                          <div className="pt-2 border-t border-[#E4E7EC] grid grid-cols-2 gap-1.5 text-[#697586]">
                            <span>
                              Verified share:{" "}
                              <strong className="text-[#20252D]">
                                {panel.verified_purchase_pct != null ? `${panel.verified_purchase_pct}%` : "Unavailable"}
                              </strong>
                            </span>
                            {isManager && (
                              <span>
                                Suspicious share:{" "}
                                <strong className="text-[#D94343]">{panel.suspicious_pct}%</strong>
                              </span>
                            )}
                            <span>
                              Sentiment: <strong className="text-[#20252D]">{pos} pos / {neg} neg</strong>
                            </span>
                            <span>
                              Latest: <strong className="text-[#20252D]">{new Date(panel.most_recent_review).toLocaleDateString()}</strong>
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Customer Feedback Differences */}
                <div className="surface-panel p-5 space-y-3">
                  <h2 className="text-sm font-bold text-[#20252D]">Customer Feedback & Discrepancy Findings</h2>
                  {detail.discrepancy_indicators.length === 0 ? (
                    <p className="text-xs text-[#697586]">
                      No cross-platform rating anomalies or concentrated suspicious patterns detected across available listings.
                    </p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {detail.discrepancy_indicators.map((msg: string, i: number) => (
                        <div key={i} className="p-3 bg-[#E99A20]/10 border border-[#E99A20]/30 rounded flex items-center gap-2 text-[#20252D]">
                          <AlertTriangle className="w-4 h-4 text-[#E99A20] shrink-0" />
                          <span>{msg}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {(detail.topics || []).length > 0 && (
                    <div className="pt-2 border-t border-[#E4E7EC]">
                      <div className="text-xs font-semibold text-[#20252D] mb-2">Observed Topic Sentiment Across Reviews</div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-[#E4E7EC] text-[#697586]">
                              <th className="py-1.5 pr-3">Topic</th>
                              <th className="py-1.5 px-2">Mentions</th>
                              <th className="py-1.5 px-2">Positive</th>
                              <th className="py-1.5 pl-2">Negative</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E4E7EC]">
                            {detail.topics.map((t: any) => (
                              <tr key={t.topic}>
                                <td className="py-1.5 pr-3 font-medium text-[#20252D]">{t.topic}</td>
                                <td className="py-1.5 px-2">{t.count}</td>
                                <td className="py-1.5 px-2 text-[#198754] font-medium">{t.positive_count}</td>
                                <td className="py-1.5 pl-2 text-[#D94343] font-medium">{t.negative_count}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )
          )}
        </>
      )}
    </div>
  );
}
