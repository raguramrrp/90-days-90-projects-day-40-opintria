import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  GitCompare,
  MessageSquareText,
  PackageSearch,
  Search,
  ShieldCheck,
  Star,
} from "lucide-react";
import { apiFetch } from "../api/client";
import { EmptyState } from "../components/EmptyState";
import { ProductVisual } from "../components/ProductVisual";

export function DashboardPage() {
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [selectedMarketplace, setSelectedMarketplace] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");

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

  const catalogProducts = useMemo(() => {
    return (productsData?.items || []).filter(
      (p) => !(p.brand === "Unspecified" && (p.marketplaces || []).length === 0)
    );
  }, [productsData]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    catalogProducts.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set).sort();
  }, [catalogProducts]);

  const filteredProducts = useMemo(() => {
    return catalogProducts.filter((p) => {
      if (selectedCategory && p.category !== selectedCategory) return false;
      if (
        selectedMarketplace &&
        !(p.marketplaces || []).some(
          (m: string) => m.toLowerCase() === selectedMarketplace.toLowerCase()
        )
      ) {
        return false;
      }
      return true;
    });
  }, [catalogProducts, selectedCategory, selectedMarketplace]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
  };

  return (
    <div className="space-y-6">
      {/* Product Search Introduction */}
      <section className="bg-white border border-[#E4E7EC] rounded p-5 sm:p-6">
        <div className="max-w-3xl">
          <h1 className="text-2xl sm:text-[26px] font-bold text-[#20252D] leading-snug">
            Find a product. Understand its reviews. Compare its real value.
          </h1>
          <p className="text-sm text-[#697586] mt-1">
            Compare verified prices across marketplaces and read customer reviews with clear trust scores.
          </p>
        </div>

        <form onSubmit={handleSearch} className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-2.5 text-xs">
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
          <button type="submit" className="md:col-span-2 px-4 py-2.5 btn-primary text-xs">
            Search Products
          </button>
        </form>

        {/* Category Filter Strip */}
        {categories.length > 0 && (
          <div className="mt-4 pt-3 border-t border-[#E4E7EC] flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setSelectedCategory("")}
              className={`px-3 py-1 rounded border transition-colors ${
                selectedCategory === ""
                  ? "bg-[#2457D6] text-white border-[#2457D6] font-medium"
                  : "bg-[#F5F6F8] text-[#20252D] border-[#E4E7EC] hover:border-[#2457D6]"
              }`}
            >
              All Categories ({catalogProducts.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat === selectedCategory ? "" : cat)}
                className={`px-3 py-1 rounded border transition-colors ${
                  selectedCategory === cat
                    ? "bg-[#2457D6] text-white border-[#2457D6] font-medium"
                    : "bg-white text-[#20252D] border-[#E4E7EC] hover:border-[#2457D6]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Product Discovery Grid */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#20252D]">
              {selectedCategory ? `${selectedCategory} Products` : "Explore Products"}
            </h2>
            <p className="text-xs text-[#697586]">
              Showing {filteredProducts.length} product(s)
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            {(appliedSearch || selectedCategory || selectedMarketplace) && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  setAppliedSearch("");
                  setSelectedCategory("");
                  setSelectedMarketplace("");
                }}
                className="text-[#2457D6] hover:underline"
              >
                Clear filters
              </button>
            )}
            <Link to="/products" className="font-medium text-[#2457D6] hover:underline inline-flex items-center gap-1">
              All Catalog & Matching <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {productsLoading ? (
          <div className="surface-panel p-6 text-xs text-[#697586]">Loading products...</div>
        ) : filteredProducts.length === 0 ? (
          <EmptyState
            icon={PackageSearch}
            title="No Products Found in Catalog"
            description="Import an authorized marketplace catalog CSV in Data Sources, or clear your active search filters."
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

                    <div className="mt-2.5">
                      {p.latest_verified_price != null ? (
                        <div>
                          <span className="text-base font-bold text-[#20252D]">
                            {p.currency} {p.latest_verified_price.toLocaleString()}
                          </span>
                          <span className="ml-1.5 text-[11px] text-[#697586]">best price</span>
                        </div>
                      ) : (
                        <div className="text-xs text-[#697586]">Price unavailable</div>
                      )}
                    </div>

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
                        {trust != null ? `Review Trust ${trust}/100` : "Awaiting reviews"}
                      </span>
                    </div>
                  </div>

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
                      <MessageSquareText className="w-3.5 h-3.5" /> Reviews
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
