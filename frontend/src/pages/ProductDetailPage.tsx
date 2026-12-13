import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, ExternalLink } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch } from "../api/client";

export function ProductDetailPage() {
  const { id } = useParams();
  const [variantId, setVariantId] = useState<string>("");

  const { data, isLoading, error } = useQuery({
    queryKey: ["product-detail", id, variantId],
    queryFn: () =>
      apiFetch<any>(`/products/${id}${variantId ? `?variant_id=${variantId}` : ""}`),
  });

  if (isLoading) return <div className="card-surface p-6 text-xs text-slate-500">Loading product intelligence...</div>;
  if (error || !data) return <div className="card-surface p-6 text-xs text-red-600">Product not found.</div>;

  const ratingChartData = Object.entries(data.review_overview.rating_distribution || {}).map(([star, count]) => ({
    star: `${star}★`,
    count,
  }));

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <Link to="/products" className="inline-flex items-center gap-1.5 text-xs text-[#2563EB] hover:underline">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Product Intelligence
        </Link>
        <Link
          to={`/price-comparison?product_id=${data.product.id}`}
          className="px-3 py-1.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-md"
        >
          Compare Prices Across Platforms
        </Link>
      </div>

      {/* Product Overview + Trust Assessment */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="card-surface p-5 lg:col-span-8 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[#2563EB] uppercase">
                {data.product.brand} · {data.product.category}
              </div>
              <h1 className="text-xl font-bold text-slate-900 mt-0.5">{data.product.canonical_name}</h1>
              <div className="text-xs text-slate-500 mt-1 space-x-3">
                {data.product.model && <span>Model: {data.product.model}</span>}
                {data.product.gtin && <span>GTIN: {data.product.gtin}</span>}
              </div>
            </div>
            {data.variants.length > 0 && (
              <select
                value={variantId}
                onChange={(e) => setVariantId(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="">All Confirmed Variants ({data.variants.length})</option>
                {data.variants.map((v: any) => (
                  <option key={v.id} value={v.id}>
                    {v.variant_name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="overflow-x-auto pt-2">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Marketplace</th>
                  <th className="py-2 px-2">Variant</th>
                  <th className="py-2 px-2">Seller</th>
                  <th className="py-2 px-2">Match Confidence</th>
                  <th className="py-2 px-2">Platform Rating</th>
                  <th className="py-2 pl-2 text-right">Listing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.listings.map((lst: any) => (
                  <tr key={lst.id}>
                    <td className="py-2 pr-3 font-medium text-slate-800">{lst.marketplace_name}</td>
                    <td className="py-2 px-2">{lst.variant_name}</td>
                    <td className="py-2 px-2 text-slate-600">{lst.seller_name}</td>
                    <td className="py-2 px-2">
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
                        {Math.round(lst.match_confidence * 100)}% ({lst.match_status})
                      </span>
                    </td>
                    <td className="py-2 px-2">
                      {lst.platform_rating ?? "N/A"} ({lst.platform_review_count ?? 0})
                    </td>
                    <td className="py-2 pl-2 text-right">
                      {lst.product_url ? (
                        <a
                          href={lst.product_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#2563EB] hover:underline"
                        >
                          Source <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card-surface p-5 lg:col-span-4 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">OPINTRIA Trust Assessment</h2>
          <div className="p-3 rounded bg-slate-50 border border-slate-200 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-600">Calculated Trust Score</span>
              <span className="font-bold text-slate-900">
                {data.trust_assessment.overall_trust_score !== null
                  ? `${data.trust_assessment.overall_trust_score} / 100`
                  : "No Reviews Analyzed"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Platform Reported Avg</span>
              <span className="font-semibold text-slate-800">{data.review_overview.average_rating ?? "N/A"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Suspicious Pattern Rate</span>
              <span className="font-semibold text-red-600">{data.review_overview.suspicious_review_pct}%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Verified Purchase Share</span>
              <span className="font-semibold text-slate-800">
                {data.review_overview.verified_purchase_pct !== null
                  ? `${data.review_overview.verified_purchase_pct}%`
                  : "Unavailable"}
              </span>
            </div>
          </div>

          <div className="h-36">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ratingChartData} margin={{ top: 5, right: 5, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="star" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#2563EB" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Cross-Platform Review Comparison */}
      <div className="card-surface p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Cross-Platform Review Comparison</h2>
        {data.discrepancy_indicators.length > 0 && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded text-xs text-amber-800 space-y-1">
            {data.discrepancy_indicators.map((d: string, i: number) => (
              <div key={i} className="flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{d}</span>
              </div>
            ))}
          </div>
        )}
        {data.cross_platform_reviews.length === 0 ? (
          <p className="text-xs text-slate-500">No analyzed reviews linked to this product yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Marketplace</th>
                  <th className="py-2 px-2">Reviews</th>
                  <th className="py-2 px-2">Avg Rating</th>
                  <th className="py-2 px-2">5★ %</th>
                  <th className="py-2 px-2">1★ %</th>
                  <th className="py-2 px-2">Suspicious %</th>
                  <th className="py-2 px-2">Verified %</th>
                  <th className="py-2 pl-2">Most Recent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.cross_platform_reviews.map((row: any) => (
                  <tr key={row.marketplace}>
                    <td className="py-2 pr-3 font-medium text-slate-800">{row.marketplace}</td>
                    <td className="py-2 px-2">{row.review_count}</td>
                    <td className="py-2 px-2">{row.avg_rating ?? "N/A"}</td>
                    <td className="py-2 px-2">{row["5_star_pct"]}%</td>
                    <td className="py-2 px-2">{row["1_star_pct"]}%</td>
                    <td className="py-2 px-2 font-semibold text-red-600">{row.suspicious_pct}%</td>
                    <td className="py-2 px-2">{row.verified_purchase_pct !== null ? `${row.verified_purchase_pct}%` : "N/A"}</td>
                    <td className="py-2 pl-2 text-slate-500">{new Date(row.most_recent_review).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
