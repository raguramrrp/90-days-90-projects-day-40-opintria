import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { FolderSearch, Plus } from "lucide-react";
import { apiFetch, getAuthToken } from "../api/client";
import { EmptyState } from "../components/EmptyState";
import { ReviewCard, ReviewCardItem } from "../components/ReviewCard";

export function ReviewExplorerPage() {
  const [search, setSearch] = useState("");
  const [riskCategory, setRiskCategory] = useState("");
  const [sentiment, setSentiment] = useState("");
  const [marketplace, setMarketplace] = useState("");
  const [rating, setRating] = useState("");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sortBy, setSortBy] = useState("retrieved_at");
  const [page, setPage] = useState(1);
  const isManager = Boolean(getAuthToken());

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
  if (rating) queryParams.set("rating", rating);
  if (verifiedOnly) queryParams.set("verified_purchase", "true");

  const { data, isLoading } = useQuery({
    queryKey: ["reviews", search, riskCategory, sentiment, marketplace, rating, verifiedOnly, sortBy, page],
    queryFn: () => apiFetch<{ total: number; page: number; page_size: number; items: ReviewCardItem[] }>(`/reviews?${queryParams.toString()}`),
  });

  const { data: sources } = useQuery({
    queryKey: ["sources-filter"],
    queryFn: () => apiFetch<{ items: any[] }>("/data-sources"),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-[#20252D]">Customer Reviews & Evidence Explorer</h1>
          <p className="text-sm text-[#697586] mt-0.5">
            Browse verified customer feedback across marketplaces and expand any review to inspect authenticity evidence
          </p>
        </div>
        {Boolean(getAuthToken()) && (
          <Link to="/review-analyzer" className="btn-primary px-4 py-2.5 text-sm inline-flex items-center gap-1.5">
            <Plus className="w-4 h-4" /> Analyze Review / Upload CSV
          </Link>
        )}
      </div>

      {/* Filter Bar */}
      <div className="surface-panel p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-sm">
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search review text or product..."
          className="px-3.5 py-2.5 border border-[#E4E7EC] rounded"
        />
        <select
          value={marketplace}
          onChange={(e) => {
            setMarketplace(e.target.value);
            setPage(1);
          }}
          className="px-3.5 py-2.5 border border-[#E4E7EC] rounded bg-white"
        >
          <option value="">All Marketplaces</option>
          {(sources?.items || []).map((m: any) => (
            <option key={m.code} value={m.code}>
              {m.name}
            </option>
          ))}
        </select>
        <select
          value={rating}
          onChange={(e) => {
            setRating(e.target.value);
            setPage(1);
          }}
          className="px-3.5 py-2.5 border border-[#E4E7EC] rounded bg-white"
        >
          <option value="">All Star Ratings</option>
          <option value="5">5 Stars</option>
          <option value="4">4 Stars</option>
          <option value="3">3 Stars</option>
          <option value="2">2 Stars</option>
          <option value="1">1 Star</option>
        </select>
        {isManager && (
          <select
            value={riskCategory}
            onChange={(e) => {
              setRiskCategory(e.target.value);
              setPage(1);
            }}
            className="px-3.5 py-2.5 border border-[#E4E7EC] rounded bg-white"
          >
            <option value="">All Risk Levels</option>
            <option value="Low Risk">Low Risk</option>
            <option value="Moderate Risk">Moderate Risk</option>
            <option value="High Risk">High Risk</option>
            <option value="Very High Risk">Very High Risk</option>
          </select>
        )}
        <select
          value={sentiment}
          onChange={(e) => {
            setSentiment(e.target.value);
            setPage(1);
          }}
          className="px-3.5 py-2.5 border border-[#E4E7EC] rounded bg-white"
        >
          <option value="">All Sentiments</option>
          <option value="positive">Positive</option>
          <option value="neutral">Neutral</option>
          <option value="negative">Critical / Negative</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="px-3.5 py-2.5 border border-[#E4E7EC] rounded bg-white"
        >
          <option value="retrieved_at">Sort: Most Recent</option>
          <option value="helpful_votes">Sort: Most Helpful</option>
          {isManager && <option value="risk_score">Sort: Highest Risk</option>}
          <option value="rating">Sort: Rating</option>
        </select>
        <label className="inline-flex items-center gap-1.5 text-[#20252D] sm:col-span-2">
          <input
            type="checkbox"
            checked={verifiedOnly}
            onChange={(e) => {
              setVerifiedOnly(e.target.checked);
              setPage(1);
            }}
          />
          Verified purchases only
        </label>
      </div>

      {isLoading ? (
        <div className="surface-panel p-6 text-xs text-[#697586]">Loading customer reviews...</div>
      ) : !data?.items?.length ? (
        <EmptyState
          icon={FolderSearch}
          title="No Matching Reviews Found"
          description="Try clearing or adjusting your search, store, rating, or verified purchase filters."
          actionLabel={isManager ? "Open Review Analyzer" : undefined}
          actionTo={isManager ? "/review-analyzer" : undefined}
        />
      ) : (
        <div className="surface-panel overflow-hidden">
          <div className="px-4 py-2.5 bg-[#F5F6F8] border-b border-[#E4E7EC] text-xs text-[#697586]">
            Showing {data.items.length} of {data.total} review(s)
          </div>
          {data.items.map((r) => (
            <ReviewCard key={r.id} review={r} showProduct={true} />
          ))}

          <div className="px-4 py-3 flex items-center justify-between text-xs text-[#697586] bg-white">
            <span>
              Page {data.page} of {Math.max(1, Math.ceil(data.total / data.page_size))}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="btn-outline px-3 py-1 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page * data.page_size >= data.total}
                onClick={() => setPage((p) => p + 1)}
                className="btn-outline px-3 py-1 disabled:opacity-40"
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
