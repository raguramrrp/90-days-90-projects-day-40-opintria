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
  const [submittedText, setSubmittedText] = useState("");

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
      setSubmittedText(reviewText);
      setResult(res);
      queryClient.invalidateQueries({ queryKey: ["discover-products"] });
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
      queryClient.invalidateQueries({ queryKey: ["discover-products"] });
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
        title: `Review Investigation #${result.review_id}`,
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
        <h1 className="text-xl font-bold text-[#20252D]">Review Analyzer</h1>
        <p className="text-xs text-[#697586] mt-0.5">
          Evaluate customer reviews individually or via CSV/XLSX upload with structured authenticity evidence
        </p>
      </div>

      {error && (
        <div className="surface-panel p-3 border-[#D94343]/40 bg-[#D94343]/10 text-xs text-[#D94343] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Workspace: Input & Batch Upload */}
        <div className="lg:col-span-6 space-y-4">
          <form onSubmit={handleAnalyze} className="surface-panel p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-[#E4E7EC] pb-2.5">
              <FileText className="w-4 h-4 text-[#2457D6]" />
              <h2 className="text-sm font-bold text-[#20252D]">Single Review Input</h2>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#20252D] mb-1">Review Text *</label>
              <textarea
                required
                rows={4}
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
                placeholder="Paste the customer review text..."
                className="w-full px-3 py-2 text-xs border border-[#E4E7EC] rounded focus:outline-none focus:border-[#2457D6]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-[#20252D] mb-1">Marketplace Source</label>
                <select
                  value={marketplaceCode}
                  onChange={(e) => setMarketplaceCode(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[#E4E7EC] rounded bg-white"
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
                <label className="block font-medium text-[#20252D] mb-1">Product</label>
                <select
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[#E4E7EC] rounded bg-white"
                >
                  <option value="">-- Specify New Product Name --</option>
                  {(productsData?.items || []).map((p: any) => (
                    <option key={p.id} value={p.id}>
                      {p.canonical_name} ({p.brand})
                    </option>
                  ))}
                </select>
              </div>

              {!productId && (
                <div>
                  <label className="block font-medium text-[#20252D] mb-1">New Product Name</label>
                  <input
                    type="text"
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    placeholder="e.g. Sony WH-1000XM5"
                    className="w-full px-3 py-1.5 border border-[#E4E7EC] rounded"
                  />
                </div>
              )}

              <div>
                <label className="block font-medium text-[#20252D] mb-1">Rating</label>
                <select
                  value={rating}
                  onChange={(e) => setRating(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[#E4E7EC] rounded bg-white"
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
                <label className="block font-medium text-[#20252D] mb-1">Reviewer ID</label>
                <input
                  type="text"
                  value={reviewerId}
                  onChange={(e) => setReviewerId(e.target.value)}
                  placeholder="Optional reviewer identifier"
                  className="w-full px-3 py-1.5 border border-[#E4E7EC] rounded"
                />
              </div>

              <div>
                <label className="block font-medium text-[#20252D] mb-1">Verified Purchase</label>
                <select
                  value={verifiedPurchase}
                  onChange={(e) => setVerifiedPurchase(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[#E4E7EC] rounded bg-white"
                >
                  <option value="unknown">Unavailable</option>
                  <option value="true">Verified Purchase</option>
                  <option value="false">Unverified</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !reviewText.trim()}
              className="btn-primary px-4 py-2 text-xs disabled:opacity-50"
            >
              {submitting ? "Analyzing..." : "Run Review Analysis"}
            </button>
          </form>

          {/* Batch Upload */}
          <form onSubmit={handleBatchUpload} className="surface-panel p-5 space-y-3 text-xs">
            <div className="flex items-center gap-2 border-b border-[#E4E7EC] pb-2.5">
              <FileSpreadsheet className="w-4 h-4 text-[#2457D6]" />
              <h2 className="text-sm font-bold text-[#20252D]">Batch CSV / XLSX Upload</h2>
            </div>
            <p className="text-[#697586]">
              Requires a <code className="bg-[#F5F6F8] px-1 rounded">review_text</code> column (optional:{" "}
              <code className="bg-[#F5F6F8] px-1 rounded">rating, reviewer_id, product_name, verified_purchase, review_date</code>).
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="file"
                accept=".csv,.xlsx"
                onChange={(e) => setBatchFile(e.target.files?.[0] || null)}
                className="flex-1 text-xs text-[#697586] file:mr-3 file:py-1.5 file:px-3 file:rounded file:border file:border-[#E4E7EC] file:bg-[#F5F6F8]"
              />
              <button
                type="submit"
                disabled={!batchFile || batchLoading}
                className="btn-primary px-4 py-2 disabled:opacity-50"
              >
                {batchLoading ? "Uploading..." : "Upload & Analyze Batch"}
              </button>
            </div>
          </form>
        </div>

        {/* Right Workspace: Original Review + Structured Evidence */}
        <div className="lg:col-span-6 space-y-4">
          {!result ? (
            <div className="surface-panel p-6 text-xs text-[#697586]">
              Submit a review on the left to inspect its authenticity risk score, NLP indicators, similar reviews, and missing-metadata caveats alongside the original text.
            </div>
          ) : (
            <div className="surface-panel p-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] pb-3">
                <div className="flex items-center gap-2">
                  <RiskScoreBadge score={result.risk_score} />
                  <RiskStatusDot score={result.risk_score} category={result.risk_category} />
                </div>
                {result.review_id && (
                  <button
                    type="button"
                    onClick={handleOpenInvestigation}
                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#D94343]/30 bg-[#D94343]/10 text-[#D94343] rounded font-medium"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" /> Open Investigation
                  </button>
                )}
              </div>

              <div className="p-3 bg-[#F5F6F8] border border-[#E4E7EC] rounded text-sm text-[#20252D]">
                {submittedText}
              </div>

              <div className="space-y-3">
                <div className="border-b border-[#E4E7EC] pb-2">
                  <div className="font-bold text-[#20252D] mb-1">Risk Indicators</div>
                  {result.evidence.main_risk_indicators.length === 0 ? (
                    <div className="text-[#198754] inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> No suspicious pattern triggers detected
                    </div>
                  ) : (
                    <ul className="space-y-1 text-[#20252D]">
                      {result.evidence.main_risk_indicators.map((ind: any, idx: number) => (
                        <li key={idx}>
                          • <strong>{ind.factor}</strong> (+{ind.weight}): {ind.detail}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="border-b border-[#E4E7EC] pb-2">
                  <div className="font-bold text-[#20252D] mb-1">Supporting Evidence & NLP</div>
                  {result.evidence.supporting_evidence.map((s: string, i: number) => (
                    <div key={i} className="text-[#697586]">• {s}</div>
                  ))}
                  <div className="mt-1.5 text-[#697586]">
                    Sentiment: <strong className="text-[#20252D]">{result.text_features.sentiment}</strong> ({result.text_features.sentiment_score}) ·
                    Language: <strong className="text-[#20252D]">{result.text_features.language}</strong> ·
                    Confidence: <strong className="text-[#20252D]">{Math.round(result.confidence * 100)}%</strong>
                  </div>
                </div>

                <div>
                  <div className="font-bold text-[#20252D] mb-1">Missing Information</div>
                  {result.evidence.missing_information.length === 0 ? (
                    <span className="text-[#697586]">All metadata fields supplied.</span>
                  ) : (
                    result.evidence.missing_information.map((m: string, i: number) => (
                      <div key={i} className="text-[#697586]">• {m}</div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {batchResult && (
        <div className="surface-panel p-5">
          <h2 className="text-sm font-bold text-[#20252D] mb-3">
            Batch Results: {batchResult.filename} ({batchResult.processed_count} reviews processed)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E4E7EC] text-[#697586]">
                  <th className="py-2 pr-3">Review Snippet</th>
                  <th className="py-2 px-2">Rating</th>
                  <th className="py-2 px-2">Risk Score</th>
                  <th className="py-2 px-2">Category</th>
                  <th className="py-2 pl-2 text-right">Confidence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {batchResult.results.map((r: any, idx: number) => (
                  <tr key={idx}>
                    <td className="py-2 pr-3 text-[#20252D]">{r.snippet}</td>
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
