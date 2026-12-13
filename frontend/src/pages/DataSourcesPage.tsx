import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, RefreshCw, Upload, XCircle } from "lucide-react";
import { apiFetch } from "../api/client";

export function DataSourcesPage() {
  const queryClient = useQueryClient();
  const [testingCode, setTestingCode] = useState<string | null>(null);
  const [testMessage, setTestMessage] = useState<string | null>(null);
  const [catalogFile, setCatalogFile] = useState<File | null>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["data-sources"],
    queryFn: () => apiFetch<{ total: number; items: any[] }>("/data-sources"),
  });

  const handleTest = async (code: string) => {
    setTestingCode(code);
    setTestMessage(null);
    try {
      const res = await apiFetch<any>(`/data-sources/${code}/test`, { method: "POST" });
      setTestMessage(`${code}: ${res.message}`);
      queryClient.invalidateQueries({ queryKey: ["data-sources"] });
    } finally {
      setTestingCode(null);
    }
  };

  const handleImportCatalog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catalogFile) return;
    setImportStatus(null);
    const form = new FormData();
    form.append("file", catalogFile);
    try {
      const res = await apiFetch<any>("/data-sources/import-catalog-csv", {
        method: "POST",
        body: form,
      });
      setImportStatus(
        `Imported ${res.imported_listings} listing(s), ${res.imported_price_observations} price observation(s), and ${res.imported_reviews} review(s).`
      );
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["data-sources"] });
    } catch (err) {
      setImportStatus(`Import error: ${(err as Error).message}`);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[#0F172A]">Data Sources & Marketplace Connectors</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Inspect official API authorization status, capability coverage, and import authorized product/price feeds
        </p>
      </div>

      {/* Authorized CSV Catalog Importer */}
      <form onSubmit={handleImportCatalog} className="card-surface p-4 space-y-3 text-xs">
        <div className="flex items-center gap-2 font-semibold text-slate-900">
          <Upload className="w-4 h-4 text-[#2563EB]" />
          Import Authorized Marketplace Catalog & Price Feed (CSV / XLSX)
        </div>
        <p className="text-slate-500">
          Required columns: <code className="bg-slate-100 px-1 rounded">canonical_name, brand, category, marketplace_code, external_product_id, selling_price</code>. Optional: <code className="bg-slate-100 px-1 rounded">gtin, model, variant_name, listed_price, shipping_price, coupon_discount, observed_at, review_text, rating</code>.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="file"
            accept=".csv,.xlsx"
            onChange={(e) => setCatalogFile(e.target.files?.[0] || null)}
            className="text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-slate-200 file:bg-slate-50"
          />
          <button
            type="submit"
            disabled={!catalogFile}
            className="px-4 py-1.5 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white font-semibold rounded-md"
          >
            Import Feed
          </button>
        </div>
        {importStatus && <div className="p-2 rounded bg-slate-50 border border-slate-200 text-slate-800">{importStatus}</div>}
      </form>

      {testMessage && (
        <div className="card-surface p-3 text-xs text-slate-800 bg-slate-50">{testMessage}</div>
      )}

      {isLoading ? (
        <div className="card-surface p-6 text-xs text-slate-500">Loading connectors...</div>
      ) : (
        <div className="card-surface p-4 overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3">Marketplace / Provider</th>
                <th className="py-2 px-2">Country</th>
                <th className="py-2 px-2">Integration Method</th>
                <th className="py-2 px-2">Status</th>
                <th className="py-2 px-2">Data Coverage</th>
                <th className="py-2 px-2">Rate Limit / Notes</th>
                <th className="py-2 pl-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.items || []).map((c: any) => {
                const isConnected = c.connection_status === "connected";
                const supportedCaps = Object.entries(c.capabilities || {})
                  .filter(([, v]) => Boolean(v))
                  .map(([k]) => k.replace(/_/g, " "));
                return (
                  <tr key={c.code} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">{c.name}</td>
                    <td className="py-2.5 px-2 text-slate-600">{c.country}</td>
                    <td className="py-2.5 px-2 text-slate-600">{c.integration_type}</td>
                    <td className="py-2.5 px-2">
                      {isConnected ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Connected
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                          <XCircle className="w-3.5 h-3.5" /> {c.connection_status.replace(/_/g, " ")}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-slate-500 max-w-[240px]">
                      {supportedCaps.join(", ")}
                    </td>
                    <td className="py-2.5 px-2 text-slate-500">{c.rate_limit_info}</td>
                    <td className="py-2.5 pl-2 text-right">
                      <button
                        type="button"
                        onClick={() => handleTest(c.code)}
                        disabled={testingCode === c.code}
                        className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 rounded hover:bg-slate-100 font-medium"
                      >
                        <RefreshCw className="w-3 h-3" /> Test
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
