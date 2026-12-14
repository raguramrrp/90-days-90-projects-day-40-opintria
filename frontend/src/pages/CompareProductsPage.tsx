import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Download,
  GitCompare,
  Star,
  Truck,
  X,
} from "lucide-react";
import { apiFetch, downloadFile } from "../api/client";
import { EmptyState } from "../components/EmptyState";
import { ProductVisual } from "../components/ProductVisual";
import { setCompareIds, useCompareIds } from "../utils/compareCart";

export function CompareProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const storedIds = useCompareIds();

  const initialFromUrl = (searchParams.get("ids") || "")
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);

  const [selectedIds, setSelectedIds] = useState<number[]>(
    initialFromUrl.length > 0 ? initialFromUrl : storedIds
  );

  const { data: productsData, isLoading: productsLoading } = useQuery({
    queryKey: ["compare-catalog-options"],
    queryFn: () => apiFetch<{ items: any[] }>("/products"),
  });

  const catalog = (productsData?.items || []).filter(
    (p) => !(p.brand === "Unspecified" && (p.marketplaces || []).length === 0)
  );

  // Auto-default to 2 popular products if nothing is selected yet
  useEffect(() => {
    if (selectedIds.length === 0 && catalog.length >= 2) {
      const defaults = [catalog[0].id, catalog[1].id];
      setSelectedIds(defaults);
      setCompareIds(defaults);
    }
  }, [catalog, selectedIds.length]);

  const updateSlot = (slotIdx: number, nextIdStr: string) => {
    const nextId = Number(nextIdStr);
    const next = [...selectedIds];
    if (!nextId) {
      next.splice(slotIdx, 1);
    } else {
      next[slotIdx] = nextId;
    }
    const deduped = Array.from(new Set(next.filter((x) => x > 0))).slice(0, 3);
    setSelectedIds(deduped);
    setCompareIds(deduped);
    if (deduped.length) {
      setSearchParams({ ids: deduped.join(",") }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const queryIds = selectedIds.join(",");
  const { data: compareData, isLoading } = useQuery({
    queryKey: ["side-by-side-compare", queryIds],
    queryFn: () => apiFetch<any>(`/products/compare?ids=${encodeURIComponent(queryIds)}`),
    enabled: selectedIds.length >= 1,
  });

  const comparedProducts: any[] = compareData?.products || [];
  const winners = compareData?.winners || {};

  // Gather union of specification keys across compared products
  const specKeys = Array.from(
    new Set(comparedProducts.flatMap((p) => Object.keys(p.specifications || {})))
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#20252D]">Compare Products Side-by-Side</h1>
          <p className="text-sm text-[#697586] mt-0.5">
            Compare verified buyer ratings, best store prices, and real pros & cons across competing products
          </p>
        </div>
        {selectedIds.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setSelectedIds([]);
              setCompareIds([]);
              setSearchParams({}, { replace: true });
            }}
            className="btn-outline px-3.5 py-2 text-sm inline-flex items-center gap-1.5"
          >
            <X className="w-4 h-4" /> Clear Selection
          </button>
        )}
      </div>

      {/* Product Selector Bar (up to 3 slots) */}
      <div className="surface-panel p-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
        {[0, 1, 2].map((slot) => (
          <div key={slot}>
            <label className="block font-semibold text-[#20252D] mb-1.5">
              {slot === 2 ? "Product 3 (Optional)" : `Product ${slot + 1}`}
            </label>
            <select
              value={selectedIds[slot] || ""}
              onChange={(e) => updateSlot(slot, e.target.value)}
              className="w-full px-3.5 py-2.5 border border-[#E4E7EC] rounded bg-white"
            >
              <option value="">{slot === 2 ? "— Optional 3rd product —" : "Select a product..."}</option>
              {catalog.map((p: any) => (
                <option key={p.id} value={p.id}>
                  {p.canonical_name} ({p.brand})
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>

      {productsLoading ? (
        <div className="surface-panel p-6 text-sm text-[#697586]">Loading product comparison options...</div>
      ) : !catalog.length ? (
        <EmptyState
          icon={GitCompare}
          title="No Products to Compare"
          description="Search or add products first to compare them side-by-side."
          actionLabel="Go to Discover"
          actionTo="/dashboard"
        />
      ) : isLoading ? (
        <div className="surface-panel p-6 text-sm text-[#697586]">Loading product comparison...</div>
      ) : comparedProducts.length === 0 ? (
        <EmptyState
          icon={GitCompare}
          title="Select Products Above"
          description="Choose at least two products to compare their verified buyer ratings, prices, and customer feedback."
          actionLabel="Browse Products"
          actionTo="/dashboard"
        />
      ) : (
        <div className="surface-panel overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F5F6F8]">
                <th className="p-4 w-48 font-semibold text-[#697586] align-top">Feature / Metric</th>
                {comparedProducts.map((p) => (
                  <th key={p.id} className="p-4 min-w-[260px] align-top border-l border-[#E4E7EC] bg-white">
                    <Link to={`/products/${p.id}`} className="block">
                      <ProductVisual
                        imageUrl={p.image_url}
                        name={p.canonical_name}
                        brand={p.brand}
                        category={p.category}
                        className="h-36 mb-3"
                      />
                    </Link>
                    <div className="text-xs font-semibold text-[#2457D6] uppercase">{p.brand}</div>
                    <Link to={`/products/${p.id}`} className="text-base font-bold text-[#20252D] hover:text-[#2457D6]">
                      {p.canonical_name}
                    </Link>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {winners.best_price_product_id === p.id && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold bg-[#198754]/10 text-[#198754] border border-[#198754]/25 rounded">
                          <Award className="w-3.5 h-3.5" /> Best Price
                        </span>
                      )}
                      {winners.highest_rated_product_id === p.id && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold bg-[#2457D6]/10 text-[#2457D6] border border-[#2457D6]/25 rounded">
                          <Star className="w-3.5 h-3.5" /> Highest Verified Rating
                        </span>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              <tr>
                <td className="p-4 font-semibold text-[#20252D] bg-[#F5F6F8]/50">Best Verified Price</td>
                {comparedProducts.map((p) => (
                  <td key={p.id} className="p-4 border-l border-[#E4E7EC]">
                    {p.lowest_price != null ? (
                      <div>
                        <div className="text-lg font-bold text-[#20252D]">
                          {p.currency} {p.lowest_price.toLocaleString()}
                        </div>
                        <div className="text-xs text-[#697586]">
                          Lowest at {p.best_marketplace} ({p.marketplace_count} stores tracked)
                        </div>
                      </div>
                    ) : (
                      <span className="text-[#697586]">Price unavailable</span>
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="p-4 font-semibold text-[#20252D] bg-[#F5F6F8]/50">Verified Buyer Rating</td>
                {comparedProducts.map((p) => (
                  <td key={p.id} className="p-4 border-l border-[#E4E7EC]">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#198754] text-white font-bold">
                        {p.verified_adjusted_rating ?? p.raw_rating ?? "—"} <Star className="w-3.5 h-3.5 fill-white" />
                      </span>
                      {p.raw_rating != null && p.verified_adjusted_rating != null && p.raw_rating !== p.verified_adjusted_rating && (
                        <span className="text-xs text-[#697586]">Raw rating: {p.raw_rating}★</span>
                      )}
                    </div>
                    <div className="text-xs text-[#697586] mt-1">
                      {p.review_count} analyzed review(s)
                      {p.verified_purchase_pct != null ? ` · ${p.verified_purchase_pct}% verified buyers` : ""}
                    </div>
                    {p.trust_notice && (
                      <div className="mt-2 p-2 bg-[#E99A20]/10 border border-[#E99A20]/30 rounded text-xs text-[#20252D] flex items-start gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-[#E99A20] shrink-0 mt-0.5" />
                        <span>{p.trust_notice}</span>
                      </div>
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="p-4 font-semibold text-[#20252D] bg-[#F5F6F8]/50">What Buyers Praise</td>
                {comparedProducts.map((p) => (
                  <td key={p.id} className="p-4 border-l border-[#E4E7EC] align-top">
                    {!(p.verified_pros || []).length ? (
                      <span className="text-xs text-[#697586]">Not enough verified reviews yet.</span>
                    ) : (
                      <ul className="space-y-1.5 text-xs">
                        {p.verified_pros.map((pro: any) => (
                          <li key={pro.aspect} className="flex items-start gap-1.5 text-[#20252D]">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#198754] shrink-0 mt-0.5" />
                            <span>
                              <strong>{pro.aspect}</strong> ({pro.count} mentions)
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="p-4 font-semibold text-[#20252D] bg-[#F5F6F8]/50">Common Complaints</td>
                {comparedProducts.map((p) => (
                  <td key={p.id} className="p-4 border-l border-[#E4E7EC] align-top">
                    {!(p.product_cons || []).length && !(p.delivery_seller_cons || []).length ? (
                      <span className="text-xs text-[#198754]">No recurring complaints reported in stored reviews.</span>
                    ) : (
                      <div className="space-y-2 text-xs">
                        {(p.product_cons || []).map((con: any) => (
                          <div key={con.aspect} className="flex items-start gap-1.5 text-[#20252D]">
                            <AlertTriangle className="w-3.5 h-3.5 text-[#D94343] shrink-0 mt-0.5" />
                            <span>
                              <strong>{con.aspect}</strong> ({con.count} mentions)
                            </span>
                          </div>
                        ))}
                        {(p.delivery_seller_cons || []).map((d: any) => (
                          <div key={d.aspect} className="flex items-start gap-1.5 text-[#697586]">
                            <Truck className="w-3.5 h-3.5 text-[#E99A20] shrink-0 mt-0.5" />
                            <span>
                              Seller/Delivery: <strong>{d.aspect}</strong> ({d.count})
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                ))}
              </tr>

              {specKeys.map((key) => (
                <tr key={key}>
                  <td className="p-4 font-medium text-[#697586] capitalize bg-[#F5F6F8]/50">
                    {key.replace(/_/g, " ")}
                  </td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="p-4 border-l border-[#E4E7EC] text-[#20252D]">
                      {p.specifications?.[key] ? String(p.specifications[key]) : "—"}
                    </td>
                  ))}
                </tr>
              ))}

              <tr>
                <td className="p-4 font-semibold text-[#20252D] bg-[#F5F6F8]/50">Actions</td>
                {comparedProducts.map((p) => (
                  <td key={p.id} className="p-4 border-l border-[#E4E7EC]">
                    <div className="flex flex-wrap gap-2">
                      <Link to={`/products/${p.id}`} className="btn-primary px-3 py-2 text-xs">
                        Read Reviews
                      </Link>
                      <Link to={`/price-comparison?product_id=${p.id}`} className="btn-outline px-3 py-2 text-xs">
                        Store Prices
                      </Link>
                      <button
                        type="button"
                        onClick={() => downloadFile(`/products/${p.id}/buyer-brief.pdf`, `opintria_brief_${p.id}.pdf`)}
                        className="btn-outline px-3 py-2 text-xs inline-flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" /> Brief PDF
                      </button>
                    </div>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
