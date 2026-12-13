import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { FolderSearch } from "lucide-react";
import { apiFetch } from "../api/client";
import { EmptyState } from "../components/EmptyState";
import { RiskScoreBadge, RiskStatusDot } from "../components/RiskBadge";

export function ReviewExplorerPage() {
  const [search, setSearch] = useState("");
  const [riskCategory, setRiskCategory] = useState("");
  const [sentiment, setSentiment] = useState("");
  const [marketplace, setMarketplace] = useState("");
  const [sortBy, setSortBy] = useState("retrieved_at");
  const [page, setPage] = useState(1);

  const queryParams = new URLSearchParams({
    page: String(page),
    page_size: "15",
    sort_by: sortBy,
    sort_dir: "desc",
  });
  if (search) queryParams.set("search", search);
  if (riskCategory) queryParams.set("risk_category", riskCategory);
  if (sentiment) queryParams.set("sentiment", sentiment);
  if (marketplace) queryParams.set("marketplace", marketplace);

  const { data, isLoading } = useQuery({
    queryKey: ["reviews", search, riskCategory, sentiment, marketplace, sortBy, page],
    queryFn: () => apiFetch<any>(`/reviews?${queryParams.toString()}`),
  });

  const { data: sources } = useQuery({
    queryKey: ["sources-filter"],
    queryFn: () => apiFetch<{ items: any[] }>("/data-sources"),
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-[#0F172A]">Review Explorer</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Filter, inspect, and audit analyzed reviews with full evidence traceability
        </p>
      </div>

      {/* Filters */}
      <div className="card-surface p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search review text or product..."
          className="px-3 py-1.5 border border-slate-200 rounded-md"
        />
        <select
          value={marketplace}
          onChange={(e) => {
            setMarketplace(e.target.value);
            setPage(1);
          }}
          className="px-3 py-1.5 border border-slate-200 rounded-md bg-white"
        >
          <option value="">All Marketplaces</option>
          {(sources?.items || []).map((m: any) => (
            <option key={m.code} value={m.code}>
              {m.name}
            </option>
          ))}
        </select>
        <select
          value={riskCategory}
          onChange={(e) => {
            setRiskCategory(e.target.value);
            setPage(1);
          }}
          className="px-3 py-1.5 border border-slate-200 rounded-md bg-white"
        >
          <option value="">All Risk Levels</option>
          <option value="Low Risk">Low Risk</option>
          <option value="Moderate Risk">Moderate Risk</option>
          <option value="High Risk">High Risk</option>
          <option value="Very High Risk">Very High Risk</option>
        </select>
        <select
          value={sentiment}
          onChange={(e) => {
            setSentiment(e.target.value);
            setPage(1);
          }}
          className="px-3 py-1.5 border border-slate-200 rounded-md bg-white"
        >
          <option value="">All Sentiments</option>
          <option value="positive">Positive</option>
          <option value="neutral">Neutral</option>
          <option value="negative">Negative</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="px-3 py-1.5 border border-slate-200 rounded-md bg-white"
        >
          <option value="retrieved_at">Sort: Most Recent</option>
          <option value="risk_score">Sort: Highest Risk</option>
          <option value="rating">Sort: Rating</option>
        </select>
      </div>

      {isLoading ? (
        <div className="card-surface p-6 text-xs text-slate-500">Loading reviews...</div>
      ) : !data?.items?.length ? (
        <EmptyState
          icon={FolderSearch}
          title="No Matching Reviews Found"
          description="Submit reviews in Review Analyzer or adjust your search and filter criteria."
          actionLabel="Go to Review Analyzer"
          actionTo="/review-analyzer"
        />
      ) : (
        <div className="card-surface p-4">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Review</th>
                  <th className="py-2 px-2">Product</th>
                  <th className="py-2 px-2">Marketplace</th>
                  <th className="py-2 px-2">Rating</th>
                  <th className="py-2 px-2">Sentiment</th>
                  <th className="py-2 px-2">Risk Score</th>
                  <th className="py-2 px-2">Status</th>
                  <th className="py-2 pl-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((r: any) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 max-w-[280px] truncate font-medium text-slate-800">{r.review_text}</td>
                    <td className="py-2.5 px-2 text-slate-600">{r.product_name}</td>
                    <td className="py-2.5 px-2 text-slate-600">{r.marketplace_name}</td>
                    <td className="py-2.5 px-2">{r.rating ?? "N/A"}</td>
                    <td className="py-2.5 px-2 capitalize">{r.sentiment}</td>
                    <td className="py-2.5 px-2">
                      <RiskScoreBadge score={r.risk_score} />
                    </td>
                    <td className="py-2.5 px-2">
                      <RiskStatusDot score={r.risk_score} category={r.risk_category} />
                    </td>
                    <td className="py-2.5 pl-2 text-right">
                      <Link
                        to={`/reviews/${r.id}`}
                        className="px-2.5 py-1 text-xs font-medium text-[#2563EB] bg-blue-50 border border-blue-200 rounded hover:bg-blue-100"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between pt-3 mt-3 border-t border-slate-100 text-xs text-slate-500">
            <span>
              Showing page {data.page} of {Math.max(1, Math.ceil(data.total / data.page_size))} ({data.total} total)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-2.5 py-1 border border-slate-200 rounded disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page * data.page_size >= data.total}
                onClick={() => setPage((p) => p + 1)}
                className="px-2.5 py-1 border border-slate-200 rounded disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
