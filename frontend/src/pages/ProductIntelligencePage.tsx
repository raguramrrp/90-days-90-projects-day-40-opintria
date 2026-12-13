import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { GitMerge, PackageSearch, Plus, ShieldCheck, Star } from "lucide-react";
import { apiFetch } from "../api/client";
import { EmptyState } from "../components/EmptyState";
import { ProductVisual } from "../components/ProductVisual";

export function ProductIntelligencePage() {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [category, setCategory] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  const [newName, setNewName] = useState("");
  const [newBrand, setNewBrand] = useState("");
  const [newModel, setNewModel] = useState("");
  const [newCategory, setNewCategory] = useState("Electronics");
  const [newGtin, setNewGtin] = useState("");
  const [newVariant, setNewVariant] = useState("");

  const [matchTitle, setMatchTitle] = useState("");
  const [matchBrand, setMatchBrand] = useState("");
  const [matchModel, setMatchModel] = useState("");
  const [matchGtin, setMatchGtin] = useState("");
  const [matchResults, setMatchResults] = useState<any[] | null>(null);

  const params = new URLSearchParams();
  if (search) params.set("search", search);
  if (category) params.set("category", category);

  const { data, isLoading } = useQuery({
    queryKey: ["products", search, category],
    queryFn: () => apiFetch<{ total: number; items: any[] }>(`/products?${params.toString()}`),
  });

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/products", {
      method: "POST",
      body: JSON.stringify({
        canonical_name: newName,
        brand: newBrand,
        model: newModel || null,
        category: newCategory,
        gtin: newGtin || null,
        variant_name: newVariant || null,
      }),
    });
    setNewName("");
    setNewBrand("");
    setNewModel("");
    setNewGtin("");
    setNewVariant("");
    setShowCreate(false);
    queryClient.invalidateQueries({ queryKey: ["products"] });
  };

  const handleMatchTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch<{ matches: any[] }>("/products/match", {
      method: "POST",
      body: JSON.stringify({
        candidate: {
          title: matchTitle,
          brand: matchBrand || null,
          model: matchModel || null,
          gtin: matchGtin || null,
        },
      }),
    });
    setMatchResults(res.matches);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#20252D]">Product Catalog & Identity Resolution</h1>
          <p className="text-xs text-[#697586] mt-0.5">
            Browse verified products, disambiguate variants, and inspect cross-platform trust
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="btn-primary px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Register Product
        </button>
      </div>

      {showCreate && (
        <form onSubmit={handleCreateProduct} className="surface-panel p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <input
            required
            placeholder="Canonical Product Name *"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="px-3 py-1.5 border border-[#E4E7EC] rounded"
          />
          <input
            required
            placeholder="Brand *"
            value={newBrand}
            onChange={(e) => setNewBrand(e.target.value)}
            className="px-3 py-1.5 border border-[#E4E7EC] rounded"
          />
          <input
            placeholder="Model Number"
            value={newModel}
            onChange={(e) => setNewModel(e.target.value)}
            className="px-3 py-1.5 border border-[#E4E7EC] rounded"
          />
          <input
            required
            placeholder="Category *"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            className="px-3 py-1.5 border border-[#E4E7EC] rounded"
          />
          <input
            placeholder="GTIN / UPC / EAN"
            value={newGtin}
            onChange={(e) => setNewGtin(e.target.value)}
            className="px-3 py-1.5 border border-[#E4E7EC] rounded"
          />
          <input
            placeholder="Variant (e.g. 128 GB Black)"
            value={newVariant}
            onChange={(e) => setNewVariant(e.target.value)}
            className="px-3 py-1.5 border border-[#E4E7EC] rounded"
          />
          <div className="sm:col-span-3 flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="btn-outline px-3 py-1.5">
              Cancel
            </button>
            <button type="submit" className="btn-primary px-4 py-1.5">
              Save Product
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div className="surface-panel p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by product name, brand, model, or GTIN/EAN..."
          className="sm:col-span-2 px-3 py-1.5 border border-[#E4E7EC] rounded"
        />
        <input
          type="text"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="Filter by category..."
          className="px-3 py-1.5 border border-[#E4E7EC] rounded"
        />
      </div>

      {/* Product Identity & Variant Matcher */}
      <div className="surface-panel p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[#20252D]">
          <GitMerge className="w-4 h-4 text-[#2457D6]" />
          Product Identity & Variant Matcher
        </div>
        <form onSubmit={handleMatchTest} className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
          <input
            required
            placeholder="Listing title (e.g. Galaxy S24 256 GB)"
            value={matchTitle}
            onChange={(e) => setMatchTitle(e.target.value)}
            className="sm:col-span-2 px-3 py-1.5 border border-[#E4E7EC] rounded"
          />
          <input
            placeholder="Brand"
            value={matchBrand}
            onChange={(e) => setMatchBrand(e.target.value)}
            className="px-3 py-1.5 border border-[#E4E7EC] rounded"
          />
          <input
            placeholder="Model or GTIN"
            value={matchModel || matchGtin}
            onChange={(e) => {
              const v = e.target.value;
              if (/^\d{8,14}$/.test(v.trim())) {
                setMatchGtin(v);
                setMatchModel("");
              } else {
                setMatchModel(v);
                setMatchGtin("");
              }
            }}
            className="px-3 py-1.5 border border-[#E4E7EC] rounded"
          />
          <button type="submit" className="btn-primary px-3 py-1.5">
            Verify Match
          </button>
        </form>
        {matchResults !== null && (
          <div className="text-xs border-t border-[#E4E7EC] pt-2">
            {matchResults.length === 0 ? (
              <span className="text-[#697586]">No matching products found in catalog.</span>
            ) : (
              <div className="space-y-1.5">
                {matchResults.map((m, idx) => (
                  <div key={idx} className="p-2 bg-[#F5F6F8] rounded border border-[#E4E7EC] flex flex-wrap justify-between gap-2">
                    <div>
                      <strong>{m.canonical_name}</strong> ({m.variant_name}) —{" "}
                      <span
                        className={
                          m.match_status === "verified"
                            ? "text-[#198754] font-semibold"
                            : m.match_status === "variant_mismatch"
                              ? "text-[#D94343] font-semibold"
                              : "text-[#B8740B] font-semibold"
                        }
                      >
                        {m.match_status}
                      </span>{" "}
                      ({Math.round(m.match_confidence * 100)}% confidence)
                    </div>
                    <div className="text-[#697586]">{m.evidence.join(" | ")}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="surface-panel p-6 text-xs text-[#697586]">Loading products...</div>
      ) : !data?.items?.length ? (
        <EmptyState
          icon={PackageSearch}
          title="No Products Registered Yet"
          description="Import an authorized marketplace catalog CSV in Data Sources, or register a product above."
          actionLabel="Go to Data Sources"
          actionTo="/data-sources"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {data.items.map((p: any) => (
            <div key={p.id} className="surface-panel p-4 flex flex-col justify-between space-y-3">
              <div className="flex gap-3">
                <ProductVisual
                  imageUrl={p.image_url}
                  name={p.canonical_name}
                  brand={p.brand}
                  category={p.category}
                  className="w-24 h-24 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold text-[#2457D6] uppercase">{p.brand} · {p.category}</div>
                  <Link to={`/products/${p.id}`} className="text-sm font-bold text-[#20252D] hover:text-[#2457D6] line-clamp-2">
                    {p.canonical_name}
                  </Link>
                  <div className="mt-1 flex items-center gap-2 text-xs">
                    {p.rating != null && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-[#198754] text-white rounded text-[11px] font-bold">
                        {p.rating} <Star className="w-3 h-3 fill-white" />
                      </span>
                    )}
                    <span className="text-[#697586]">{p.review_count} review(s)</span>
                  </div>
                  {p.latest_verified_price != null && (
                    <div className="mt-1 text-sm font-bold text-[#20252D]">
                      {p.currency} {p.latest_verified_price.toLocaleString()}
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-2.5 border-t border-[#E4E7EC] flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1 text-[#697586]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#2457D6]" />
                  {p.trust_score != null ? `Trust ${p.trust_score}/100` : "No reviews"}
                </span>
                <div className="flex gap-2">
                  <Link to={`/price-comparison?product_id=${p.id}`} className="btn-outline px-2.5 py-1">
                    Compare
                  </Link>
                  <Link to={`/products/${p.id}`} className="btn-primary px-2.5 py-1">
                    Inspect
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
