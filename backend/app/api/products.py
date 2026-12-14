from collections import Counter, defaultdict
from datetime import datetime, timezone
from statistics import median
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.services.exports import export_buyer_brief_pdf
from app.services.product_insights import (
    answer_product_question,
    compare_products_side_by_side,
    compute_product_insights,
)
from app.services.product_lookup import extract_text_from_screenshot, search_catalog_by_text_or_url
from app.matching.identity import extract_variant_attributes, match_product_identity
from app.models.entities import (
    Marketplace,
    MarketplaceListing,
    Notification,
    Prediction,
    PriceObservation,
    Product,
    ProductVariant,
    Review,
    TrackedProduct,
    User,
)
from app.schemas.common import (
    PriceObservationCreate,
    ProductMatchRequest,
    TrackProductRequest,
)

router = APIRouter(prefix="/api", tags=["Products & Price Intelligence"])


class ProductCreate(BaseModel):
    canonical_name: str = Field(..., min_length=2, max_length=255)
    brand: str = Field(..., min_length=1, max_length=120)
    model: Optional[str] = None
    category: str = Field(..., min_length=2, max_length=120)
    gtin: Optional[str] = None
    upc: Optional[str] = None
    ean: Optional[str] = None
    isbn: Optional[str] = None
    manufacturer_part_number: Optional[str] = None
    image_url: Optional[str] = None
    specifications: Dict[str, Any] = Field(default_factory=dict)
    variant_name: Optional[str] = None
    variant_attributes: Dict[str, Any] = Field(default_factory=dict)


@router.get("/products")
def list_products(
    search: Optional[str] = None,
    category: Optional[str] = None,
    brand: Optional[str] = None,
    db: Session = Depends(get_db),
):
    q = db.query(Product)
    if search:
        pat = f"%{search.strip()}%"
        q = q.filter(
            or_(
                Product.canonical_name.ilike(pat),
                Product.brand.ilike(pat),
                Product.model.ilike(pat),
                Product.gtin.ilike(pat),
                Product.upc.ilike(pat),
                Product.ean.ilike(pat),
                Product.category.ilike(pat),
            )
        )
    if category:
        q = q.filter(Product.category.ilike(f"%{category}%"))
    if brand:
        q = q.filter(Product.brand.ilike(f"%{brand}%"))

    products = q.order_by(Product.created_at.desc()).limit(100).all()
    items = []
    for p in products:
        listings = (
            db.query(MarketplaceListing, Marketplace)
            .join(Marketplace, Marketplace.id == MarketplaceListing.marketplace_id)
            .filter(MarketplaceListing.product_id == p.id)
            .all()
        )
        latest_price = None
        latest_currency = "INR"
        last_updated = p.created_at
        for lst, _mkt in listings:
            po = (
                db.query(PriceObservation)
                .filter(PriceObservation.listing_id == lst.id)
                .order_by(PriceObservation.observed_at.desc())
                .first()
            )
            if po:
                eff = po.selling_price + po.shipping_price - po.coupon_discount
                if latest_price is None or eff < latest_price:
                    latest_price = round(eff, 2)
                    latest_currency = po.currency
                    last_updated = po.observed_at

        rev_rows = (
            db.query(Review, Prediction)
            .outerjoin(Prediction, Prediction.review_id == Review.id)
            .filter(Review.product_id == p.id)
            .all()
        )
        ratings = [r.rating for r, _pr in rev_rows if r.rating is not None]
        avg_rating = round(sum(ratings) / len(ratings), 2) if ratings else None
        ver_low_risk = [
            r.rating
            for r, pr in rev_rows
            if r.rating is not None and r.verified_purchase is True and (pr is None or pr.risk_score < 60)
        ]
        verified_adjusted_rating = (
            round(sum(ver_low_risk) / len(ver_low_risk), 2) if ver_low_risk else avg_rating
        )
        trust_vals = [max(0.0, 100.0 - pr.risk_score) for _r, pr in rev_rows if pr]
        trust_score = round(sum(trust_vals) / len(trust_vals), 1) if trust_vals else None
        susp_count = sum(1 for _r, pr in rev_rows if pr and pr.risk_score >= 30)
        susp_pct = round((susp_count / len(rev_rows)) * 100, 1) if rev_rows else 0.0

        items.append(
            {
                "id": p.id,
                "canonical_name": p.canonical_name,
                "brand": p.brand,
                "model": p.model,
                "category": p.category,
                "gtin": p.gtin,
                "image_url": p.image_url,
                "variants": [
                    {"id": v.id, "variant_name": v.variant_name, "attributes": v.attributes}
                    for v in p.variants
                ],
                "marketplaces": list({mkt.name for _lst, mkt in listings}),
                "latest_verified_price": latest_price,
                "currency": latest_currency,
                "rating": avg_rating,
                "verified_adjusted_rating": verified_adjusted_rating,
                "review_count": len(rev_rows),
                "trust_score": trust_score,
                "suspicious_pct": susp_pct,
                "last_updated": last_updated.isoformat(),
            }
        )
    return {"total": len(items), "items": items}


@router.get("/products/compare")
def compare_products_endpoint(
    ids: str = Query(..., description="Comma-separated product IDs (e.g. 1,2)"),
    db: Session = Depends(get_db),
):
    try:
        parsed_ids = [int(x.strip()) for x in ids.split(",") if x.strip()]
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Product IDs must be comma-separated integers.") from exc
    if not parsed_ids:
        raise HTTPException(status_code=400, detail="Provide at least one product ID to compare.")
    return compare_products_side_by_side(db, parsed_ids)


@router.post("/products", status_code=201)
def create_product(payload: ProductCreate, db: Session = Depends(get_db)):
    prod = Product(
        canonical_name=payload.canonical_name.strip(),
        brand=payload.brand.strip(),
        model=payload.model.strip() if payload.model else None,
        category=payload.category.strip(),
        gtin=payload.gtin,
        upc=payload.upc,
        ean=payload.ean,
        isbn=payload.isbn,
        manufacturer_part_number=payload.manufacturer_part_number,
        image_url=payload.image_url,
        specifications=payload.specifications,
    )
    db.add(prod)
    db.flush()

    if payload.variant_name:
        attrs = extract_variant_attributes(payload.variant_name, payload.variant_attributes)
        var_id = "|".join(f"{k}={v}" for k, v in sorted(attrs.items())) or payload.variant_name.lower()
        db.add(
            ProductVariant(
                product_id=prod.id,
                variant_name=payload.variant_name.strip(),
                attributes=attrs,
                variant_identifier=var_id,
            )
        )
    db.commit()
    db.refresh(prod)
    return {"id": prod.id, "canonical_name": prod.canonical_name}


@router.post("/products/match")
def match_product(payload: ProductMatchRequest, db: Session = Depends(get_db)):
    cand = payload.candidate.model_dump()
    if payload.product_id:
        products = db.query(Product).filter(Product.id == payload.product_id).all()
    else:
        products = db.query(Product).all()

    matches = []
    for prod in products:
        variants = prod.variants or [None]
        for var in variants:
            existing_dict = {
                "canonical_name": f"{prod.canonical_name} {var.variant_name}" if var else prod.canonical_name,
                "brand": prod.brand,
                "model": prod.model,
                "gtin": prod.gtin,
                "upc": prod.upc,
                "ean": prod.ean,
                "isbn": prod.isbn,
                "manufacturer_part_number": prod.manufacturer_part_number,
                "variant_attributes": var.attributes if var else {},
            }
            res = match_product_identity(cand, existing_dict)
            if res["match_status"] != "no_match":
                matches.append(
                    {
                        "product_id": prod.id,
                        "canonical_name": prod.canonical_name,
                        "variant_id": var.id if var else None,
                        "variant_name": var.variant_name if var else "Default",
                        **res,
                    }
                )
    matches.sort(key=lambda m: m["match_confidence"], reverse=True)
    return {"candidate_title": cand["title"], "matches": matches[:10]}


@router.get("/products/{product_id}")
def get_product_detail(
    product_id: int,
    variant_id: Optional[int] = None,
    db: Session = Depends(get_db),
):
    prod = db.query(Product).filter(Product.id == product_id).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Product not found")

    listings_q = (
        db.query(MarketplaceListing, Marketplace, ProductVariant)
        .join(Marketplace, Marketplace.id == MarketplaceListing.marketplace_id)
        .outerjoin(ProductVariant, ProductVariant.id == MarketplaceListing.variant_id)
        .filter(MarketplaceListing.product_id == prod.id)
    )
    if variant_id:
        listings_q = listings_q.filter(MarketplaceListing.variant_id == variant_id)
    listings = listings_q.all()

    rev_rows = (
        db.query(Review, Prediction, Marketplace)
        .outerjoin(Prediction, Prediction.review_id == Review.id)
        .join(Marketplace, Marketplace.id == Review.marketplace_id)
        .filter(Review.product_id == prod.id)
        .order_by(Review.review_date.desc())
        .all()
    )

    total_reviews = len(rev_rows)
    ratings = [r.rating for r, _p, _m in rev_rows if r.rating is not None]
    avg_rating = round(sum(ratings) / len(ratings), 2) if ratings else None
    rating_dist = {str(star): sum(1 for rt in ratings if round(rt) == star) for star in range(1, 6)}

    verified_known = [r for r, _p, _m in rev_rows if r.verified_purchase is not None]
    verified_pct = (
        round((sum(1 for r in verified_known if r.verified_purchase) / len(verified_known)) * 100, 1)
        if verified_known
        else None
    )

    suspicious_count = sum(1 for _r, p, _m in rev_rows if p and p.risk_score >= 30)
    suspicious_pct = round((suspicious_count / total_reviews) * 100, 1) if total_reviews else 0.0
    trust_scores = [max(0.0, 100.0 - p.risk_score) for _r, p, _m in rev_rows if p]
    overall_trust_score = round(sum(trust_scores) / len(trust_scores), 1) if trust_scores else None

    # Cross-platform review comparison
    by_marketplace = defaultdict(list)
    for r, p, m in rev_rows:
        by_marketplace[m.name].append((r, p))

    marketplace_review_comparison = []
    discrepancies = []
    platform_avgs = {}
    for m_name, items in by_marketplace.items():
        m_ratings = [r.rating for r, _p in items if r.rating is not None]
        m_total = len(items)
        m_avg = round(sum(m_ratings) / len(m_ratings), 2) if m_ratings else None
        if m_avg is not None:
            platform_avgs[m_name] = m_avg
        m_susp = sum(1 for _r, p in items if p and p.risk_score >= 30)
        m_ver = [r for r, _p in items if r.verified_purchase is not None]
        star_pcts = {
            f"{s}_star_pct": round((sum(1 for rt in m_ratings if round(rt) == s) / max(1, len(m_ratings))) * 100, 1)
            for s in range(1, 6)
        }
        sentiments = Counter(r.sentiment for r, _p in items)
        most_recent = max((r.review_date or r.retrieved_at) for r, _p in items)
        marketplace_review_comparison.append(
            {
                "marketplace": m_name,
                "review_count": m_total,
                "avg_rating": m_avg,
                "suspicious_pct": round((m_susp / max(1, m_total)) * 100, 1),
                "verified_purchase_pct": (
                    round((sum(1 for r in m_ver if r.verified_purchase) / len(m_ver)) * 100, 1)
                    if m_ver
                    else None
                ),
                "sentiment_breakdown": dict(sentiments),
                "most_recent_review": most_recent.isoformat(),
                **star_pcts,
            }
        )

    if len(platform_avgs) >= 2:
        max_p = max(platform_avgs.items(), key=lambda x: x[1])
        min_p = min(platform_avgs.items(), key=lambda x: x[1])
        if max_p[1] - min_p[1] >= 0.9:
            discrepancies.append(
                f"Rating divergence detected: {max_p[0]} averages {max_p[1]} vs {min_p[0]} at {min_p[1]} (risk indicator requiring investigation)."
            )
    for row in marketplace_review_comparison:
        if row["suspicious_pct"] >= 35 and row["review_count"] >= 3:
            discrepancies.append(
                f"{row['marketplace']} shows elevated suspicious pattern rate ({row['suspicious_pct']}% across {row['review_count']} reviews)."
            )

    TOPIC_KEYWORDS = {
        "Battery life": ["battery", "charge", "charging", "hours"],
        "Sound quality": ["sound", "audio", "vocal", "bass", "noise cancellation", "anc"],
        "Build quality": ["build", "plastic", "hinge", "steel", "solid", "sturdy", "finish"],
        "Comfort": ["comfort", "comfortable", "earcup", "fit", "weight", "light"],
        "Durability": ["durable", "durability", "month", "year", "peeling", "scratch"],
        "Performance": ["performance", "fast", "smooth", "warm", "speed", "scroll"],
        "Display": ["display", "screen", "amoled", "brightness", "sunlight"],
        "Camera": ["camera", "photo", "video", "skin tone"],
        "Packaging": ["box", "package", "packaging", "cable"],
        "Value for money": ["value", "price", "worth"],
        "Delivery": ["delivery", "shipping", "arrived", "late"],
    }
    topics = []
    for label, keywords in TOPIC_KEYWORDS.items():
        matched = [r for r, _p, _m in rev_rows if any(kw in r.review_text.lower() for kw in keywords)]
        if matched:
            topics.append(
                {
                    "topic": label,
                    "keyword": keywords[0],
                    "count": len(matched),
                    "positive_count": sum(1 for r in matched if r.sentiment == "positive"),
                    "negative_count": sum(1 for r in matched if r.sentiment == "negative"),
                }
            )
    topics.sort(key=lambda t: t["count"], reverse=True)
    rec_pct = (
        round((sum(1 for rt in ratings if rt >= 4.0) / len(ratings)) * 100, 1)
        if ratings
        else None
    )

    offer_summaries = []
    history_summaries = []
    for lst, _mkt, _var in listings:
        obs_list = (
            db.query(PriceObservation)
            .filter(PriceObservation.listing_id == lst.id)
            .order_by(PriceObservation.observed_at.desc())
            .all()
        )
        if obs_list:
            latest_obs = obs_list[0]
            offer_summaries.append(
                {
                    "effective_price": round(latest_obs.selling_price + latest_obs.shipping_price - latest_obs.coupon_discount, 2),
                    "currency": latest_obs.currency,
                }
            )
            for obs in obs_list[:30]:
                history_summaries.append(
                    {"effective_price": round(obs.selling_price + obs.shipping_price - obs.coupon_discount, 2)}
                )

    insights = compute_product_insights(rev_rows, offers=offer_summaries, history_points=history_summaries)

    return {
        "product": {
            "id": prod.id,
            "canonical_name": prod.canonical_name,
            "brand": prod.brand,
            "model": prod.model,
            "category": prod.category,
            "gtin": prod.gtin,
            "upc": prod.upc,
            "ean": prod.ean,
            "manufacturer_part_number": prod.manufacturer_part_number,
            "image_url": prod.image_url,
            "specifications": prod.specifications,
        },
        "variants": [
            {"id": v.id, "variant_name": v.variant_name, "attributes": v.attributes}
            for v in prod.variants
        ],
        "listings": [
            {
                "id": lst.id,
                "marketplace_code": mkt.code,
                "marketplace_name": mkt.name,
                "variant_id": var.id if var else None,
                "variant_name": var.variant_name if var else "Standard",
                "seller_name": lst.seller_name or "Unavailable",
                "listing_title": lst.listing_title,
                "product_url": lst.product_url,
                "platform_rating": lst.platform_rating,
                "platform_review_count": lst.platform_review_count,
                "match_confidence": lst.match_confidence,
                "match_status": lst.match_status,
                "match_evidence": lst.match_evidence,
                "last_verified_at": lst.last_verified_at.isoformat(),
            }
            for lst, mkt, var in listings
        ],
        "review_overview": {
            "total_reviews": total_reviews,
            "average_rating": avg_rating,
            "verified_adjusted_rating": insights["verified_adjusted_rating"],
            "rating_distribution": rating_dist,
            "verified_purchase_pct": verified_pct,
            "suspicious_review_pct": suspicious_pct,
            "recommendation_pct": rec_pct,
        },
        "topics": topics,
        "insights": insights,
        "trust_assessment": {
            "overall_trust_score": overall_trust_score,
            "suspicious_proportion_pct": suspicious_pct,
            "source_coverage_count": len(by_marketplace),
        },
        "cross_platform_reviews": marketplace_review_comparison,
        "discrepancy_indicators": discrepancies,
    }


class AskProductRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=400)


@router.post("/products/{product_id}/ask")
def ask_about_product(
    product_id: int,
    payload: AskProductRequest,
    db: Session = Depends(get_db),
):
    prod = db.query(Product).filter(Product.id == product_id).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Product not found")
    return answer_product_question(db, product_id, payload.question)


@router.get("/products/{product_id}/buyer-brief.pdf")
def download_buyer_brief_pdf(product_id: int, db: Session = Depends(get_db)):
    detail = get_product_detail(product_id=product_id, db=db)
    price_cmp = get_price_comparison(product_id=product_id, db=db)
    prod = detail["product"]
    rev = detail["review_overview"]
    ins = detail["insights"]

    summary_rows = [
        ["Model", prod.get("model") or "Not specified"],
        ["Raw Customer Rating", f"{rev.get('average_rating') or 'N/A'} / 5 ({rev.get('total_reviews', 0)} reviews)"],
        [
            "Verified Buyer Rating",
            f"{ins.get('verified_adjusted_rating') or 'N/A'} / 5"
            + (f" ({rev.get('verified_purchase_pct')}% verified)" if rev.get("verified_purchase_pct") is not None else ""),
        ],
        [
            "Best Store Offer",
            (
                f"{price_cmp['offers'][0]['currency']} {price_cmp['summary']['lowest_effective_price']:,.2f} on {price_cmp['offers'][0]['marketplace']}"
                if price_cmp.get("offers")
                else "No store offers recorded"
            ),
        ],
        ["Price Timing", ins.get("price_signal", {}).get("detail", "No timing signal available")],
    ]
    pdf_bytes = export_buyer_brief_pdf(
        product_name=prod["canonical_name"],
        brand=prod["brand"],
        category=prod["category"],
        summary_rows=summary_rows,
        offers=price_cmp.get("offers", []),
        pros=ins.get("verified_pros", []),
        cons=ins.get("product_cons", []),
        delivery_cons=ins.get("delivery_seller_cons", []),
        trust_notice=ins.get("trust_notice"),
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="opintria_buyer_brief_{product_id}.pdf"'},
    )


@router.get("/products/{product_id}/price-comparison")
def get_price_comparison(
    product_id: int,
    variant_id: Optional[int] = None,
    db: Session = Depends(get_db),
):
    prod = db.query(Product).filter(Product.id == product_id).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Product not found")

    q = (
        db.query(MarketplaceListing, Marketplace, ProductVariant)
        .join(Marketplace, Marketplace.id == MarketplaceListing.marketplace_id)
        .outerjoin(ProductVariant, ProductVariant.id == MarketplaceListing.variant_id)
        .filter(MarketplaceListing.product_id == prod.id)
    )
    if variant_id:
        q = q.filter(MarketplaceListing.variant_id == variant_id)
    listings = q.all()

    offers = []
    history_points = []
    for lst, mkt, var in listings:
        obs_list = (
            db.query(PriceObservation)
            .filter(PriceObservation.listing_id == lst.id)
            .order_by(PriceObservation.observed_at.desc())
            .all()
        )
        if not obs_list:
            continue
        latest = obs_list[0]
        discount_amount = max(0.0, latest.listed_price - latest.selling_price)
        discount_pct = round((discount_amount / latest.listed_price) * 100, 1) if latest.listed_price > 0 else 0.0
        effective_price = round(latest.selling_price + latest.shipping_price - latest.coupon_discount, 2)

        # Product trust score for this listing's marketplace reviews
        m_preds = (
            db.query(Prediction.risk_score)
            .join(Review, Review.id == Prediction.review_id)
            .filter(Review.product_id == prod.id, Review.marketplace_id == mkt.id)
            .all()
        )
        trust_score = (
            round(sum(max(0.0, 100.0 - r[0]) for r in m_preds) / len(m_preds), 1)
            if m_preds
            else None
        )

        offers.append(
            {
                "listing_id": lst.id,
                "marketplace": mkt.name,
                "marketplace_code": mkt.code,
                "product_title": lst.listing_title,
                "variant": var.variant_name if var else "Standard",
                "seller": lst.seller_name or "Unavailable",
                "mrp": latest.listed_price,
                "current_price": latest.selling_price,
                "discount_amount": round(discount_amount, 2),
                "discount_pct": discount_pct,
                "shipping": latest.shipping_price,
                "coupon_discount": latest.coupon_discount,
                "offer_conditions": latest.offer_conditions,
                "effective_price": effective_price,
                "currency": latest.currency,
                "availability": latest.availability,
                "platform_rating": lst.platform_rating,
                "review_count": lst.platform_review_count,
                "trust_score": trust_score,
                "last_updated": latest.observed_at.isoformat(),
                "source_reference": latest.source_reference,
                "match_confidence": lst.match_confidence,
            }
        )

        for obs in obs_list[:30]:
            history_points.append(
                {
                    "marketplace": mkt.name,
                    "observed_at": obs.observed_at.isoformat(),
                    "effective_price": round(obs.selling_price + obs.shipping_price - obs.coupon_discount, 2),
                    "selling_price": obs.selling_price,
                }
            )

    effective_prices = [o["effective_price"] for o in offers]
    summary = {
        "lowest_effective_price": min(effective_prices) if effective_prices else None,
        "highest_effective_price": max(effective_prices) if effective_prices else None,
        "median_effective_price": round(median(effective_prices), 2) if effective_prices else None,
        "price_spread": round(max(effective_prices) - min(effective_prices), 2) if len(effective_prices) >= 2 else 0.0,
        "offer_count": len(offers),
    }

    history_points.sort(key=lambda h: h["observed_at"])
    return {
        "product": {"id": prod.id, "canonical_name": prod.canonical_name, "brand": prod.brand},
        "summary": summary,
        "offers": sorted(offers, key=lambda o: o["effective_price"]),
        "price_history": history_points,
    }


@router.post("/products/price-observations", status_code=201)
def add_price_observation(payload: PriceObservationCreate, db: Session = Depends(get_db)):
    listing = db.query(MarketplaceListing).filter(MarketplaceListing.id == payload.listing_id).first()
    if not listing:
        raise HTTPException(status_code=404, detail="Marketplace listing not found")

    obs = PriceObservation(
        listing_id=listing.id,
        listed_price=payload.listed_price,
        selling_price=payload.selling_price,
        shipping_price=payload.shipping_price,
        coupon_discount=payload.coupon_discount,
        offer_conditions=payload.offer_conditions,
        currency=payload.currency,
        availability=payload.availability,
        source_reference=payload.source_reference,
    )
    db.add(obs)
    db.flush()

    effective = payload.selling_price + payload.shipping_price - payload.coupon_discount
    tracked_rows = db.query(TrackedProduct).filter(TrackedProduct.product_id == listing.product_id).all()
    for tr in tracked_rows:
        if tr.target_price is not None and effective <= tr.target_price:
            db.add(
                Notification(
                    user_id=tr.user_id,
                    type="price_alert",
                    message=(
                        f"Target price reached for product #{listing.product_id}: "
                        f"{effective:.2f} {payload.currency} (target {tr.target_price:.2f})."
                    ),
                )
            )
    db.commit()
    return {"id": obs.id, "effective_price": round(effective, 2), "observed_at": obs.observed_at.isoformat()}


@router.get("/tracked-products")
def list_tracked_products(db: Session = Depends(get_db)):
    rows = (
        db.query(TrackedProduct, Product)
        .join(Product, Product.id == TrackedProduct.product_id)
        .order_by(TrackedProduct.created_at.desc())
        .all()
    )
    enriched = []
    for tp, p in rows:
        listings = db.query(MarketplaceListing).filter(MarketplaceListing.product_id == p.id).all()
        lowest_price = None
        currency = "INR"
        for lst in listings:
            po = (
                db.query(PriceObservation)
                .filter(PriceObservation.listing_id == lst.id)
                .order_by(PriceObservation.observed_at.desc())
                .first()
            )
            if po:
                eff = round(po.selling_price + po.shipping_price - po.coupon_discount, 2)
                if lowest_price is None or eff < lowest_price:
                    lowest_price = eff
                    currency = po.currency
        rev_ratings = [
            r.rating
            for r in db.query(Review).filter(Review.product_id == p.id, Review.rating.isnot(None)).all()
        ]
        avg_r = round(sum(rev_ratings) / len(rev_ratings), 1) if rev_ratings else None
        target_met = bool(tp.target_price is not None and lowest_price is not None and lowest_price <= tp.target_price)
        enriched.append(
            {
                "id": tp.id,
                "product_id": p.id,
                "product_name": p.canonical_name,
                "brand": p.brand,
                "image_url": p.image_url,
                "target_price": tp.target_price,
                "current_lowest_price": lowest_price,
                "currency": currency,
                "average_rating": avg_r,
                "target_met": target_met,
                "created_at": tp.created_at.isoformat(),
            }
        )
    return {"items": enriched}


@router.post("/tracked-products", status_code=201)
def track_product(payload: TrackProductRequest, db: Session = Depends(get_db)):
    prod = db.query(Product).filter(Product.id == payload.product_id).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Product not found")
    user = db.query(User).first()
    if not user:
        raise HTTPException(status_code=400, detail="No user account available")

    existing = (
        db.query(TrackedProduct)
        .filter(TrackedProduct.user_id == user.id, TrackedProduct.product_id == prod.id)
        .first()
    )
    if existing:
        existing.target_price = payload.target_price
        db.commit()
        return {"id": existing.id, "product_id": prod.id, "target_price": existing.target_price}

    tp = TrackedProduct(user_id=user.id, product_id=prod.id, target_price=payload.target_price)
    db.add(tp)
    db.commit()
    db.refresh(tp)
    return {"id": tp.id, "product_id": prod.id, "target_price": tp.target_price}


@router.delete("/tracked-products/{product_id}")
def untrack_product(product_id: int, db: Session = Depends(get_db)):
    deleted = db.query(TrackedProduct).filter(TrackedProduct.product_id == product_id).delete()
    db.commit()
    if not deleted:
        raise HTTPException(status_code=404, detail="Tracked product not found")
    return {"status": "removed", "product_id": product_id}


class LookupQueryRequest(BaseModel):
    query: str = Field(..., min_length=2, max_length=1000)


@router.post("/products/resolve-lookup")
def resolve_product_lookup(payload: LookupQueryRequest, db: Session = Depends(get_db)):
    return search_catalog_by_text_or_url(db, payload.query)


@router.post("/products/resolve-screenshot")
async def resolve_product_screenshot(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    filename = (file.filename or "screenshot.png").lower()
    allowed_exts = (".png", ".jpg", ".jpeg", ".webp", ".bmp")
    ext = next((e for e in allowed_exts if filename.endswith(e)), None)
    if not ext:
        raise HTTPException(status_code=400, detail="Supported image formats: PNG, JPG, JPEG, WEBP, BMP.")

    content = await file.read()
    if len(content) > settings.max_upload_bytes:
        raise HTTPException(status_code=413, detail="Image exceeds maximum upload size.")

    ocr_res = extract_text_from_screenshot(content, suffix=ext)
    extracted_text = ocr_res.get("extracted_text", "")
    fallback_name = filename.rsplit(".", 1)[0].replace("-", " ").replace("_", " ")
    generic_names = {"image", "screenshot", "capture", "paste", "blob", "photo"}

    lookup = search_catalog_by_text_or_url(db, extracted_text) if extracted_text else {"matches": []}
    if not lookup.get("matches") and fallback_name.strip() and fallback_name.strip() not in generic_names:
        lookup = search_catalog_by_text_or_url(db, fallback_name)

    return {
        "ocr_engine": ocr_res.get("ocr_engine"),
        "extracted_text": extracted_text,
        "detected_query": (extracted_text[:120] if extracted_text else fallback_name),
        "matches": lookup.get("matches", []),
        "error": ocr_res.get("error"),
    }
