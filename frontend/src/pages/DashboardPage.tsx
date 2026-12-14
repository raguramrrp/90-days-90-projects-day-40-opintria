import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import {
  Camera,
  Check,
  GitCompare,
  Link2,
  MessageSquareText,
  PackageSearch,
  Plus,
  Search,
  ShieldCheck,
  Star,
  Upload,
  X,
} from "lucide-react";
import { apiFetch, getAuthToken } from "../api/client";
import { EmptyState } from "../components/EmptyState";
import { ProductVisual } from "../components/ProductVisual";
import { toggleCompareId, useCompareIds } from "../utils/compareCart";

export function DashboardPage() {
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get("q") || "";
  const [searchInput, setSearchInput] = useState(initialQuery);
  const [appliedSearch, setAppliedSearch] = useState("");
  const [selectedMarketplace, setSelectedMarketplace] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const compareIds = useCompareIds();
  const isManager = Boolean(getAuthToken());

  // URL or Screenshot Lookup State
  const [lookupResult, setLookupResult] = useState<any | null>(null);
  const [lookupHint, setLookupHint] = useState<string | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const gridRef = useRef<HTMLElement | null>(null);

  const runSmartLookup = async (rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q) {
      setAppliedSearch("");
      setLookupResult(null);
      if (selectedMarketplace || selectedCategory) {
        setLookupHint(null);
        gridRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        setLookupHint(
          "Type a product name, model, or GTIN, paste an Amazon/Flipkart product link, or upload a screenshot above."
        );
      }
      return;
    }

    setLookupHint(null);
    setLookupError(null);

    if (q.length < 2) {
      setLookupResult(null);
      setAppliedSearch(q);
      return;
    }

    const looksLikeUrl =
      /^https?:\/\//i.test(q) ||
      /(amazon\.|flipkart\.|croma\.|myntra\.|ajio\.|nykaa\.|tatacliq\.|reliancedigital\.|vijaysales\.|meesho\.|ebay\.|walmart\.|bestbuy\.)/i.test(
        q
      );

    setLookupLoading(true);
    setScreenshotPreview(null);
    try {
      const res = await apiFetch<any>("/products/resolve-lookup", {
        method: "POST",
        body: JSON.stringify({ query: q }),
      });
      setLookupResult({ kind: looksLikeUrl ? "url" : "query", ...res });
      setAppliedSearch("");
    } catch {
      setLookupResult(null);
      setAppliedSearch(q);
    } finally {
      setLookupLoading(false);
    }
  };

  useEffect(() => {
    const qParam = (searchParams.get("q") || "").trim();
    if (!qParam) return;
    setSearchInput(qParam);
    runSmartLookup(qParam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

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
    const matchedIds =
      lookupResult?.matches?.length > 0
        ? new Set<number>(lookupResult.matches.map((m: any) => m.id))
        : null;
    return catalogProducts.filter((p) => {
      if (matchedIds && !matchedIds.has(p.id)) return false;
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
  }, [catalogProducts, lookupResult, selectedCategory, selectedMarketplace]);

  const runScreenshotLookup = async (file: File) => {
    setLookupError(null);
    setLookupLoading(true);
    const previewUrl = URL.createObjectURL(file);
    setScreenshotPreview(previewUrl);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await apiFetch<any>("/products/resolve-screenshot", {
        method: "POST",
        body: form,
      });
      setLookupResult({ kind: "screenshot", ...res });
      if (res.detected_query) {
        setSearchInput(res.detected_query);
      }
    } catch (err) {
      setLookupError((err as Error).message);
    } finally {
      setLookupLoading(false);
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith("image/")) {
        e.preventDefault();
        const file = items[i].getAsFile();
        if (file) runScreenshotLookup(file);
        return;
      }
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSmartLookup(searchInput);
  };

  const clearLookup = () => {
    setSearchInput("");
    setAppliedSearch("");
    setLookupResult(null);
    setLookupHint(null);
    setLookupError(null);
    setScreenshotPreview(null);
    setSelectedCategory("");
    setSelectedMarketplace("");
  };

  return (
    <div className="space-y-6">
      {/* Product Search, Link & Screenshot Lookup */}
      <section className="bg-white border border-[#E4E7EC] rounded p-5 sm:p-6" onPaste={handlePaste}>
        <div className="max-w-3xl">
          <h1 className="text-2xl sm:text-[26px] font-bold text-[#20252D] leading-snug">
            Find a product. Compare its reviews and prices across stores.
          </h1>
          <p className="text-sm text-[#697586] mt-1">
            Type a product name, model or GTIN, paste an e-commerce product link, or paste/upload a screenshot (<kbd className="px-1.5 py-0.5 text-[11px] bg-[#F5F6F8] border border-[#E4E7EC] rounded">Ctrl+V</kbd>).
          </p>
        </div>

        <form onSubmit={handleSearch} className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-3 text-sm">
          <div className="md:col-span-6 relative flex items-center border border-[#E4E7EC] rounded bg-[#F5F6F8] focus-within:bg-white focus-within:border-[#2457D6]">
            <Search className="w-4 h-4 text-[#697586] ml-3.5 shrink-0" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Product name, model, GTIN, marketplace link, or Ctrl+V screenshot..."
              className="w-full px-3 py-3 bg-transparent focus:outline-none text-[#20252D]"
            />
          </div>

          <select
            value={selectedMarketplace}
            onChange={(e) => setSelectedMarketplace(e.target.value)}
            aria-label="Filter by marketplace"
            className="md:col-span-2 px-3 py-3 border border-[#E4E7EC] rounded bg-white text-[#20252D]"
          >
            <option value="">All Stores</option>
            {(sourcesData?.items || []).map((m: any) => (
              <option key={m.code} value={m.name}>
                {m.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="md:col-span-2 btn-outline px-3.5 py-3 inline-flex items-center justify-center gap-2"
          >
            <Camera className="w-4 h-4 text-[#2457D6]" /> Screenshot
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/bmp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) runScreenshotLookup(file);
              e.target.value = "";
            }}
          />

          <button type="submit" className="md:col-span-2 px-4 py-3 btn-primary text-sm">
            Compare Reviews
          </button>
        </form>

        {/* Link / Screenshot Lookup Results */}
        {lookupHint && !lookupLoading && !lookupResult && (
          <div className="mt-4 p-3.5 bg-[#2457D6]/[0.05] border border-[#2457D6]/25 rounded text-xs text-[#20252D] flex flex-wrap items-center justify-between gap-2">
            <span>{lookupHint}</span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const q = "Sony WH-1000XM5";
                  setSearchInput(q);
                  runSmartLookup(q);
                }}
                className="px-2.5 py-1 bg-white border border-[#E4E7EC] hover:border-[#2457D6] rounded font-medium"
              >
                Sony WH-1000XM5
              </button>
              <button
                type="button"
                onClick={() => {
                  const q = "https://www.amazon.in/dp/B09XS7JWHH";
                  setSearchInput(q);
                  runSmartLookup(q);
                }}
                className="px-2.5 py-1 bg-white border border-[#E4E7EC] hover:border-[#2457D6] rounded font-medium"
              >
                Amazon Product URL
              </button>
            </div>
          </div>
        )}

        {lookupLoading && (
          <div className="mt-4 p-3 bg-[#F5F6F8] border border-[#E4E7EC] rounded text-xs text-[#697586]">
            Analyzing link or screenshot to identify product...
          </div>
        )}

        {lookupError && (
          <div className="mt-4 p-3 bg-[#D94343]/10 border border-[#D94343]/30 rounded text-xs text-[#D94343]">
            {lookupError}
          </div>
        )}

        {lookupResult && !lookupLoading && (
          <div className="mt-4 p-4 bg-[#F5F6F8] border border-[#2457D6]/30 rounded space-y-3 text-xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                {screenshotPreview && (
                  <img
                    src={screenshotPreview}
                    alt="Uploaded product screenshot"
                    className="w-16 h-16 object-contain bg-white border border-[#E4E7EC] rounded p-1 shrink-0"
                  />
                )}
                <div>
                  <div className="font-bold text-[#20252D] flex items-center gap-1.5">
                    {lookupResult.kind === "url" ? (
                      <>
                        <Link2 className="w-3.5 h-3.5 text-[#2457D6]" />
                        Link Lookup {lookupResult.detected_marketplace ? `(${lookupResult.detected_marketplace})` : ""}
                      </>
                    ) : lookupResult.kind === "screenshot" ? (
                      <>
                        <Upload className="w-3.5 h-3.5 text-[#2457D6]" />
                        Screenshot OCR Match
                      </>
                    ) : (
                      <>
                        <Search className="w-3.5 h-3.5 text-[#2457D6]" />
                        Product Review & Price Lookup
                      </>
                    )}
                  </div>
                  {lookupResult.extracted_text && (
                    <div className="text-[#697586] mt-0.5">
                      Detected text: <span className="text-[#20252D]">{lookupResult.extracted_text.slice(0, 140)}</span>
                    </div>
                  )}
                  {lookupResult.kind === "url" && lookupResult.extracted_query && (
                    <div className="text-[#697586] mt-0.5">
                      Parsed query: <span className="text-[#20252D]">{lookupResult.extracted_query}</span>
                    </div>
                  )}
                </div>
              </div>
              <button type="button" onClick={clearLookup} className="text-[#697586] hover:text-[#20252D] inline-flex items-center gap-1">
                <X className="w-3.5 h-3.5" /> Clear
              </button>
            </div>

            {!lookupResult.matches?.length ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[#697586]">
                <span>
                  This product URL isn't in our stored comparisons yet
                  {lookupResult.detected_marketplace ? ` (${lookupResult.detected_marketplace})` : ""}. Try searching by product name or brand.
                </span>
                <div className="flex items-center gap-2">
                  {lookupResult.extracted_query && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput(lookupResult.extracted_query);
                        setAppliedSearch(lookupResult.extracted_query);
                        setLookupResult(null);
                      }}
                      className="btn-outline px-3 py-1.5 text-xs"
                    >
                      Search "{lookupResult.extracted_query.slice(0, 32)}"
                    </button>
                  )}
                  {isManager && (
                    <Link to="/data-sources" className="text-[#2457D6] hover:underline font-medium">
                      Import in Data Sources
                    </Link>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {lookupResult.matches.map((m: any) => (
                  <div key={m.id} className="bg-white border border-[#E4E7EC] rounded p-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ProductVisual
                        imageUrl={m.image_url}
                        name={m.canonical_name}
                        brand={m.brand}
                        category={m.category}
                        className="w-12 h-12 shrink-0"
                      />
                      <div className="min-w-0">
                        <Link to={`/products/${m.id}`} className="font-bold text-[#20252D] hover:text-[#2457D6] truncate block">
                          {m.canonical_name}
                        </Link>
                        <div className="text-[11px] text-[#697586]">
                          {Math.round(m.confidence * 100)}% match · {m.reason}
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <Link to={`/price-comparison?product_id=${m.id}`} className="btn-outline px-2.5 py-1">
                        Prices
                      </Link>
                      <Link to={`/products/${m.id}`} className="btn-primary px-2.5 py-1">
                        Reviews
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Category Filter Strip */}
        {categories.length > 0 && (
          <div className="mt-5 pt-4 border-t border-[#E4E7EC] flex flex-wrap items-center gap-2 text-sm">
            <button
              type="button"
              onClick={() => setSelectedCategory("")}
              className={`px-3.5 py-2 rounded border transition-colors ${
                selectedCategory === ""
                  ? "bg-[#2457D6] text-white border-[#2457D6] font-semibold"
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
                className={`px-3.5 py-2 rounded border transition-colors ${
                  selectedCategory === cat
                    ? "bg-[#2457D6] text-white border-[#2457D6] font-semibold"
                    : "bg-white text-[#20252D] border-[#E4E7EC] hover:border-[#2457D6]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Tracked Products Review & Price Comparison Grid */}
      <section ref={gridRef} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#20252D]">
              {selectedCategory ? `${selectedCategory} Comparisons` : "Compared Products"}
            </h2>
            <p className="text-xs text-[#697586]">
              Showing {filteredProducts.length} product(s) with cross-store review & price coverage
            </p>
          </div>
          {(appliedSearch || selectedCategory || selectedMarketplace || lookupResult) && (
            <button type="button" onClick={clearLookup} className="text-xs text-[#2457D6] hover:underline">
              Clear filters
            </button>
          )}
        </div>

        {productsLoading ? (
          <div className="surface-panel p-6 text-xs text-[#697586]">Loading products...</div>
        ) : filteredProducts.length === 0 ? (
          <EmptyState
            icon={PackageSearch}
            title="No Matching Products Found"
            description="No products matched your current search or store filter. Try clearing filters or searching another product name."
            actionLabel={isManager ? "Import Data Feed" : "Reset Filters"}
            actionTo={isManager ? "/data-sources" : undefined}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredProducts.map((p: any) => {
              const trust = p.trust_score;
              const isSelectedCompare = compareIds.includes(p.id);
              const shopperLabel =
                trust == null
                  ? "Awaiting reviews"
                  : trust >= 70
                    ? "Verified buyer consensus"
                    : trust >= 45
                      ? "Mixed review patterns"
                      : "Check critical reviews";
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
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-[#697586]">
                          {p.brand} {p.model ? `· ${p.model}` : ""}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleCompareId(p.id)}
                          className={`px-2 py-0.5 text-[11px] font-medium rounded border inline-flex items-center gap-1 transition-colors ${
                            isSelectedCompare
                              ? "bg-[#2457D6] text-white border-[#2457D6]"
                              : "bg-white text-[#697586] border-[#E4E7EC] hover:border-[#2457D6] hover:text-[#2457D6]"
                          }`}
                        >
                          {isSelectedCompare ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                          {isSelectedCompare ? "Added" : "Compare"}
                        </button>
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
                          {p.verified_adjusted_rating ?? p.rating} <Star className="w-3 h-3 fill-white" />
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
                          <span className="ml-1.5 text-[11px] text-[#697586]">best store price</span>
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
                        {isManager && trust != null ? `Review Trust ${trust}/100` : shopperLabel}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3.5 pt-3 border-t border-[#E4E7EC] grid grid-cols-2 gap-2.5 text-sm">
                    <Link
                      to={`/price-comparison?product_id=${p.id}`}
                      className="btn-outline py-2 px-3 text-center inline-flex items-center justify-center gap-1.5"
                    >
                      <GitCompare className="w-4 h-4 text-[#2457D6]" /> Compare
                    </Link>
                    <Link
                      to={`/products/${p.id}`}
                      className="btn-primary py-2 px-3 text-center inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageSquareText className="w-4 h-4" /> Reviews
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
