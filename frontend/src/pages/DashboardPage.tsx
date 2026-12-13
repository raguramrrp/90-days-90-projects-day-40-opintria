import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  GitCompare,
  MessageSquareText,
  PackageSearch,
  Search,
  ShieldCheck,
  Star,
  TrendingDown,
} from "lucide-react";
import { apiFetch } from "../api/client";
import { EmptyState } from "../components/EmptyState";
import { ProductVisual } from "../components/ProductVisual";

export function DashboardPage() {
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [selectedMarketplace, setSelectedMarketplace] = useState("");

  const { data: productsData, isLoading: productsLoading } = useQuery({
    queryKey: ["discover-products", appliedSearch],
    queryFn: () =>
      apiFetch<{ total: number; items: any[] }>(
        `/products${appliedSearch ? `?search=${encodeURIComponent(appliedSearch)}` : ""}`
      ),
  });

  const { data: sourcesData } = useQuery({
    queryKey: ["discover-marketplaces"],
    queryFn: () => apiFetch<{ items: any[] }>("/data-sources"),
  });

  const { data: highlightsData } = useQuery({
    queryKey: ["discovery-highlights"],
    queryFn: () => apiFetch<{ total: number; items: any[] }>("/discovery/highlights"),
  });

  const filteredProducts = useMemo(() => {
    const items = productsData?.items || [];
    if (!selectedMarketplace) return items;
    return items.filter((p) =>
      (p.marketplaces || []).some(
        (m: string) => m.toLowerCase() === selectedMarketplace.toLowerCase()
      )
    );
  }, [productsData, selectedMarketplace]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
  };

  return (
    <div className="space-y-6">
      {/* Section A: Product Search Introduction */}
      <section className="bg-white border border-[#E4E7EC] rounded p-5 sm:p-7">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2457D6] uppercase tracking-wide mb-2">
            <ShieldCheck className="w-4 h-4" /> Verified Product & Review Discovery
          </div>
          <h1 className="text-2xl sm:text-[26px] font-bold text-[#20252D] leading-snug">
            Find a product. Understand its reviews. Compare its real value.
          </h1>
          <p className="text-sm text-[#697586] mt-1.5">
            Search verified catalog entries by product name, brand, model number, GTIN/EAN identifier, or marketplace URL.
          </p>
        </div>

        <form onSubmit={handleSearch} className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-2.5 text-xs">
          <div className="md:col-span-7 relative flex items-center border border-[#E4E7EC] rounded bg-[#F5F6F8] focus-within:bg-white focus-within:border-[#2457D6]">
            <Search className="w-4 h-4 text-[#697586] ml-3 shrink-0" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search product name, brand, model number, GTIN/UPC/EAN or URL..."
              className="w-full px-3 py-2.5 bg-transparent focus:outline-none text-[#20252D]"
            />
          </div>
          <select
            value={selectedMarketplace}
            onChange={(e) => setSelectedMarketplace(e.target.value)}
            aria-label="Filter by marketplace"
            className="md:col-span-3 px-3 py-2.5 border border-[#E4E7EC] rounded bg-white text-[#20252D]"
          >
            <option value="">All Marketplaces</option>
            {(sourcesData?.items || []).map((m: any) => (
              <option key={m.code} value={m.name}>
                {m.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="md:col-span-2 px-4 py-2.5 btn-primary text-xs"
          >
            Search Products
          </button>
        </form>
      </section>

      {/* Section B: Product Discovery Grid */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#20252D]">Product Discovery</h2>
            <p className="text-xs text-[#697586]">
              Showing {filteredProducts.length} product(s) from verified catalog & imported feeds
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            {appliedSearch && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  setAppliedSearch("");
                }}
                className="text-[#2457D6] hover:underline"
              >
                Clear search
              </button>
            )}
            <Link to="/products" className="font-medium text-[#2457D6] hover:underline inline-flex items-center gap-1">
              Manage Catalog & Matching <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {productsLoading ? (
          <div className="surface-panel p-6 text-xs text-[#697586]">Loading catalog products...</div>
        ) : filteredProducts.length === 0 ? (
          <EmptyState
            icon={PackageSearch}
            title="No Products Found in Catalog"
            description="Import an authorized marketplace catalog CSV in Data Sources, or analyze product reviews in Review Analyzer to populate product discovery."
            actionLabel="Import Catalog Feed"
            actionTo="/data-sources"
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredProducts.map((p: any) => {
              const trust = p.trust_score;
              const trustStyle =
                trust == null
                  ? "text-[#697586] bg-[#F5F6F8] border-[#E4E7EC]"
                  : trust >= 70
                    ? "text-[#198754] bg-[#198754]/10 border-[#198754]/25"
                    : trust >= 45
                      ? "text-[#B8740B] bg-[#E99A20]/10 border-[#E99A20]/25"
                      : "text-[#D94343] bg-[#D94343]/10 border-[#D94343]/25";

              return (
                <div key={p.id} className="surface-panel p-3.5 flex flex-col justify-between">
                  <div>
                    <Link to={`/products/${p.id}`} className="block">
                      <ProductVisual
                        imageUrl={p.image_url}
                        name={p.canonical_name}
                        brand={p.brand}
                        category={p.category}
                        className="h-40"
                      />
                    </Link>

                    <div className="mt-3">
                      <div className="text-[11px] font-medium text-[#697586]">
                        {p.brand} {p.model ? `· ${p.model}` : ""}
                      </div>
                      <Link
                        to={`/products/${p.id}`}
                        className="text-sm font-semibold text-[#20252D] hover:text-[#2457D6] line-clamp-2 mt-0.5"
                      >
                        {p.canonical_name}
                      </Link>
                    </div>

                    {/* Customer Rating & Review Count */}
                    <div className="mt-2 flex items-center gap-2 text-xs">
                      {p.rating != null ? (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#198754] text-white font-bold text-[11px]">
                          {p.rating} <Star className="w-3 h-3 fill-white" />
                        </span>
                      ) : (
                        <span className="text-[11px] text-[#697586]">No ratings yet</span>
                      )}
                      <span className="text-[#697586]">({p.review_count} reviews)</span>
                    </div>

                    {/* Lowest Verified Price */}
                    <div className="mt-2.5">
                      {p.latest_verified_price != null ? (
                        <div>
                          <span className="text-base font-bold text-[#20252D]">
                            {p.currency} {p.latest_verified_price.toLocaleString()}
                          </span>
                          <span className="ml-1.5 text-[11px] text-[#697586]">lowest verified</span>
                        </div>
                      ) : (
                        <div className="text-xs text-[#697586]">Price pending feed import</div>
                      )}
                    </div>

                    {/* Marketplace Badges & Trust Indicator */}
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {(p.marketplaces || []).map((m: string) => (
                        <span
                          key={m}
                          className="px-1.5 py-0.5 text-[10px] bg-[#F5F6F8] border border-[#E4E7EC] rounded text-[#20252D]"
                        >
                          {m}
                        </span>
                      ))}
                    </div>

                    <div className="mt-2.5">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium border rounded ${trustStyle}`}>
                        <ShieldCheck className="w-3 h-3" />
                        {trust != null ? `OPINTRIA Trust ${trust}/100` : "Awaiting review analysis"}
                      </span>
                    </div>
                  </div>

                  {/* Compare & View Reviews Actions */}
                  <div className="mt-3.5 pt-3 border-t border-[#E4E7EC] grid grid-cols-2 gap-2 text-xs">
                    <Link
                      to={`/price-comparison?product_id=${p.id}`}
                      className="btn-outline py-1.5 px-2 text-center inline-flex items-center justify-center gap-1"
                    >
                      <GitCompare className="w-3.5 h-3.5 text-[#2457D6]" /> Compare
                    </Link>
                    <Link
                      to={`/products/${p.id}`}
                      className="btn-primary py-1.5 px-2 text-center inline-flex items-center justify-center gap-1"
                    >
                      <MessageSquareText className="w-3.5 h-3.5" /> View Reviews
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section C: Emerging Review & Price Intelligence Highlights */}
      <section className="bg-white border border-[#E4E7EC] rounded p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#20252D]">Review & Price Intelligence Highlights</h2>
            <p className="text-xs text-[#697586]">
              Real observations detected from stored reviews and cross-marketplace price comparisons
            </p>
          </div>
          <Link to="/trust-intelligence" className="text-xs font-medium text-[#2457D6] hover:underline">
            Explore Cross-Platform Comparison
          </Link>
        </div>

        {!highlightsData?.items?.length ? (
          <p className="text-xs text-[#697586] py-2">
            No review concentrations or multi-marketplace price spreads detected yet. Import catalog offers and analyze customer reviews to surface emerging insights.
          </p>
        ) : (
          <div className="divide-y divide-[#E4E7EC]">
            {highlightsData.items.map((h: any, idx: number) => {
              const Icon = h.type === "price_difference" ? TrendingDown : AlertTriangle;
              const pillColor =
                h.severity === "high"
                  ? "text-[#D94343] bg-[#D94343]/10"
                  : h.severity === "medium"
                    ? "text-[#B8740B] bg-[#E99A20]/10"
                    : "text-[#2457D6] bg-[#2457D6]/10";

              return (
                <Link
                  key={idx}
                  to={h.link}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#F5F6F8] px-2 -mx-2 rounded transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <Icon className="w-4 h-4 text-[#2457D6] mt-0.5 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-[#20252D]">{h.title}</div>
                      <div className="text-xs text-[#697586]">{h.detail}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`px-2 py-0.5 text-[11px] font-semibold rounded ${pillColor}`}>
                      {h.metric}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#697586]" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
