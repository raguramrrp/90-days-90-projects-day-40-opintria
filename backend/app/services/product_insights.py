from collections import Counter
from typing import Any, Dict, List, Optional, Tuple

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sqlalchemy.orm import Session

from app.matching.identity import normalize_text
from app.models.entities import (
    Marketplace,
    MarketplaceListing,
    Prediction,
    PriceObservation,
    Product,
    Review,
)

PRODUCT_ASPECT_KEYWORDS: Dict[str, List[str]] = {
    "Battery life": ["battery", "charge", "charging", "hours", "backup"],
    "Sound quality": ["sound", "audio", "vocal", "bass", "noise cancellation", "anc", "mic", "call quality"],
    "Build quality": ["build", "plastic", "hinge", "steel", "solid", "sturdy", "finish", "design", "metal"],
    "Comfort & fit": ["comfort", "comfortable", "earcup", "fit", "weight", "light", "cushion", "ergonomic"],
    "Durability": ["durable", "durability", "month", "year", "peeling", "scratch", "broken", "leak"],
    "Performance": ["performance", "fast", "smooth", "warm", "heat", "speed", "scroll", "lag", "responsive"],
    "Display": ["display", "screen", "amoled", "brightness", "sunlight", "refresh"],
    "Camera": ["camera", "photo", "video", "skin tone", "lens", "shot"],
    "Value for money": ["value", "price", "worth", "expensive", "budget", "affordable"],
    "Ingredients & feel": ["skin", "serum", "absorb", "texture", "fragrance", "sticky", "glow", "acne"],
}

DELIVERY_SELLER_KEYWORDS: Dict[str, List[str]] = {
    "Delivery & shipping": ["delivery", "shipping", "arrived", "late", "delay", "courier", "dispatch"],
    "Packaging & condition": ["box", "package", "packaging", "seal", "damaged", "dent", "tampered", "missing"],
    "Seller & support": ["seller", "refund", "return", "replacement", "warranty", "customer care"],
}


def compute_product_insights(
    rev_rows: List[Tuple[Review, Optional[Prediction], Optional[Marketplace]]],
    offers: Optional[List[Dict[str, Any]]] = None,
    history_points: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """Compute grounded shopper insights strictly from stored reviews and prices."""
    ratings = [r.rating for r, _p, _m in rev_rows if r.rating is not None]
    raw_avg = round(sum(ratings) / len(ratings), 2) if ratings else None

    verified_low_risk_ratings = [
        r.rating
        for r, p, _m in rev_rows
        if r.rating is not None
        and (r.verified_purchase is True)
        and (p is None or p.risk_score < 60)
    ]
    if verified_low_risk_ratings:
        verified_adjusted_rating = round(sum(verified_low_risk_ratings) / len(verified_low_risk_ratings), 2)
    else:
        low_risk_only = [
            r.rating
            for r, p, _m in rev_rows
            if r.rating is not None and (p is None or p.risk_score < 60)
        ]
        verified_adjusted_rating = round(sum(low_risk_only) / len(low_risk_only), 2) if low_risk_only else None

    rating_gap = (
        round(raw_avg - verified_adjusted_rating, 2)
        if raw_avg is not None and verified_adjusted_rating is not None
        else 0.0
    )

    total = len(rev_rows)
    susp_count = sum(1 for _r, p, _m in rev_rows if p and p.risk_score >= 30)
    susp_pct = round((susp_count / total) * 100, 1) if total else 0.0

    # Plain-English shopper trust notice only when suspicious patterns or inflation exist
    trust_notice = None
    if total >= 3:
        if rating_gap >= 0.45 and verified_adjusted_rating is not None:
            trust_notice = (
                f"Unverified or repetitive high ratings slightly inflate the raw {raw_avg}★ average; "
                f"verified buyers rate this {verified_adjusted_rating}★."
            )
        elif susp_pct >= 30.0:
            trust_notice = (
                f"{susp_pct}% of stored reviews show repetitive phrasing or timing patterns; "
                "prioritize verified purchase feedback below."
            )

    # Strictly prefer verified low-risk reviews for "What Verified Buyers Praise"
    verified_positive = [
        r
        for r, p, _m in rev_rows
        if r.sentiment == "positive" and r.verified_purchase is True and (p is None or p.risk_score < 60)
    ]
    positive_pool = verified_positive or [
        r for r, p, _m in rev_rows if r.sentiment == "positive" and (p is None or p.risk_score < 60)
    ]
    verified_pros = _extract_aspect_counts(positive_pool, PRODUCT_ASPECT_KEYWORDS)
    product_cons = _extract_aspect_counts(
        [r for r, _p, _m in rev_rows if r.sentiment == "negative"],
        PRODUCT_ASPECT_KEYWORDS,
    )
    delivery_seller_cons = _extract_aspect_counts(
        [r for r, _p, _m in rev_rows if r.sentiment == "negative"],
        DELIVERY_SELLER_KEYWORDS,
    )

    price_signal = _compute_price_signal(offers or [], history_points or [])

    return {
        "verified_adjusted_rating": verified_adjusted_rating,
        "verified_rating_sample_size": len(verified_low_risk_ratings),
        "raw_vs_verified_gap": rating_gap,
        "trust_notice": trust_notice,
        "verified_pros": verified_pros[:4],
        "product_cons": product_cons[:4],
        "delivery_seller_cons": delivery_seller_cons[:3],
        "price_signal": price_signal,
    }


def _extract_aspect_counts(
    reviews: List[Review],
    aspect_map: Dict[str, List[str]],
) -> List[Dict[str, Any]]:
    results = []
    for label, keywords in aspect_map.items():
        matched = [r for r in reviews if any(kw in r.review_text.lower() for kw in keywords)]
        if matched:
            matched.sort(
                key=lambda r: (1 if r.verified_purchase is True else 0, r.helpful_votes or 0),
                reverse=True,
            )
            sample_snippet = matched[0].review_text.strip()
            if len(sample_snippet) > 130:
                sample_snippet = sample_snippet[:127].rstrip() + "..."
            results.append(
                {
                    "aspect": label,
                    "keyword": keywords[0],
                    "count": len(matched),
                    "example_quote": sample_snippet,
                }
            )
    results.sort(key=lambda x: x["count"], reverse=True)
    return results


def _compute_price_signal(
    offers: List[Dict[str, Any]],
    history_points: List[Dict[str, Any]],
) -> Dict[str, Any]:
    if not offers:
        return {
            "status": "unavailable",
            "label": "No active offers",
            "detail": "No verified store offers recorded yet.",
        }

    current_lowest = min(o["effective_price"] for o in offers)
    currency = offers[0].get("currency", "INR")
    hist_prices = [h["effective_price"] for h in history_points if h.get("effective_price") is not None]

    if len(hist_prices) < 2:
        return {
            "status": "single_observation",
            "label": "Latest store check",
            "detail": f"Current best price is {currency} {current_lowest:,.0f}. Only one historical snapshot is stored per listing so far.",
        }

    hist_min = min(hist_prices)
    hist_max = max(hist_prices)
    if current_lowest <= hist_min * 1.01:
        savings = round(hist_max - current_lowest, 2)
        detail = (
            f"Matches the lowest recorded price ({currency} {hist_min:,.0f})"
            + (f" — {currency} {savings:,.0f} below peak observed price." if savings > 0 else ".")
        )
        return {"status": "buy_now", "label": "Lowest observed price", "detail": detail}

    diff = round(current_lowest - hist_min, 2)
    return {
        "status": "wait",
        "label": f"{currency} {diff:,.0f} above low",
        "detail": f"Recorded price went as low as {currency} {hist_min:,.0f} previously. Consider setting a target price alert.",
    }


def answer_product_question(db: Session, product_id: int, question: str) -> Dict[str, Any]:
    """Answer a buyer question strictly from matching stored reviews using TF-IDF + keyword similarity."""
    clean_q = (question or "").strip()
    if len(clean_q) < 2:
        return {
            "question": clean_q,
            "summary": "Please enter a specific question (e.g., battery life, comfort, sound quality, delivery).",
            "matched_count": 0,
            "excerpts": [],
        }

    rows = (
        db.query(Review, Prediction, Marketplace)
        .outerjoin(Prediction, Prediction.review_id == Review.id)
        .join(Marketplace, Marketplace.id == Review.marketplace_id)
        .filter(Review.product_id == product_id)
        .order_by(Review.helpful_votes.desc(), Review.review_date.desc())
        .all()
    )
    if not rows:
        return {
            "question": clean_q,
            "summary": "No customer reviews have been stored for this product yet.",
            "matched_count": 0,
            "excerpts": [],
        }

    texts = [r.review_text for r, _p, _m in rows]
    vec = TfidfVectorizer(ngram_range=(1, 2), stop_words="english")
    try:
        mat = vec.fit_transform([clean_q] + texts)
        sims = cosine_similarity(mat[0:1], mat[1:]).flatten()
    except ValueError:
        sims = [0.0] * len(rows)

    q_tokens = {t for t in normalize_text(clean_q).split() if len(t) >= 3}
    # Expand synonym hints for common shopper intents
    expanded_tokens = set(q_tokens)
    for _aspect, kws in {**PRODUCT_ASPECT_KEYWORDS, **DELIVERY_SELLER_KEYWORDS}.items():
        if any(tok in kw or kw in clean_q.lower() for tok in q_tokens for kw in kws):
            expanded_tokens.update(kws)

    scored_matches: List[Tuple[float, Review, Optional[Prediction], Marketplace]] = []
    for idx, (rev, pred, mkt) in enumerate(rows):
        sim = float(sims[idx]) if idx < len(sims) else 0.0
        rev_lower = rev.review_text.lower()
        kw_hits = sum(1 for kw in expanded_tokens if kw in rev_lower)
        relevance = sim + (0.18 * min(kw_hits, 3))
        # Slight tie-break boost for verified, low-risk reviews (never suppresses genuine critical feedback)
        if relevance > 0.05:
            if rev.verified_purchase is True:
                relevance += 0.04
            if pred and pred.risk_score >= 60:
                relevance -= 0.08
            scored_matches.append((relevance, rev, pred, mkt))

    scored_matches.sort(key=lambda x: x[0], reverse=True)
    top = scored_matches[:4]

    if not top:
        return {
            "question": clean_q,
            "summary": f"No stored customer reviews for this product specifically mention \"{clean_q}\".",
            "matched_count": 0,
            "excerpts": [],
        }

    ratings = [rev.rating for _s, rev, _p, _m in scored_matches if rev.rating is not None]
    sentiments = Counter(rev.sentiment for _s, rev, _p, _m in scored_matches)
    avg_topic_rating = round(sum(ratings) / len(ratings), 1) if ratings else None

    summary_parts = [f"Found {len(scored_matches)} matching customer review(s)"]
    if sentiments["positive"] or sentiments["negative"]:
        summary_parts.append(f"({sentiments['positive']} positive, {sentiments['negative']} critical)")
    if avg_topic_rating is not None:
        summary_parts.append(f"with an average rating of {avg_topic_rating}★ on those reviews.")
    else:
        summary_parts.append(".")

    excerpts = [
        {
            "review_id": rev.id,
            "review_text": rev.review_text,
            "rating": rev.rating,
            "marketplace_name": mkt.name,
            "verified_purchase": rev.verified_purchase,
            "sentiment": rev.sentiment,
            "review_date": (rev.review_date or rev.retrieved_at).isoformat(),
            "relevance_score": round(min(1.0, max(0.0, score)), 2),
        }
        for score, rev, _pred, mkt in top
    ]

    return {
        "question": clean_q,
        "summary": " ".join(summary_parts),
        "matched_count": len(scored_matches),
        "excerpts": excerpts,
    }


def compare_products_side_by_side(db: Session, product_ids: List[int]) -> Dict[str, Any]:
    """Build an honest side-by-side comparison of 2-3 products from stored records."""
    unique_ids = []
    for pid in product_ids:
        if pid not in unique_ids:
            unique_ids.append(pid)
    unique_ids = unique_ids[:3]

    items: List[Dict[str, Any]] = []
    for pid in unique_ids:
        prod = db.query(Product).filter(Product.id == pid).first()
        if not prod:
            continue

        listings = (
            db.query(MarketplaceListing, Marketplace)
            .join(Marketplace, Marketplace.id == MarketplaceListing.marketplace_id)
            .filter(MarketplaceListing.product_id == prod.id)
            .all()
        )
        best_offer = None
        offer_list = []
        for lst, mkt in listings:
            po = (
                db.query(PriceObservation)
                .filter(PriceObservation.listing_id == lst.id)
                .order_by(PriceObservation.observed_at.desc())
                .first()
            )
            if po:
                eff = round(po.selling_price + po.shipping_price - po.coupon_discount, 2)
                offer_obj = {
                    "marketplace": mkt.name,
                    "seller": lst.seller_name or "Unavailable",
                    "effective_price": eff,
                    "mrp": po.listed_price,
                    "currency": po.currency,
                }
                offer_list.append(offer_obj)
                if best_offer is None or eff < best_offer["effective_price"]:
                    best_offer = offer_obj

        rev_rows = (
            db.query(Review, Prediction, Marketplace)
            .outerjoin(Prediction, Prediction.review_id == Review.id)
            .join(Marketplace, Marketplace.id == Review.marketplace_id)
            .filter(Review.product_id == prod.id)
            .order_by(Review.review_date.desc())
            .all()
        )
        ratings = [r.rating for r, _p, _m in rev_rows if r.rating is not None]
        raw_rating = round(sum(ratings) / len(ratings), 2) if ratings else None
        ver_known = [r for r, _p, _m in rev_rows if r.verified_purchase is not None]
        verified_pct = (
            round((sum(1 for r in ver_known if r.verified_purchase) / len(ver_known)) * 100, 1)
            if ver_known
            else None
        )
        trust_vals = [max(0.0, 100.0 - p.risk_score) for _r, p, _m in rev_rows if p]
        trust_score = round(sum(trust_vals) / len(trust_vals), 1) if trust_vals else None

        insights = compute_product_insights(rev_rows, offers=offer_list)
        specs = {k: v for k, v in (prod.specifications or {}).items() if k != "gallery"}

        items.append(
            {
                "id": prod.id,
                "canonical_name": prod.canonical_name,
                "brand": prod.brand,
                "model": prod.model,
                "category": prod.category,
                "image_url": prod.image_url,
                "specifications": specs,
                "lowest_price": best_offer["effective_price"] if best_offer else None,
                "currency": best_offer["currency"] if best_offer else "INR",
                "best_marketplace": best_offer["marketplace"] if best_offer else None,
                "marketplace_count": len({mkt.name for _lst, mkt in listings}),
                "raw_rating": raw_rating,
                "verified_adjusted_rating": insights["verified_adjusted_rating"],
                "verified_purchase_pct": verified_pct,
                "review_count": len(rev_rows),
                "trust_score": trust_score,
                "trust_notice": insights["trust_notice"],
                "verified_pros": insights["verified_pros"][:3],
                "product_cons": insights["product_cons"][:3],
                "delivery_seller_cons": insights["delivery_seller_cons"][:2],
            }
        )

    priced = [i for i in items if i["lowest_price"] is not None]
    trusted = [i for i in items if i["trust_score"] is not None]
    rated = [i for i in items if (i["verified_adjusted_rating"] or i["raw_rating"]) is not None]

    return {
        "products": items,
        "winners": {
            "best_price_product_id": min(priced, key=lambda x: x["lowest_price"])["id"] if len(priced) >= 2 else None,
            "highest_trust_product_id": max(trusted, key=lambda x: x["trust_score"])["id"] if len(trusted) >= 2 else None,
            "highest_rated_product_id": max(
                rated, key=lambda x: (x["verified_adjusted_rating"] or x["raw_rating"] or 0)
            )["id"] if len(rated) >= 2 else None,
        },
    }
