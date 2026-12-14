import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  MessageSquare,
  Plus,
  Search,
  Share2,
  ShieldCheck,
  Star,
  ThumbsDown,
  ThumbsUp,
  Truck,
  ZoomIn,
} from "lucide-react";
import { apiFetch, downloadFile, getAuthToken } from "../api/client";
import { ProductVisual } from "../components/ProductVisual";
import { ReviewCard, ReviewCardItem } from "../components/ReviewCard";
import { toggleCompareId, useCompareIds } from "../utils/compareCart";
import { computePersonalizedPrice, extractAvailableBanks } from "../utils/offerPricing";

export function ProductDetailPage() {
  const { id } = useParams();
  const isManager = Boolean(getAuthToken());
  const compareIds = useCompareIds();
  const [variantId, setVariantId] = useState<string>("");
  const [galleryIdx, setGalleryIdx] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [showMatchDetails, setShowMatchDetails] = useState(false);
  const [briefCopied, setBriefCopied] = useState(false);

  // My Real Price Calculator Toggles
  const [includeCoupons, setIncludeCoupons] = useState(true);
  const [selectedBanks, setSelectedBanks] = useState<string[]>([]);

  // Grounded Ask-About-Product Q&A
  const [questionInput, setQuestionInput] = useState("");
  const [qaResult, setQaResult] = useState<any | null>(null);
  const [qaLoading, setQaLoading] = useState(false);

  // Interactive Review Section Filters
  const [ratingFilter, setRatingFilter] = useState<number | null>(null);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sentimentFilter, setSentimentFilter] = useState<string>("");
  const [suspiciousOnly, setSuspiciousOnly] = useState(false);
  const [selectedTopic, setSelectedTopic] = useState<string>("");
  const [reviewSearch, setReviewSearch] = useState("");
  const [sortBy, setSortBy] = useState("retrieved_at");

  const { data, isLoading, error } = useQuery({
    queryKey: ["product-detail", id, variantId],
    queryFn: () =>
      apiFetch<any>(`/products/${id}${variantId ? `?variant_id=${variantId}` : ""}`),
  });

  const { data: priceData } = useQuery({
    queryKey: ["product-prices", id, variantId],
    queryFn: () =>
      apiFetch<any>(
        `/products/${id}/price-comparison${variantId ? `?variant_id=${variantId}` : ""}`
      ),
    enabled: Boolean(id),
  });

  const reviewQuery = new URLSearchParams({
    product_id: String(id),
    page_size: "50",
    sort_by: sortBy,
    sort_dir: "desc",
  });
  if (ratingFilter !== null) reviewQuery.set("rating", String(ratingFilter));
  if (verifiedOnly) reviewQuery.set("verified_purchase", "true");
  if (sentimentFilter) reviewQuery.set("sentiment", sentimentFilter);
  if (suspiciousOnly) reviewQuery.set("suspicious_only", "true");
  if (selectedTopic) reviewQuery.set("topic", selectedTopic);
  if (reviewSearch.trim()) reviewQuery.set("search", reviewSearch.trim());

  const { data: reviewsData, isLoading: reviewsLoading } = useQuery({
    queryKey: [
      "product-reviews",
      id,
      ratingFilter,
      verifiedOnly,
      sentimentFilter,
      suspiciousOnly,
      selectedTopic,
      reviewSearch,
      sortBy,
    ],
    queryFn: () => apiFetch<{ total: number; items: ReviewCardItem[] }>(`/reviews?${reviewQuery.toString()}`),
    enabled: Boolean(id),
  });

  const gallerySlides = useMemo(() => {
    if (!data) return [];
    const urls: string[] = [];
    if (data.product.image_url) urls.push(data.product.image_url);
    const extra = data.product.specifications?.gallery;
    if (Array.isArray(extra)) {
      extra.forEach((u: string) => {
        if (u && !urls.includes(u)) urls.push(u);
      });
    }
    return urls;
  }, [data]);

  if (isLoading) return <div className="surface-panel p-6 text-xs text-[#697586]">Loading product intelligence...</div>;
  if (error || !data) return <div className="surface-panel p-6 text-xs text-[#D94343]">Product not found.</div>;

  const offers = priceData?.offers || [];
  const availableBanks = extractAvailableBanks(offers);
  const personalizedOffers = offers
    .map((o: any) => ({
      ...o,
      personalized: computePersonalizedPrice(o, { includeCoupons, selectedBanks }),
    }))
    .sort((a: any, b: any) => a.personalized.price - b.personalized.price);
  const lowestPrice = personalizedOffers.length ? personalizedOffers[0].personalized.price : null;
  const totalReviews = data.review_overview.total_reviews || 0;
  const dist = data.review_overview.rating_distribution || {};
  const specs = Object.entries(data.product.specifications || {}).filter(([k]) => k !== "gallery");
  const insights = data.insights || {};
  const isCompared = compareIds.includes(data.product.id);

  const handleAskQuestion = async (qOverride?: string) => {
    const q = (qOverride ?? questionInput).trim();
    if (!q || !id) return;
    if (qOverride) setQuestionInput(qOverride);
    setQaLoading(true);
    try {
      const res = await apiFetch<any>(`/products/${id}/ask`, {
        method: "POST",
        body: JSON.stringify({ question: q }),
      });
      setQaResult(res);
    } finally {
      setQaLoading(false);
    }
  };

  const handleCopyBrief = () => {
    const verifiedScore = insights.verified_adjusted_rating ?? data.review_overview.average_rating ?? "N/A";
    const bestOffer = personalizedOffers[0];
    const priceLine = bestOffer
      ? `${bestOffer.currency} ${bestOffer.personalized.price.toLocaleString()} at ${bestOffer.marketplace}`
      : "No store offers recorded";
    const prosLine = (insights.verified_pros || []).map((p: any) => p.aspect).join(", ") || "See full reviews";
    const consLine = (insights.product_cons || []).map((c: any) => c.aspect).join(", ") || "None highlighted";
    const summaryText = [
      `OPINTRIA Buyer Brief — ${data.product.canonical_name}`,
      `Verified Buyer Rating: ${verifiedScore}/5 (${totalReviews} reviews)`,
      `Best Store Price: ${priceLine}`,
      `Buyers Praise: ${prosLine}`,
      `Common Complaints: ${consLine}`,
      insights.trust_notice ? `Note: ${insights.trust_notice}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    navigator.clipboard.writeText(summaryText);
    setBriefCopied(true);
    setTimeout(() => setBriefCopied(false), 2000);
  };

  const matchBadge = (() => {
    const statuses = (data.listings || []).map((l: any) => l.match_status);
    if (!statuses.length) return { label: "No linked listings", style: "text-[#697586] bg-[#F5F6F8]" };
    if (statuses.includes("requires_review") || statuses.includes("variant_mismatch")) {
      return { label: "Needs verification", style: "text-[#B8740B] bg-[#E99A20]/10 border-[#E99A20]/30" };
    }
    const minConf = Math.min(...(data.listings || []).map((l: any) => l.match_confidence ?? 1));
    if (minConf >= 0.96) return { label: "Exact match", style: "text-[#198754] bg-[#198754]/10 border-[#198754]/30" };
    return { label: "High-confidence match", style: "text-[#2457D6] bg-[#2457D6]/10 border-[#2457D6]/30" };
  })();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <Link to="/dashboard" className="inline-flex items-center gap-1.5 text-[#2457D6] hover:underline font-medium">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Product Discovery
        </Link>
        <div className="text-[#697586]">
          {data.product.category} / {data.product.brand} / {data.product.canonical_name}
        </div>
      </div>

      {/* THREE-PART PRODUCT FOCUS SECTION */}
      <section className="bg-white border border-[#E4E7EC] rounded p-4 sm:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* LEFT: Product Gallery */}
          <div className="lg:col-span-4 space-y-3">
            <div className="relative">
              <ProductVisual
                imageUrl={gallerySlides[galleryIdx] || null}
                name={data.product.canonical_name}
                brand={data.product.brand}
                category={data.product.category}
                className="h-72 sm:h-80"
              />
              {gallerySlides.length > 0 && (
                <button
                  type="button"
                  onClick={() => setZoomed(true)}
                  className="absolute top-2.5 right-2.5 p-1.5 bg-white border border-[#E4E7EC] rounded text-[#20252D] hover:bg-[#F5F6F8]"
                  aria-label="Zoom product image"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              )}
              {gallerySlides.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setGalleryIdx((i) => (i - 1 + gallerySlides.length) % gallerySlides.length)}
                    className="absolute left-2 top-1/2 -translate-y-1/2 p-1 bg-white border border-[#E4E7EC] rounded-full"
                    aria-label="Previous image"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setGalleryIdx((i) => (i + 1) % gallerySlides.length)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 bg-white border border-[#E4E7EC] rounded-full"
                    aria-label="Next image"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            {gallerySlides.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {gallerySlides.map((url, idx) => (
                  <button
                    key={url}
                    type="button"
                    onClick={() => setGalleryIdx(idx)}
                    className={`w-14 h-14 border rounded p-1 shrink-0 ${
                      galleryIdx === idx ? "border-[#2457D6]" : "border-[#E4E7EC]"
                    }`}
                  >
                    <img src={url} alt="" className="w-full h-full object-contain" />
                  </button>
                ))}
              </div>
            )}

            {/* Compact Product Identity Confirmation */}
            <div className="p-3 bg-[#F5F6F8] border border-[#E4E7EC] rounded text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#20252D]">Product Identity</span>
                <span className={`px-2 py-0.5 border rounded font-semibold text-[11px] ${matchBadge.style}`}>
                  {matchBadge.label}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowMatchDetails((v) => !v)}
                className="text-[#2457D6] hover:underline font-medium"
              >
                {showMatchDetails ? "Hide matching evidence" : "Inspect why listings were matched"}
              </button>
              {showMatchDetails && (
                <div className="pt-2 border-t border-[#E4E7EC] space-y-1.5 text-[11px] text-[#697586]">
                  {(data.listings || []).map((lst: any) => (
                    <div key={lst.id}>
                      <strong className="text-[#20252D]">{lst.marketplace_name}</strong> ({lst.variant_name}):{" "}
                      {Math.round(lst.match_confidence * 100)}% confidence —{" "}
                      {(lst.match_evidence?.reasons || ["Identifier verified"]).join(", ")}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* CENTRE: Product Information & Specifications */}
          <div className="lg:col-span-4 space-y-4">
            <div>
              <div className="text-xs font-semibold text-[#2457D6] uppercase tracking-wide">
                {data.product.brand} · {data.product.category}
              </div>
              <h1 className="text-xl font-bold text-[#20252D] mt-1">{data.product.canonical_name}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                {data.review_overview.average_rating != null ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#198754] text-white font-bold">
                    {insights.verified_adjusted_rating ?? data.review_overview.average_rating} <Star className="w-3 h-3 fill-white" />
                  </span>
                ) : (
                  <span className="text-[#697586]">No platform reviews yet</span>
                )}
                {insights.verified_adjusted_rating != null &&
                  data.review_overview.average_rating != null &&
                  insights.verified_adjusted_rating !== data.review_overview.average_rating && (
                    <span className="text-[#697586]">
                      Verified Buyer Score (raw: {data.review_overview.average_rating}★)
                    </span>
                  )}
                <span className="text-[#697586]">{totalReviews} analyzed review(s)</span>
                {isManager && data.trust_assessment.overall_trust_score != null && (
                  <span className="inline-flex items-center gap-1 text-[#2457D6] font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Trust {data.trust_assessment.overall_trust_score}/100
                  </span>
                )}
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => toggleCompareId(data.product.id)}
                  className={`px-3 py-1.5 text-xs font-medium border rounded inline-flex items-center gap-1.5 ${
                    isCompared
                      ? "bg-[#2457D6] text-white border-[#2457D6]"
                      : "bg-white text-[#20252D] border-[#E4E7EC] hover:border-[#2457D6]"
                  }`}
                >
                  {isCompared ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  {isCompared ? "Added to Compare" : "Compare Product"}
                </button>
                <button
                  type="button"
                  onClick={handleCopyBrief}
                  className="btn-outline px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5 text-[#2457D6]" />
                  {briefCopied ? "Copied Summary!" : "Share Brief"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      `/products/${data.product.id}/buyer-brief.pdf`,
                      `opintria_buyer_brief_${data.product.id}.pdf`
                    )
                  }
                  className="btn-outline px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-[#2457D6]" /> Brief PDF
                </button>
              </div>
            </div>

            {/* Variant Selection */}
            {data.variants.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[#20252D]">Exact Variant</div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setVariantId("")}
                    className={`px-2.5 py-1 text-xs border rounded ${
                      variantId === ""
                        ? "border-[#2457D6] bg-[#2457D6]/10 text-[#2457D6] font-semibold"
                        : "border-[#E4E7EC] text-[#20252D]"
                    }`}
                  >
                    All ({data.variants.length})
                  </button>
                  {data.variants.map((v: any) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setVariantId(String(v.id))}
                      className={`px-2.5 py-1 text-xs border rounded ${
                        variantId === String(v.id)
                          ? "border-[#2457D6] bg-[#2457D6]/10 text-[#2457D6] font-semibold"
                          : "border-[#E4E7EC] text-[#20252D]"
                      }`}
                    >
                      {v.variant_name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Identifiers */}
            <div className="border-t border-[#E4E7EC] pt-3 space-y-1.5 text-xs">
              <div className="font-semibold text-[#20252D]">Identifiers & Attributes</div>
              <div className="grid grid-cols-2 gap-y-1 text-[#697586]">
                <span>Brand</span>
                <span className="text-[#20252D] font-medium">{data.product.brand}</span>
                {data.product.model && (
                  <>
                    <span>Model Number</span>
                    <span className="text-[#20252D] font-medium">{data.product.model}</span>
                  </>
                )}
                {data.product.gtin && (
                  <>
                    <span>GTIN</span>
                    <span className="text-[#20252D] font-medium">{data.product.gtin}</span>
                  </>
                )}
                {data.product.upc && (
                  <>
                    <span>UPC</span>
                    <span className="text-[#20252D] font-medium">{data.product.upc}</span>
                  </>
                )}
                {data.product.ean && (
                  <>
                    <span>EAN</span>
                    <span className="text-[#20252D] font-medium">{data.product.ean}</span>
                  </>
                )}
                {specs.map(([k, v]) => (
                  <div key={k} className="contents">
                    <span className="capitalize">{k.replace(/_/g, " ")}</span>
                    <span className="text-[#20252D] font-medium">{String(v)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT: Vertical Marketplace Offer Comparison + My Real Price Calculator */}
          <div className="lg:col-span-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#20252D]">Marketplace Offers</h2>
              <Link to={`/price-comparison?product_id=${data.product.id}`} className="text-xs text-[#2457D6] hover:underline">
                Full Price History
              </Link>
            </div>

            {insights.price_signal && insights.price_signal.status !== "unavailable" && (
              <div
                className={`px-3 py-2 rounded border text-xs ${
                  insights.price_signal.status === "buy_now"
                    ? "bg-[#198754]/10 border-[#198754]/25 text-[#198754]"
                    : insights.price_signal.status === "wait"
                      ? "bg-[#E99A20]/10 border-[#E99A20]/30 text-[#B8740B]"
                      : "bg-[#F5F6F8] border-[#E4E7EC] text-[#697586]"
                }`}
              >
                <strong className="font-semibold">{insights.price_signal.label}:</strong> {insights.price_signal.detail}
              </div>
            )}

            {personalizedOffers.length > 0 && (
              <div className="p-2.5 bg-[#F5F6F8] border border-[#E4E7EC] rounded text-xs space-y-1.5">
                <div className="font-semibold text-[#20252D]">My Real Price (Select what you have):</div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIncludeCoupons((v) => !v)}
                    className={`px-2 py-1 rounded border text-[11px] font-medium ${
                      includeCoupons ? "bg-[#2457D6] text-white border-[#2457D6]" : "bg-white text-[#20252D] border-[#E4E7EC]"
                    }`}
                  >
                    Store Coupons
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
                        className={`px-2 py-1 rounded border text-[11px] font-medium ${
                          active ? "bg-[#2457D6] text-white border-[#2457D6]" : "bg-white text-[#20252D] border-[#E4E7EC]"
                        }`}
                      >
                        {bank} Card
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {personalizedOffers.length === 0 ? (
              <div className="p-4 bg-[#F5F6F8] border border-[#E4E7EC] rounded text-xs text-[#697586]">
                No verified marketplace price observations recorded for this selection yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {personalizedOffers.map((o: any) => {
                  const effPrice = o.personalized.price;
                  const isLowest = lowestPrice != null && effPrice === lowestPrice;
                  const matchingListing = (data.listings || []).find((l: any) => l.id === o.listing_id);
                  const condEntries = Object.entries(o.offer_conditions || {});

                  return (
                    <div
                      key={o.listing_id}
                      className={`p-3 border rounded text-xs space-y-1.5 ${
                        isLowest ? "border-[#198754] bg-[#198754]/[0.03]" : "border-[#E4E7EC] bg-white"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-[#20252D] flex items-center gap-1.5">
                            {o.marketplace}
                            {isLowest && (
                              <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-[#198754] text-white rounded">
                                Best For You
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#697586]">
                            Variant: {o.variant} · Seller: {o.seller}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-bold text-[#20252D]">
                            {o.currency} {effPrice.toLocaleString()}
                          </div>
                          {o.mrp > o.current_price && (
                            <div className="text-[11px] text-[#697586] line-through">
                              {o.currency} {o.mrp.toLocaleString()}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[#697586]">
                        <span>Listed: {o.currency} {o.current_price.toLocaleString()}</span>
                        <span>Shipping: {o.shipping === 0 ? "Free" : `${o.currency} ${o.shipping}`}</span>
                        {o.personalized.appliedLabel && (
                          <span className="text-[#198754] font-medium">
                            Applied: {o.personalized.appliedLabel}
                          </span>
                        )}
                        <span className="capitalize">{o.availability.replace(/_/g, " ")}</span>
                      </div>

                      {condEntries.length > 0 && (
                        <div className="text-[11px] text-[#B8740B]">
                          Available offer: {condEntries.map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`).join(", ")}
                        </div>
                      )}

                      <div className="pt-1 flex items-center justify-between text-[11px] text-[#697586]">
                        <span>Updated {new Date(o.last_updated).toLocaleDateString()}</span>
                        {matchingListing?.product_url && (
                          <a
                            href={matchingListing.product_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#2457D6] hover:underline font-medium"
                          >
                            View Original Listing <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* CUSTOMER REVIEW EXPERIENCE (VISUAL CENTERPIECE) */}
      <section id="reviews" className="bg-white border border-[#E4E7EC] rounded">
        <div className="p-5 sm:p-6 border-b border-[#E4E7EC] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-[#20252D]">Customer Reviews & Buyer Summary</h2>
              <p className="text-sm text-[#697586]">
                Click any star rating or topic below to filter real buyer feedback.
              </p>
            </div>
            {isManager && (
              <Link to="/review-analyzer" className="btn-outline px-3.5 py-2 text-sm">
                + Analyze New Review
              </Link>
            )}
          </div>

          {/* Simple Shopper Trust Banner (Shown Only When Triggered) */}
          {insights.trust_notice && (
            <div className="p-3.5 bg-[#E99A20]/10 border border-[#E99A20]/30 rounded flex items-center gap-2.5 text-sm text-[#20252D]">
              <AlertTriangle className="w-4 h-4 text-[#E99A20] shrink-0" />
              <span>{insights.trust_notice}</span>
            </div>
          )}

          {/* Review Summary + Interactive Rating Bars */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-4 flex items-center gap-5">
              <div>
                <div className="text-4xl font-bold text-[#20252D]">
                  {insights.verified_adjusted_rating ?? data.review_overview.average_rating ?? "—"}
                  <span className="text-lg text-[#697586] font-normal"> / 5</span>
                </div>
                <div className="text-xs text-[#697586] mt-1">
                  {insights.verified_adjusted_rating != null && insights.verified_adjusted_rating !== data.review_overview.average_rating
                    ? `Verified buyer rating (raw ${data.review_overview.average_rating}★)`
                    : `${totalReviews} analyzed review(s)`}
                </div>
              </div>
              <div className="space-y-1 text-xs border-l border-[#E4E7EC] pl-4">
                {data.review_overview.verified_purchase_pct != null && (
                  <div className="text-[#198754] font-medium">
                    {data.review_overview.verified_purchase_pct}% Verified Purchases
                  </div>
                )}
                {data.review_overview.recommendation_pct != null && (
                  <div className="text-[#20252D]">
                    {data.review_overview.recommendation_pct}% Rated 4★ or higher
                  </div>
                )}
                {isManager && (
                  <div className="text-[#697586]">
                    Suspicious pattern share: <strong className="text-[#20252D]">{data.review_overview.suspicious_review_pct}%</strong>
                  </div>
                )}
              </div>
            </div>

            {/* Interactive Clickable Rating Distribution Bars */}
            <div className="md:col-span-5 space-y-1.5">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = dist[String(star)] || 0;
                const pct = totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;
                const active = ratingFilter === star;
                return (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRatingFilter((cur) => (cur === star ? null : star))}
                    className={`w-full flex items-center gap-2.5 text-xs py-0.5 px-1.5 rounded transition-colors ${
                      active ? "bg-[#2457D6]/10" : "hover:bg-[#F5F6F8]"
                    }`}
                  >
                    <span className="w-8 text-left font-medium text-[#20252D]">{star} ★</span>
                    <div className="flex-1 h-2 bg-[#F5F6F8] border border-[#E4E7EC] rounded-full overflow-hidden">
                      <div
                        className={`h-full ${star >= 4 ? "bg-[#198754]" : star === 3 ? "bg-[#E99A20]" : "bg-[#D94343]"}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-14 text-right text-[#697586]">{count} ({pct}%)</span>
                  </button>
                );
              })}
            </div>

            {/* Data-Supported Review Topic Highlights */}
            <div className="md:col-span-3 space-y-2">
              <div className="text-xs font-semibold text-[#20252D]">Mentioned Topics</div>
              {!(data.topics || []).length ? (
                <p className="text-xs text-[#697586]">Not enough review text yet to extract topic mentions.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {data.topics.map((t: any) => {
                    const active = selectedTopic === t.keyword;
                    return (
                      <button
                        key={t.topic}
                        type="button"
                        onClick={() => setSelectedTopic((cur) => (cur === t.keyword ? "" : t.keyword))}
                        className={`px-3 py-1.5 text-sm border rounded transition-colors ${
                          active
                            ? "bg-[#2457D6] text-white border-[#2457D6]"
                            : "bg-[#F5F6F8] text-[#20252D] border-[#E4E7EC] hover:border-[#2457D6]"
                        }`}
                      >
                        {t.topic} ({t.count})
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Plain-English Verified Pros & Cons (Product vs Delivery Splitter) */}
          {((insights.verified_pros || []).length > 0 ||
            (insights.product_cons || []).length > 0 ||
            (insights.delivery_seller_cons || []).length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
              <div className="p-3.5 bg-[#198754]/[0.04] border border-[#198754]/20 rounded space-y-2">
                <div className="text-sm font-bold text-[#198754] flex items-center gap-1.5">
                  <ThumbsUp className="w-4 h-4" /> What Verified Buyers Praise
                </div>
                {!(insights.verified_pros || []).length ? (
                  <p className="text-xs text-[#697586]">No verified praise aspects yet.</p>
                ) : (
                  <div className="space-y-1.5 text-xs">
                    {insights.verified_pros.map((pro: any) => (
                      <button
                        key={pro.aspect}
                        type="button"
                        onClick={() => setSelectedTopic(pro.keyword)}
                        className="w-full text-left p-2 bg-white border border-[#E4E7EC] hover:border-[#198754] rounded block"
                      >
                        <div className="font-semibold text-[#20252D]">
                          {pro.aspect} ({pro.count})
                        </div>
                        <div className="text-[#697586] line-clamp-1 mt-0.5">"{pro.example_quote}"</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-3.5 bg-[#D94343]/[0.04] border border-[#D94343]/20 rounded space-y-2">
                <div className="text-sm font-bold text-[#D94343] flex items-center gap-1.5">
                  <ThumbsDown className="w-4 h-4" /> Common Product Complaints
                </div>
                {!(insights.product_cons || []).length ? (
                  <p className="text-xs text-[#697586]">No recurring product complaints recorded.</p>
                ) : (
                  <div className="space-y-1.5 text-xs">
                    {insights.product_cons.map((con: any) => (
                      <button
                        key={con.aspect}
                        type="button"
                        onClick={() => setSelectedTopic(con.keyword)}
                        className="w-full text-left p-2 bg-white border border-[#E4E7EC] hover:border-[#D94343] rounded block"
                      >
                        <div className="font-semibold text-[#20252D]">
                          {con.aspect} ({con.count})
                        </div>
                        <div className="text-[#697586] line-clamp-1 mt-0.5">"{con.example_quote}"</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-3.5 bg-[#F5F6F8] border border-[#E4E7EC] rounded space-y-2">
                <div className="text-sm font-bold text-[#20252D] flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-[#E99A20]" /> Seller & Delivery Notes
                </div>
                {!(insights.delivery_seller_cons || []).length ? (
                  <p className="text-xs text-[#697586]">No delivery or packaging issues reported separately.</p>
                ) : (
                  <div className="space-y-1.5 text-xs">
                    {insights.delivery_seller_cons.map((d: any) => (
                      <button
                        key={d.aspect}
                        type="button"
                        onClick={() => setSelectedTopic(d.keyword)}
                        className="w-full text-left p-2 bg-white border border-[#E4E7EC] hover:border-[#E99A20] rounded block"
                      >
                        <div className="font-semibold text-[#20252D]">
                          {d.aspect} ({d.count})
                        </div>
                        <div className="text-[#697586] line-clamp-1 mt-0.5">"{d.example_quote}"</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Ask About This Product (Grounded Review Q&A) */}
          <div className="p-4 bg-[#F5F6F8] border border-[#E4E7EC] rounded space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-bold text-[#20252D] flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-[#2457D6]" /> Ask About This Product
              </div>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {(data.topics || []).slice(0, 3).map((t: any) => (
                  <button
                    key={t.topic}
                    type="button"
                    onClick={() => handleAskQuestion(`How is the ${t.topic.toLowerCase()}?`)}
                    className="px-2.5 py-1 bg-white border border-[#E4E7EC] hover:border-[#2457D6] rounded text-[#20252D]"
                  >
                    How is {t.topic.toLowerCase()}?
                  </button>
                ))}
              </div>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAskQuestion();
              }}
              className="flex flex-col sm:flex-row gap-2 text-sm"
            >
              <input
                type="text"
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                placeholder="Ask buyers anything (e.g., How is the battery life? Is it comfortable?)..."
                className="flex-1 px-3.5 py-2.5 bg-white border border-[#E4E7EC] rounded focus:outline-none focus:border-[#2457D6]"
              />
              <button
                type="submit"
                disabled={qaLoading || !questionInput.trim()}
                className="btn-primary px-4 py-2.5 text-sm shrink-0 disabled:opacity-50"
              >
                {qaLoading ? "Searching reviews..." : "Ask Reviews"}
              </button>
            </form>
            {qaResult && (
              <div className="p-3 bg-white border border-[#E4E7EC] rounded space-y-2 text-xs">
                <div className="font-semibold text-[#20252D]">{qaResult.summary}</div>
                {(qaResult.excerpts || []).map((ex: any) => (
                  <div key={ex.review_id} className="p-2.5 bg-[#F5F6F8] border border-[#E4E7EC] rounded">
                    <div className="flex items-center gap-2 mb-1">
                      {ex.rating != null && (
                        <span className="px-1.5 py-0.5 bg-[#198754] text-white font-bold rounded text-[10px]">
                          {ex.rating}★
                        </span>
                      )}
                      <span className="font-semibold text-[#20252D]">{ex.marketplace_name}</span>
                      {ex.verified_purchase && (
                        <span className="text-[#198754] font-medium">Verified Buyer</span>
                      )}
                    </div>
                    <p className="text-[#20252D] leading-relaxed">"{ex.review_text}"</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Review Filters Strip */}
          <div className="pt-4 border-t border-[#E4E7EC] flex flex-wrap items-center justify-between gap-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setRatingFilter(null);
                  setVerifiedOnly(false);
                  setSentimentFilter("");
                  setSuspiciousOnly(false);
                  setSelectedTopic("");
                }}
                className={`px-3.5 py-2 rounded border ${
                  !ratingFilter && !verifiedOnly && !sentimentFilter && !suspiciousOnly && !selectedTopic
                    ? "bg-[#20252D] text-white border-[#20252D]"
                    : "bg-white text-[#20252D] border-[#E4E7EC]"
                }`}
              >
                All reviews
              </button>
              <button
                type="button"
                onClick={() => setVerifiedOnly((v) => !v)}
                className={`px-3.5 py-2 rounded border inline-flex items-center gap-1.5 ${
                  verifiedOnly ? "bg-[#198754] text-white border-[#198754]" : "bg-white text-[#20252D] border-[#E4E7EC]"
                }`}
              >
                <CheckCircle2 className="w-4 h-4" /> Verified purchases
              </button>
              <button
                type="button"
                onClick={() => setSentimentFilter((s) => (s === "positive" ? "" : "positive"))}
                className={`px-3.5 py-2 rounded border ${
                  sentimentFilter === "positive" ? "bg-[#2457D6] text-white border-[#2457D6]" : "bg-white text-[#20252D] border-[#E4E7EC]"
                }`}
              >
                Positive
              </button>
              <button
                type="button"
                onClick={() => setSentimentFilter((s) => (s === "negative" ? "" : "negative"))}
                className={`px-3.5 py-2 rounded border ${
                  sentimentFilter === "negative" ? "bg-[#D94343] text-white border-[#D94343]" : "bg-white text-[#20252D] border-[#E4E7EC]"
                }`}
              >
                Critical
              </button>
              {isManager && (
                <button
                  type="button"
                  onClick={() => setSuspiciousOnly((v) => !v)}
                  className={`px-3.5 py-2 rounded border ${
                    suspiciousOnly ? "bg-[#E99A20] text-white border-[#E99A20]" : "bg-white text-[#20252D] border-[#E4E7EC]"
                  }`}
                >
                  Suspicious patterns
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-[#697586] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={reviewSearch}
                  onChange={(e) => setReviewSearch(e.target.value)}
                  placeholder="Search inside reviews..."
                  className="pl-9 pr-3 py-2 border border-[#E4E7EC] rounded bg-[#F5F6F8] focus:bg-white focus:outline-none"
                />
              </div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="px-3.5 py-2 border border-[#E4E7EC] rounded bg-white"
              >
                <option value="retrieved_at">Most recent</option>
                <option value="helpful_votes">Most helpful</option>
                {isManager && <option value="risk_score">Highest risk score</option>}
                <option value="rating">Highest rating</option>
              </select>
            </div>
          </div>
        </div>

        {/* Review Cards List */}
        <div>
          <div className="px-5 py-2 bg-[#F5F6F8] border-b border-[#E4E7EC] text-xs text-[#697586]">
            {reviewsLoading ? "Filtering reviews..." : `Showing ${reviewsData?.total ?? 0} matching review(s)`}
          </div>
          {!reviewsData?.items?.length ? (
            <div className="p-6 text-xs text-[#697586]">
              No reviews match the selected filters for this product.
            </div>
          ) : (
            reviewsData.items.map((rev) => <ReviewCard key={rev.id} review={rev} showProduct={false} />)
          )}
        </div>
      </section>

      {/* Cross-Platform Review Comparison Panels */}
      <section className="bg-white border border-[#E4E7EC] rounded p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#20252D]">Cross-Marketplace Review Comparison</h2>
          <Link to={`/trust-intelligence?product_id=${data.product.id}`} className="text-xs text-[#2457D6] hover:underline">
            Open Full Comparison View
          </Link>
        </div>
        {data.discrepancy_indicators.length > 0 && (
          <div className="p-3 bg-[#E99A20]/10 border border-[#E99A20]/30 rounded text-xs text-[#20252D] space-y-1">
            {data.discrepancy_indicators.map((d: string, i: number) => (
              <div key={i} className="flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-[#E99A20] shrink-0" />
                <span>{d}</span>
              </div>
            ))}
          </div>
        )}
        {data.cross_platform_reviews.length === 0 ? (
          <p className="text-xs text-[#697586]">No cross-platform reviews recorded for this product yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {data.cross_platform_reviews.map((row: any) => (
              <div key={row.marketplace} className="p-4 border border-[#E4E7EC] rounded space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-[#20252D]">{row.marketplace}</span>
                  <span className="px-2 py-0.5 bg-[#198754] text-white font-bold rounded">
                    {row.avg_rating ?? "N/A"} ★
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1 text-[#697586]">
                  <span>Reviews: <strong className="text-[#20252D]">{row.review_count}</strong></span>
                  {isManager && (
                    <span>Suspicious: <strong className="text-[#D94343]">{row.suspicious_pct}%</strong></span>
                  )}
                  <span>5★ share: <strong className="text-[#20252D]">{row["5_star_pct"]}%</strong></span>
                  <span>Verified: <strong className="text-[#20252D]">{row.verified_purchase_pct ?? "N/A"}%</strong></span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Image Zoom Modal */}
      {zoomed && gallerySlides[galleryIdx] && (
        <div
          className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4"
          onClick={() => setZoomed(false)}
        >
          <div className="bg-white p-4 rounded max-w-2xl max-h-[85vh] overflow-auto">
            <img src={gallerySlides[galleryIdx]} alt={data.product.canonical_name} className="max-h-[75vh] object-contain" />
          </div>
        </div>
      )}
    </div>
  );
}
