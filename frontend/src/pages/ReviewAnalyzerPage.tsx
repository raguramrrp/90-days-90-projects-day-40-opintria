import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { AlertCircle, CheckCircle2, FileSpreadsheet, FileText, ShieldAlert } from "lucide-react";
import { apiFetch } from "../api/client";
import { RiskScoreBadge, RiskStatusDot } from "../components/RiskBadge";

export function ReviewAnalyzerPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [reviewText, setReviewText] = useState("");
  const [rating, setRating] = useState<string>("5");
  const [productId, setProductId] = useState<string>("");
  const [productName, setProductName] = useState("");
  const [marketplaceCode, setMarketplaceCode] = useState("authorized_csv_import");
  const [reviewerId, setReviewerId] = useState("");
  const [verifiedPurchase, setVerifiedPurchase] = useState<string>("unknown");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<any | null>(null);

  const [batchFile, setBatchFile] = useState<File | null>(null);
  const [batchResult, setBatchResult] = useState<any | null>(null);
  const [batchLoading, setBatchLoading] = useState(false);

  const { data: productsData } = useQuery({
    queryKey: ["products-select"],
    queryFn: () => apiFetch<{ items: any[] }>("/products"),
  });

  const { data: sourcesData } = useQuery({
    queryKey: ["sources-select"],
    queryFn: () => apiFetch<{ items: any[] }>("/data-sources"),
  });

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const payload = {
        review_text: reviewText,
        rating: rating ? Number(rating) : null,
        product_id: productId ? Number(productId) : null,
        product_name: !productId && productName.trim() ? productName.trim() : null,
        marketplace_code: marketplaceCode,
        reviewer_external_id: reviewerId.trim() || null,
        verified_purchase: verifiedPurchase === "unknown" ? null : verifiedPurchase === "true",
        save_to_db: true,
      };
      const res = await apiFetch<any>("/reviews/analyze", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setResult(res);
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["reviews"] });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleBatchUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchFile) return;
    setError(null);
    setBatchLoading(true);
    try {
      const form = new FormData();
      form.append("file", batchFile);
      form.append("marketplace_code", marketplaceCode);
      if (productId) form.append("product_id", productId);
      const res = await apiFetch<any>("/reviews/upload", {
        method: "POST",
        body: form,
      });
      setBatchResult(res);
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["reviews"] });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBatchLoading(false);
    }
  };

  const handleOpenInvestigation = async () => {
    if (!result?.review_id) return;
    const inv = await apiFetch<{ id: number }>("/investigations", {
      method: "POST",
      body: JSON.stringify({
        title: `Review Authenticity Investigation #${result.review_id}`,
        description: `Risk score ${result.risk_score}/100 (${result.risk_category}).`,
        evidence_type: "review",
        reference_id: result.review_id,
        notes: (result.evidence?.supporting_evidence || []).join(" "),
      }),
    });
    navigate(`/investigations/${inv.id}`);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[#0F172A]">Review Analyzer</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Run explainable NLP and behavioural authenticity scoring on individual reviews or CSV/XLSX exports
        </p>
      </div>

      {error && (
        <div className="card-surface p-3 border-red-200 bg-red-50 text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Single Review Form */}
        <form onSubmit={handleAnalyze} className="card-surface p-5 lg:col-span-7 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <FileText className="w-4 h-4 text-[#2563EB]" />
            <h2 className="text-sm font-semibold text-slate-900">Single Review Analysis</h2>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Review Text *</label>
            <textarea
              required
              rows={4}
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              placeholder="Paste the customer review text to evaluate..."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Marketplace Source</label>
              <select
                value={marketplaceCode}
                onChange={(e) => setMarketplaceCode(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                {(sourcesData?.items || [{ code: "authorized_csv_import", name: "Authorized CSV / XLSX Import" }]).map(
                  (m: any) => (
                    <option key={m.code} value={m.code}>
                      {m.name}
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Existing Product (Optional)</label>
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="">-- Enter New Product Name Below --</option>
                {(productsData?.items || []).map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.canonical_name} ({p.brand})
                  </option>
                ))}
              </select>
            </div>

            {!productId && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Product Name (Optional)</label>
                <input
                  type="text"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="e.g. Sony WH-1000XM5"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Rating</label>
              <select
                value={rating}
                onChange={(e) => setRating(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="">Not Provided</option>
                <option value="5">5 Stars</option>
                <option value="4">4 Stars</option>
                <option value="3">3 Stars</option>
                <option value="2">2 Stars</option>
                <option value="1">1 Star</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reviewer ID (Optional)</label>
              <input
                type="text"
                value={reviewerId}
                onChange={(e) => setReviewerId(e.target.value)}
                placeholder="External reviewer identifier"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Verified Purchase</label>
              <select
                value={verifiedPurchase}
                onChange={(e) => setVerifiedPurchase(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="unknown">Unavailable from Source</option>
                <option value="true">Verified Purchase</option>
                <option value="false">Unverified</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !reviewText.trim()}
            className="px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs font-semibold rounded-md transition-colors"
          >
            {submitting ? "Analyzing..." : "Run Review Analysis"}
          </button>
        </form>

        {/* Batch CSV / XLSX Upload */}
        <form onSubmit={handleBatchUpload} className="card-surface p-5 lg:col-span-5 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <FileSpreadsheet className="w-4 h-4 text-[#2563EB]" />
              <h2 className="text-sm font-semibold text-slate-900">Batch CSV / XLSX Upload</h2>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Upload a CSV or Excel (`.xlsx`) export containing a <code className="bg-slate-100 px-1 rounded">review_text</code> column and optional <code className="bg-slate-100 px-1 rounded">rating</code>, <code className="bg-slate-100 px-1 rounded">reviewer_id</code>, <code className="bg-slate-100 px-1 rounded">product_name</code>, <code className="bg-slate-100 px-1 rounded">verified_purchase</code>, and <code className="bg-slate-100 px-1 rounded">review_date</code> columns.
            </p>
            <input
              type="file"
              accept=".csv,.xlsx"
              onChange={(e) => setBatchFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-slate-200 file:text-xs file:font-medium file:bg-slate-50 hover:file:bg-slate-100"
            />
          </div>
          <button
            type="submit"
            disabled={!batchFile || batchLoading}
            className="w-full py-2 px-4 bg-[#0B1E3D] hover:bg-[#122B54] disabled:opacity-50 text-white text-xs font-semibold rounded-md transition-colors"
          >
            {batchLoading ? "Processing Batch..." : "Upload & Analyze Batch"}
          </button>
        </form>
      </div>

      {/* Single Review Analysis Results */}
      {result && (
        <div className="card-surface p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-3">
              <h2 className="text-sm font-semibold text-slate-900">Analysis Result</h2>
              <RiskScoreBadge score={result.risk_score} />
              <RiskStatusDot score={result.risk_score} category={result.risk_category} />
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>Confidence: {(result.confidence * 100).toFixed(0)}%</span>
              <span>|</span>
              <span>Model: {result.model_version}</span>
              {result.review_id && (
                <button
                  type="button"
                  onClick={handleOpenInvestigation}
                  className="ml-2 inline-flex items-center gap-1 px-2.5 py-1 bg-red-50 text-red-700 border border-red-200 rounded hover:bg-red-100 font-medium"
                >
                  <ShieldAlert className="w-3.5 h-3.5" /> Open Investigation
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-3 rounded bg-slate-50 border border-slate-200">
              <div className="font-semibold text-slate-800 mb-2">Main Risk Indicators</div>
              {result.evidence.main_risk_indicators.length === 0 ? (
                <div className="text-emerald-700 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> No suspicious pattern triggers
                </div>
              ) : (
                <ul className="space-y-1.5">
                  {result.evidence.main_risk_indicators.map((ind: any, idx: number) => (
                    <li key={idx} className="text-slate-700">
                      <span className="font-semibold">{ind.factor}</span> (+{ind.weight}): {ind.detail}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="p-3 rounded bg-slate-50 border border-slate-200">
              <div className="font-semibold text-slate-800 mb-2">Supporting Evidence & NLP</div>
              <ul className="space-y-1 text-slate-700 mb-2">
                {result.evidence.supporting_evidence.map((s: string, i: number) => (
                  <li key={i}>• {s}</li>
                ))}
              </ul>
              <div className="text-[11px] text-slate-500 border-t border-slate-200 pt-2">
                Sentiment: <strong className="text-slate-700">{result.text_features.sentiment}</strong> ({result.text_features.sentiment_score}) |
                Language: <strong className="text-slate-700">{result.text_features.language}</strong> |
                Words: <strong className="text-slate-700">{result.text_features.word_count}</strong>
              </div>
            </div>

            <div className="p-3 rounded bg-slate-50 border border-slate-200">
              <div className="font-semibold text-slate-800 mb-2">Missing Information & Caveats</div>
              <ul className="space-y-1 text-slate-600">
                {result.evidence.missing_information.length === 0 ? (
                  <li>All metadata fields were supplied.</li>
                ) : (
                  result.evidence.missing_information.map((m: string, i: number) => <li key={i}>• {m}</li>)
                )}
              </ul>
              <p className="text-[11px] text-slate-400 mt-2">{result.evidence.disclaimer}</p>
            </div>
          </div>
        </div>
      )}

      {/* Batch Upload Results */}
      {batchResult && (
        <div className="card-surface p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">
            Batch Results: {batchResult.filename} ({batchResult.processed_count} reviews processed)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Review Snippet</th>
                  <th className="py-2 px-2">Rating</th>
                  <th className="py-2 px-2">Risk Score</th>
                  <th className="py-2 px-2">Category</th>
                  <th className="py-2 pl-2 text-right">Confidence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batchResult.results.map((r: any, idx: number) => (
                  <tr key={idx}>
                    <td className="py-2 pr-3 text-slate-800">{r.snippet}</td>
                    <td className="py-2 px-2">{r.rating ?? "N/A"}</td>
                    <td className="py-2 px-2">
                      <RiskScoreBadge score={r.risk_score} />
                    </td>
                    <td className="py-2 px-2">{r.risk_category}</td>
                    <td className="py-2 pl-2 text-right">{(r.confidence * 100).toFixed(0)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
