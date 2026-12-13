import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { BellRing, GitCompare, Trash2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch } from "../api/client";
import { EmptyState } from "../components/EmptyState";

export function PriceComparisonPage() {
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const initialProductId = searchParams.get("product_id") || "";

  const [selectedProductId, setSelectedProductId] = useState<string>(initialProductId);
  const [selectedVariantId, setSelectedVariantId] = useState<string>("");
  const [targetPrice, setTargetPrice] = useState<string>("");
  const [trackMessage, setTrackMessage] = useState<string | null>(null);

  const { data: products } = useQuery({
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
    setTrackMessage("Product added to price watch list.");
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
        <h1 className="text-xl font-bold text-[#0F172A]">Cross-Platform Price Comparison</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Compare verified variant offers, shipping-adjusted effective prices, and tracked price targets
        </p>
      </div>

      {!products?.items?.length ? (
        <EmptyState
          icon={GitCompare}
          title="No Product Offers Available"
          description="Import an authorized marketplace catalog CSV in Data Sources to compare verified cross-platform prices."
          actionLabel="Open Data Sources"
          actionTo="/data-sources"
        />
      ) : (
        <>
          {/* Product & Variant Selector */}
          <div className="card-surface p-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Select Product</label>
              <select
                value={activeProductId}
                onChange={(e) => {
                  setSelectedProductId(e.target.value);
                  setSelectedVariantId("");
                }}
                className="w-full px-3 py-1.5 border border-slate-200 rounded-md bg-white"
              >
                {products.items.map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.canonical_name} ({p.brand})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Confirm Exact Variant</label>
              <select
                value={selectedVariantId}
                onChange={(e) => setSelectedVariantId(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-200 rounded-md bg-white"
              >
                <option value="">All Variants</option>
                {(productDetail?.variants || []).map((v: any) => (
                  <option key={v.id} value={v.id}>
                    {v.variant_name}
                  </option>
                ))}
              </select>
            </div>
            <form onSubmit={handleTrackProduct} className="flex items-end gap-2">
              <div className="flex-1">
                <label className="block font-medium text-slate-700 mb-1">Target Price Alert</label>
                <input
                  type="number"
                  step="0.01"
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(e.target.value)}
                  placeholder="Optional target"
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-md"
                />
              </div>
              <button
                type="submit"
                className="px-3 py-1.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold rounded-md inline-flex items-center gap-1"
              >
                <BellRing className="w-3.5 h-3.5" /> Track
              </button>
            </form>
          </div>

          {trackMessage && <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded">{trackMessage}</div>}

          {comparison && (
            <>
              {/* Price Summary Metrics */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="card-surface p-4">
                  <div className="text-xs text-slate-500">Lowest Verified Offer</div>
                  <div className="text-lg font-bold text-emerald-700 mt-1">
                    {comparison.summary.lowest_effective_price !== null
                      ? `${comparison.offers[0]?.currency || "INR"} ${comparison.summary.lowest_effective_price.toLocaleString()}`
                      : "N/A"}
                  </div>
                </div>
                <div className="card-surface p-4">
                  <div className="text-xs text-slate-500">Highest Offer</div>
                  <div className="text-lg font-bold text-slate-900 mt-1">
                    {comparison.summary.highest_effective_price !== null
                      ? `${comparison.offers[0]?.currency || "INR"} ${comparison.summary.highest_effective_price.toLocaleString()}`
                      : "N/A"}
                  </div>
                </div>
                <div className="card-surface p-4">
                  <div className="text-xs text-slate-500">Median Effective Price</div>
                  <div className="text-lg font-bold text-slate-900 mt-1">
                    {comparison.summary.median_effective_price !== null
                      ? `${comparison.offers[0]?.currency || "INR"} ${comparison.summary.median_effective_price.toLocaleString()}`
                      : "N/A"}
                  </div>
                </div>
                <div className="card-surface p-4">
                  <div className="text-xs text-slate-500">Cross-Platform Spread</div>
                  <div className="text-lg font-bold text-[#2563EB] mt-1">
                    {comparison.offers[0]?.currency || "INR"} {comparison.summary.price_spread.toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Comparison Chart + Offers Table */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="card-surface p-4 lg:col-span-4">
                  <h2 className="text-sm font-semibold text-slate-900 mb-3">Effective Price by Marketplace</h2>
                  {comparison.offers.length === 0 ? (
                    <p className="text-xs text-slate-500">No offers recorded for this variant.</p>
                  ) : (
                    <div className="h-56">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={comparison.offers}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="marketplace" tick={{ fontSize: 10 }} />
                          <YAxis tick={{ fontSize: 10 }} />
                          <Tooltip />
                          <Bar dataKey="effective_price" name="Effective Price" fill="#2563EB" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                <div className="card-surface p-4 lg:col-span-8">
                  <h2 className="text-sm font-semibold text-slate-900 mb-3">Verified Marketplace Offers</h2>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2 pr-3">Marketplace</th>
                          <th className="py-2 px-2">Variant</th>
                          <th className="py-2 px-2">Seller</th>
                          <th className="py-2 px-2">MRP</th>
                          <th className="py-2 px-2">Price</th>
                          <th className="py-2 px-2">Discount</th>
                          <th className="py-2 px-2">Shipping</th>
                          <th className="py-2 px-2">Effective</th>
                          <th className="py-2 px-2">Trust</th>
                          <th className="py-2 pl-2">Observed</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {comparison.offers.map((o: any) => (
                          <tr key={o.listing_id} className="hover:bg-slate-50">
                            <td className="py-2 pr-3 font-semibold text-slate-900">{o.marketplace}</td>
                            <td className="py-2 px-2">{o.variant}</td>
                            <td className="py-2 px-2 text-slate-600">{o.seller}</td>
                            <td className="py-2 px-2 text-slate-500">{o.mrp.toLocaleString()}</td>
                            <td className="py-2 px-2">{o.current_price.toLocaleString()}</td>
                            <td className="py-2 px-2 text-emerald-700">{o.discount_pct}%</td>
                            <td className="py-2 px-2">{o.shipping}</td>
                            <td className="py-2 px-2 font-bold text-[#2563EB]">
                              {o.currency} {o.effective_price.toLocaleString()}
                            </td>
                            <td className="py-2 px-2">{o.trust_score !== null ? `${o.trust_score}/100` : "N/A"}</td>
                            <td className="py-2 pl-2 text-slate-500">{new Date(o.last_updated).toLocaleDateString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Tracked Products */}
          <div className="card-surface p-4">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">Tracked Products</h2>
            {!tracked?.items?.length ? (
              <p className="text-xs text-slate-500">No products currently tracked. Set a target price above to monitor updates.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {tracked.items.map((t: any) => (
                  <div key={t.id} className="py-2 flex items-center justify-between">
                    <div>
                      <span className="font-semibold text-slate-800">{t.product_name}</span> ({t.brand}) — Target:{" "}
                      <span className="font-medium">{t.target_price ?? "Any price change"}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUntrack(t.product_id)}
                      className="text-red-600 hover:underline inline-flex items-center gap-1"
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
