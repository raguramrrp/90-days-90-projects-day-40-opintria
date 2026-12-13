import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { GitMerge, PackageSearch, Plus } from "lucide-react";
import { apiFetch } from "../api/client";
import { EmptyState } from "../components/EmptyState";

export function ProductIntelligencePage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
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
          <h1 className="text-xl font-bold text-[#0F172A]">Product Intelligence</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Search verified products, inspect variant identity resolution, and compare cross-platform trust
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-md"
        >
          <Plus className="w-4 h-4" /> Register Product
        </button>
      </div>

      {showCreate && (
        <form onSubmit={handleCreateProduct} className="card-surface p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <input
            required
            placeholder="Canonical Product Name *"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="px-3 py-1.5 border border-slate-200 rounded-md"
          />
          <input
            required
            placeholder="Brand *"
            value={newBrand}
            onChange={(e) => setNewBrand(e.target.value)}
            className="px-3 py-1.5 border border-slate-200 rounded-md"
          />
          <input
            placeholder="Model Number"
            value={newModel}
            onChange={(e) => setNewModel(e.target.value)}
            className="px-3 py-1.5 border border-slate-200 rounded-md"
          />
          <input
            required
            placeholder="Category *"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            className="px-3 py-1.5 border border-slate-200 rounded-md"
          />
          <input
            placeholder="GTIN / UPC / EAN"
            value={newGtin}
            onChange={(e) => setNewGtin(e.target.value)}
            className="px-3 py-1.5 border border-slate-200 rounded-md"
          />
          <input
            placeholder="Variant (e.g. 128 GB Black)"
            value={newVariant}
            onChange={(e) => setNewVariant(e.target.value)}
            className="px-3 py-1.5 border border-slate-200 rounded-md"
          />
          <div className="sm:col-span-3 flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-1.5 border border-slate-200 rounded">
              Cancel
            </button>
            <button type="submit" className="px-4 py-1.5 bg-[#0B1E3D] text-white font-semibold rounded">
              Save Product
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div className="card-surface p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by product name, brand, model, or GTIN/EAN..."
          className="sm:col-span-2 px-3 py-1.5 border border-slate-200 rounded-md"
        />
        <input
          type="text"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="Filter by category..."
          className="px-3 py-1.5 border border-slate-200 rounded-md"
        />
      </div>

      {/* Product Identity Matcher */}
      <div className="card-surface p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
          <GitMerge className="w-4 h-4 text-[#2563EB]" />
          Product Identity & Variant Matcher
        </div>
        <form onSubmit={handleMatchTest} className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
          <input
            required
            placeholder="Listing title (e.g. Galaxy S24 256 GB)"
            value={matchTitle}
            onChange={(e) => setMatchTitle(e.target.value)}
            className="sm:col-span-2 px-3 py-1.5 border border-slate-200 rounded-md"
          />
          <input
            placeholder="Brand"
            value={matchBrand}
            onChange={(e) => setMatchBrand(e.target.value)}
            className="px-3 py-1.5 border border-slate-200 rounded-md"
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
            className="px-3 py-1.5 border border-slate-200 rounded-md"
          />
          <button type="submit" className="px-3 py-1.5 bg-[#0B1E3D] text-white font-semibold rounded-md">
            Verify Match
          </button>
        </form>
        {matchResults !== null && (
          <div className="text-xs border-t border-slate-100 pt-2">
            {matchResults.length === 0 ? (
              <span className="text-slate-500">No matching products found in catalog.</span>
            ) : (
              <div className="space-y-1.5">
                {matchResults.map((m, idx) => (
                  <div key={idx} className="p-2 bg-slate-50 rounded border border-slate-200 flex flex-wrap justify-between gap-2">
                    <div>
                      <strong>{m.canonical_name}</strong> ({m.variant_name}) —{" "}
                      <span
                        className={
                          m.match_status === "verified"
                            ? "text-emerald-700 font-semibold"
                            : m.match_status === "variant_mismatch"
                              ? "text-red-600 font-semibold"
                              : "text-amber-700 font-semibold"
                        }
                      >
                        {m.match_status}
                      </span>{" "}
                      ({Math.round(m.match_confidence * 100)}% confidence)
                    </div>
                    <div className="text-slate-500">{m.evidence.join(" | ")}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="card-surface p-6 text-xs text-slate-500">Loading products...</div>
      ) : !data?.items?.length ? (
        <EmptyState
          icon={PackageSearch}
          title="No Products Registered Yet"
          description="Import an authorized marketplace catalog CSV in Data Sources, or register a product above to begin cross-platform comparison."
          actionLabel="Go to Data Sources"
          actionTo="/data-sources"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {data.items.map((p: any) => (
            <div key={p.id} className="card-surface p-4 flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-medium text-[#2563EB] uppercase">{p.brand} · {p.category}</div>
                    <h3 className="text-sm font-bold text-slate-900 mt-0.5">{p.canonical_name}</h3>
                    {p.model && <div className="text-[11px] text-slate-500">Model: {p.model}</div>}
                  </div>
                  {p.latest_verified_price !== null && (
                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold text-slate-900">
                        {p.currency} {p.latest_verified_price.toLocaleString()}
                      </div>
                      <div className="text-[10px] text-slate-400">Lowest offer</div>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-1 mt-2">
                  {p.variants.map((v: any) => (
                    <span key={v.id} className="px-2 py-0.5 text-[11px] bg-slate-100 text-slate-700 rounded">
                      {v.variant_name}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                <div>
                  {p.marketplaces.length} marketplace(s) · {p.review_count} review(s)
                  {p.rating !== null && ` · ★ ${p.rating}`}
                </div>
                <Link
                  to={`/products/${p.id}`}
                  className="px-2.5 py-1 bg-blue-50 text-[#2563EB] border border-blue-200 rounded font-medium hover:bg-blue-100"
                >
                  Inspect
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
