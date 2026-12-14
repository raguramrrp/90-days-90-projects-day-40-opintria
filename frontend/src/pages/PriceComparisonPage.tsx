import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { BellRing, Bookmark, ExternalLink, GitCompare, Trash2 } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch, getAuthToken } from "../api/client";
import { EmptyState } from "../components/EmptyState";
import { ProductVisual } from "../components/ProductVisual";
import { computePersonalizedPrice, extractAvailableBanks } from "../utils/offerPricing";

export function PriceComparisonPage() {
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const isManager = Boolean(getAuthToken());
  const initialProductId = searchParams.get("product_id") || "";

  const [selectedProductId, setSelectedProductId] = useState<string>(initialProductId);
  const [selectedVariantId, setSelectedVariantId] = useState<string>("");
  const [marketplaceFilter, setMarketplaceFilter] = useState<string>("");
  const [includeCoupons, setIncludeCoupons] = useState<boolean>(true);
  const [selectedBanks, setSelectedBanks] = useState<string[]>([]);
  const [targetPrice, setTargetPrice] = useState<string>("");
  const [trackMessage, setTrackMessage] = useState<string | null>(null);

  const { data: products, isLoading: productsLoading } = useQuery({
    queryKey: ["products-price-list"],
    queryFn: () => apiFetch<{ items: any[] }>("/products"),
  });

  const defaultProduct =
    products?.items?.find((p: any) => p.marketplaces && p.marketplaces.length > 0) ||
    products?.items?.[0];
  const activeProductId = selectedProductId || (defaultProduct?.id ? String(defaultProduct.id) : "");

  const { data: productDetail } = useQuery({
    queryKey: ["product-variants", activeProductId],
    queryFn: () => apiFetch<any>(`/products/${activeProductId}`),
    enabled: Boolean(activeProductId),
  });

  const { data: comparison } = useQuery({
    queryKey: ["price-comparison", activeProductId, selectedVariantId],
    queryFn: () =>
      apiFetch<any>(
        `/products/${activeProductId}/price-comparison${selectedVariantId ? `?variant_id=${selectedVariantId}` : ""}`
      ),
    enabled: Boolean(activeProductId),
  });

  const { data: tracked } = useQuery({
    queryKey: ["tracked-products"],
    queryFn: () => apiFetch<{ items: any[] }>("/tracked-products"),
  });

  const availableBanks = useMemo(
    () => extractAvailableBanks(comparison?.offers || []),
    [comparison]
  );

  const filteredOffers = useMemo(() => {
    const offers = (comparison?.offers || []).map((o: any) => ({
      ...o,
      personalized: computePersonalizedPrice(o, { includeCoupons, selectedBanks }),
    }));
    const scoped = marketplaceFilter
      ? offers.filter((o: any) => o.marketplace === marketplaceFilter)
      : offers;
    return scoped.sort((a: any, b: any) => a.personalized.price - b.personalized.price);
  }, [comparison, marketplaceFilter, includeCoupons, selectedBanks]);

  const personalizedLowest = filteredOffers.length ? filteredOffers[0].personalized.price : null;

  const handleTrackProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProductId) return;
    await apiFetch("/tracked-products", {
      method: "POST",
      body: JSON.stringify({
        product_id: Number(activeProductId),
        target_price: targetPrice ? Number(targetPrice) : null,
      }),
    });
    setTrackMessage("Product saved to your price-alert watchlist.");
    setTargetPrice("");
    queryClient.invalidateQueries({ queryKey: ["tracked-products"] });
  };

  const handleUntrack = async (productId: number) => {
    await apiFetch(`/tracked-products/${productId}`, { method: "DELETE" });
    queryClient.invalidateQueries({ queryKey: ["tracked-products"] });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#20252D]">Cross-Platform Price Comparison</h1>
        <p className="text-sm text-[#697586] mt-0.5">
          Compare verified seller offers, shipping, applicable discounts, and effective purchase prices across marketplaces
        </p>
      </div>

      {productsLoading ? (
        <div className="surface-panel p-6 text-sm text-[#697586]">Loading store offers...</div>
      ) : !products?.items?.length ? (
        <EmptyState
          icon={GitCompare}
          title="No Product Offers Available"
          description="No verified store offers are loaded yet."
          actionLabel={isManager ? "Open Data Sources" : undefined}
          actionTo={isManager ? "/data-sources" : undefined}
        />
      ) : (
        <>
          {/* Product + Variant Selection & Price Watch */}
          <div className="surface-panel p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 text-sm items-end">
            <div className="lg:col-span-4">
              <label className="block font-semibold text-[#20252D] mb-1.5">Product</label>
              <select
                value={activeProductId}
                onChange={(e) => {
                  setSelectedProductId(e.target.value);
                  setSelectedVariantId("");
                  setMarketplaceFilter("");
                }}
                className="w-full px-3.5 py-2.5 border border-[#E4E7EC] rounded bg-white"
              >
                {products.items.map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.canonical_name} ({p.brand})
                  </option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-3">
              <label className="block font-semibold text-[#20252D] mb-1.5">Exact Variant</label>
              <select
                value={selectedVariantId}
                onChange={(e) => setSelectedVariantId(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-[#E4E7EC] rounded bg-white"
              >
                <option value="">All Variants</option>
                {(productDetail?.variants || []).map((v: any) => (
                  <option key={v.id} value={v.id}>
                    {v.variant_name}
                  </option>
                ))}
              </select>
            </div>
            <form onSubmit={handleTrackProduct} className="lg:col-span-5 flex items-end gap-2">
              <div className="flex-1">
                <label className="block font-semibold text-[#20252D] mb-1.5">Set Target Price Alert</label>
                <input
                  type="number"
                  step="0.01"
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(e.target.value)}
                  placeholder="Optional target price"
                  className="w-full px-3.5 py-2.5 border border-[#E4E7EC] rounded"
                />
              </div>
              <button
                type="submit"
                className="btn-primary px-4 py-2.5 inline-flex items-center gap-1.5 shrink-0"
              >
                <BellRing className="w-4 h-4" /> Save & Alert
              </button>
            </form>
          </div>

          {trackMessage && (
            <div className="text-xs text-[#198754] bg-[#198754]/10 border border-[#198754]/25 px-3 py-2 rounded">
              {trackMessage}
            </div>
          )}

          {comparison && (
            <>
              {/* Product Summary + Price Strip */}
              <div className="surface-panel p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <ProductVisual
                    imageUrl={productDetail?.product?.image_url}
                    name={comparison.product.canonical_name}
                    brand={comparison.product.brand}
                    category={productDetail?.product?.category}
                    className="w-16 h-16 shrink-0"
                  />
                  <div>
                    <Link
                      to={`/products/${comparison.product.id}`}
                      className="text-base font-bold text-[#20252D] hover:text-[#2457D6]"
                    >
                      {comparison.product.canonical_name}
                    </Link>
                    <div className="text-xs text-[#697586]">
                      {comparison.product.brand} · {comparison.summary.offer_count} verified offer(s)
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs border-t lg:border-t-0 lg:border-l border-[#E4E7EC] pt-3 lg:pt-0 lg:pl-6">
                  <div>
                    <div className="text-[#697586]">Lowest Verified</div>
                    <div className="text-sm font-bold text-[#198754]">
                      {comparison.summary.lowest_effective_price != null
                        ? `${comparison.offers[0]?.currency || "INR"} ${comparison.summary.lowest_effective_price.toLocaleString()}`
                        : "N/A"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#697586]">Median Price</div>
                    <div className="text-sm font-bold text-[#20252D]">
                      {comparison.summary.median_effective_price != null
                        ? `${comparison.offers[0]?.currency || "INR"} ${comparison.summary.median_effective_price.toLocaleString()}`
                        : "N/A"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#697586]">Highest Offer</div>
                    <div className="text-sm font-bold text-[#20252D]">
                      {comparison.summary.highest_effective_price != null
                        ? `${comparison.offers[0]?.currency || "INR"} ${comparison.summary.highest_effective_price.toLocaleString()}`
                        : "N/A"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#697586]">Price Difference</div>
                    <div className="text-sm font-bold text-[#2457D6]">
                      {comparison.offers[0]?.currency || "INR"} {comparison.summary.price_spread.toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>

              {/* Buy Now vs Wait Price Timing Signal */}
              {productDetail?.insights?.price_signal &&
                productDetail.insights.price_signal.status !== "unavailable" && (
                  <div
                    className={`px-4 py-3 rounded border text-sm ${
                      productDetail.insights.price_signal.status === "buy_now"
                        ? "bg-[#198754]/10 border-[#198754]/25 text-[#198754]"
                        : productDetail.insights.price_signal.status === "wait"
                          ? "bg-[#E99A20]/10 border-[#E99A20]/30 text-[#B8740B]"
                          : "bg-white border-[#E4E7EC] text-[#697586]"
                    }`}
                  >
                    <strong>{productDetail.insights.price_signal.label}:</strong>{" "}
                    {productDetail.insights.price_signal.detail}
                  </div>
                )}

              {/* Marketplace Filter Chips + My Real Price Toggles + Offers Table */}
              <div className="surface-panel p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[#20252D]">Marketplace Offer Comparison</h2>
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setMarketplaceFilter("")}
                      className={`px-3 py-1.5 rounded border ${
                        marketplaceFilter === "" ? "bg-[#20252D] text-white border-[#20252D]" : "bg-white border-[#E4E7EC]"
                      }`}
                    >
                      All ({comparison.offers.length})
                    </button>
                    {Array.from(new Set<string>(comparison.offers.map((o: any) => o.marketplace))).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMarketplaceFilter(m)}
                        className={`px-3 py-1.5 rounded border ${
                          marketplaceFilter === m ? "bg-[#2457D6] text-white border-[#2457D6]" : "bg-white border-[#E4E7EC]"
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                {/* My Real Price Eligibility Toggles */}
                <div className="p-3 bg-[#F5F6F8] border border-[#E4E7EC] rounded flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-[#20252D]">My Real Price (Apply eligible offers):</span>
                  <button
                    type="button"
                    onClick={() => setIncludeCoupons((v) => !v)}
                    className={`px-2.5 py-1 rounded border font-medium ${
                      includeCoupons ? "bg-[#2457D6] text-white border-[#2457D6]" : "bg-white text-[#20252D] border-[#E4E7EC]"
                    }`}
                  >
                    Public Coupons
                  </button>
                  {availableBanks.map((bank) => {
                    const active = selectedBanks.includes(bank);
                    return (
                      <button
                        key={bank}
                        type="button"
                        onClick={() =>
                          setSelectedBanks((cur) =>
                            cur.includes(bank) ? cur.filter((b) => b !== bank) : [...cur, bank]
                          )
                        }
                        className={`px-2.5 py-1 rounded border font-medium ${
                          active ? "bg-[#2457D6] text-white border-[#2457D6]" : "bg-white text-[#20252D] border-[#E4E7EC]"
                        }`}
                      >
                        {bank} Card Offer
                      </button>
                    );
                  })}
                </div>

                {filteredOffers.length === 0 ? (
                  <p className="text-xs text-[#697586]">No offers available for the selected variant/marketplace.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-[#E4E7EC] text-[#697586]">
                          <th className="py-2 pr-3">Marketplace</th>
                          <th className="py-2 px-2">Variant</th>
                          <th className="py-2 px-2">Seller</th>
                          <th className="py-2 px-2">MRP</th>
                          <th className="py-2 px-2">Selling Price</th>
                          <th className="py-2 px-2">Shipping</th>
                          <th className="py-2 px-2">Discount</th>
                          <th className="py-2 px-2">Your Price</th>
                          <th className="py-2 px-2">Availability</th>
                          <th className="py-2 pl-2">Verified At</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E4E7EC]">
                        {filteredOffers.map((o: any) => {
                          const eff = o.personalized.price;
                          const isLowest = personalizedLowest != null && eff === personalizedLowest;
                          const listingMeta = (productDetail?.listings || []).find((l: any) => l.id === o.listing_id);
                          return (
                            <tr key={o.listing_id} className="hover:bg-[#F5F6F8]">
                              <td className="py-2.5 pr-3 font-semibold text-[#20252D]">
                                <div className="flex items-center gap-1.5">
                                  <span>{o.marketplace}</span>
                                  {listingMeta?.product_url && (
                                    <a href={listingMeta.product_url} target="_blank" rel="noreferrer" className="text-[#2457D6]">
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5 px-2">{o.variant}</td>
                              <td className="py-2.5 px-2 text-[#697586]">{o.seller}</td>
                              <td className="py-2.5 px-2 text-[#697586]">{o.mrp.toLocaleString()}</td>
                              <td className="py-2.5 px-2">{o.current_price.toLocaleString()}</td>
                              <td className="py-2.5 px-2">{o.shipping === 0 ? "Free" : o.shipping}</td>
                              <td className="py-2.5 px-2 text-[#198754]">
                                {o.discount_pct}%
                                {o.personalized.appliedLabel && (
                                  <div className="text-[10px] text-[#2457D6]">{o.personalized.appliedLabel}</div>
                                )}
                              </td>
                              <td className="py-2.5 px-2 font-bold text-[#2457D6]">
                                {o.currency} {eff.toLocaleString()}
                                {isLowest && (
                                  <span className="ml-1.5 px-1.5 py-0.5 text-[10px] bg-[#198754] text-white rounded">
                                    Lowest
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-2 capitalize">{o.availability.replace(/_/g, " ")}</td>
                              <td className="py-2.5 pl-2 text-[#697586]">
                                {new Date(o.last_updated).toLocaleString()}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Genuine Price History (Only when >= 2 timestamped points exist) */}
              <div className="surface-panel p-4 space-y-2">
                <h2 className="text-sm font-bold text-[#20252D]">Observed Price History</h2>
                {comparison.price_history.length < 2 ? (
                  <p className="text-xs text-[#697586]">
                    Price history chart is not yet available (requires multiple timestamped observations over time).
                  </p>
                ) : (
                  <div className="h-52">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={comparison.price_history}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" vertical={false} />
                        <XAxis
                          dataKey="observed_at"
                          tickFormatter={(v) => new Date(v).toLocaleDateString()}
                          tick={{ fontSize: 10, fill: "#697586" }}
                        />
                        <YAxis tick={{ fontSize: 10, fill: "#697586" }} />
                        <Tooltip />
                        <Line type="monotone" dataKey="effective_price" stroke="#2457D6" strokeWidth={2} isAnimationActive={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Saved Watchlist */}
          <div className="surface-panel p-4">
            <h2 className="text-sm font-bold text-[#20252D] mb-2 inline-flex items-center gap-1.5">
              <Bookmark className="w-4 h-4 text-[#2457D6]" /> Saved Products & Price Alerts
            </h2>
            {!tracked?.items?.length ? (
              <p className="text-xs text-[#697586]">No saved products yet. Use Save & Alert above to track a product.</p>
            ) : (
              <div className="divide-y divide-[#E4E7EC] text-xs">
                {tracked.items.map((t: any) => (
                  <div key={t.id} className="py-2 flex items-center justify-between">
                    <div>
                      <span className="font-semibold text-[#20252D]">{t.product_name}</span> ({t.brand}) — Target:{" "}
                      <span className="font-medium">{t.target_price ?? "Any price change"}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUntrack(t.product_id)}
                      className="text-[#D94343] hover:underline inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
