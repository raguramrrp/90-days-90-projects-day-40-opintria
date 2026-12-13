from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.entities import (
    Marketplace,
    MarketplaceListing,
    Prediction,
    PriceObservation,
    Product,
    Review,
    Reviewer,
)

router = APIRouter(prefix="/api", tags=["Dashboard & Search"])


@router.get("/discovery/highlights")
def get_discovery_highlights(db: Session = Depends(get_db)):
    """Compute real product-level review & price intelligence highlights from stored records."""
    products = db.query(Product).all()
    highlights = []

    for prod in products:
        rev_rows = (
            db.query(Review, Prediction)
            .outerjoin(Prediction, Prediction.review_id == Review.id)
            .filter(Review.product_id == prod.id)
            .all()
        )
        total_revs = len(rev_rows)
        if total_revs > 0:
            susp_count = sum(1 for _r, p in rev_rows if p and p.risk_score >= 30)
            neg_count = sum(1 for r, _p in rev_rows if r.sentiment == "negative")
            susp_pct = round((susp_count / total_revs) * 100, 1)
            neg_pct = round((neg_count / total_revs) * 100, 1)
            if susp_pct >= 25.0:
                highlights.append(
                    {
                        "type": "suspicious_concentration",
                        "title": f"Elevated suspicious review concentration on {prod.canonical_name}",
                        "detail": f"{susp_count} of {total_revs} analyzed reviews ({susp_pct}%) triggered authenticity indicators.",
                        "metric": f"{susp_pct}% flagged",
                        "severity": "high" if susp_pct >= 50 else "medium",
                        "product_id": prod.id,
                        "link": f"/products/{prod.id}",
                    }
                )
            if neg_pct >= 25.0:
                highlights.append(
                    {
                        "type": "negative_feedback",
                        "title": f"Notable critical feedback on {prod.canonical_name}",
                        "detail": f"{neg_count} of {total_revs} reviews ({neg_pct}%) carry negative sentiment.",
                        "metric": f"{neg_pct}% critical",
                        "severity": "medium",
                        "product_id": prod.id,
                        "link": f"/products/{prod.id}",
                    }
                )

        # Price spread across verified listings
        listings = db.query(MarketplaceListing).filter(MarketplaceListing.product_id == prod.id).all()
        eff_prices = []
        for lst in listings:
            po = (
                db.query(PriceObservation)
                .filter(PriceObservation.listing_id == lst.id)
                .order_by(PriceObservation.observed_at.desc())
                .first()
            )
            if po:
                eff_prices.append((po.selling_price + po.shipping_price - po.coupon_discount, po.currency))
        if len(eff_prices) >= 2:
            vals = [x[0] for x in eff_prices]
            spread = round(max(vals) - min(vals), 2)
            if spread > 0:
                pct_diff = round((spread / min(vals)) * 100, 1) if min(vals) > 0 else 0.0
                highlights.append(
                    {
                        "type": "price_difference",
                        "title": f"Cross-marketplace price gap on {prod.canonical_name}",
                        "detail": f"Effective offers vary by {eff_prices[0][1]} {spread:,.0f} ({pct_diff}%) across {len(eff_prices)} listings.",
                        "metric": f"{eff_prices[0][1]} {spread:,.0f} spread",
                        "severity": "info",
                        "product_id": prod.id,
                        "link": f"/price-comparison?product_id={prod.id}",
                    }
                )

    return {"total": len(highlights), "items": highlights[:8]}


@router.get("/dashboard")
def get_dashboard(
    days: int = Query(30, ge=1, le=365),
    db: Session = Depends(get_db),
):
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    rows = (
        db.query(Review, Prediction, Product, Marketplace)
        .join(Prediction, Prediction.review_id == Review.id)
        .join(Product, Product.id == Review.product_id)
        .join(Marketplace, Marketplace.id == Review.marketplace_id)
        .filter(Review.retrieved_at >= cutoff)
        .order_by(Review.retrieved_at.desc())
        .all()
    )

    total_reviews = len(rows)
    if total_reviews == 0:
        return {
            "has_data": False,
            "period_days": days,
            "kpis": {
                "total_reviews": 0,
                "suspicious_reviews": 0,
                "verified_genuine_pct": 0.0,
                "avg_trust_score": 0.0,
            },
            "risk_distribution": {
                "at_risk_pct": 0.0,
                "genuine_pct": 0.0,
                "suspicious_pct": 0.0,
                "high_risk_pct": 0.0,
            },
            "trends": [],
            "highlighted_assessment": None,
            "top_risk_factors": [],
            "recent_reviews": [],
        }

    genuine_count = 0
    moderate_count = 0
    high_count = 0
    trust_scores = []
    factor_counts: Counter = Counter()
    trend_buckets = defaultdict(lambda: {"genuine": 0, "suspicious": 0})

    for rev, pred, _prod, _mkt in rows:
        trust_scores.append(max(0.0, 100.0 - pred.risk_score))
        if pred.risk_category == "Low Risk":
            genuine_count += 1
        elif pred.risk_category == "Moderate Risk":
            moderate_count += 1
        else:
            high_count += 1

        bucket_dt = rev.review_date or rev.retrieved_at
        bucket_key = bucket_dt.strftime("%Y-%m-%d")
        if pred.risk_category == "Low Risk":
            trend_buckets[bucket_key]["genuine"] += 1
        else:
            trend_buckets[bucket_key]["suspicious"] += 1

        for ind in (pred.evidence or {}).get("main_risk_indicators", []):
            factor_counts[ind.get("factor", "Unspecified Indicator")] += 1

    suspicious_total = moderate_count + high_count
    genuine_pct = round((genuine_count / total_reviews) * 100, 1)
    moderate_pct = round((moderate_count / total_reviews) * 100, 1)
    high_pct = round((high_count / total_reviews) * 100, 1)
    at_risk_pct = round((suspicious_total / total_reviews) * 100, 1)
    avg_trust = round(sum(trust_scores) / total_reviews, 1)

    trends = [
        {"date": k, "genuine": v["genuine"], "suspicious": v["suspicious"]}
        for k, v in sorted(trend_buckets.items())
    ][-14:]

    # Highest-risk review for Risk Assessment card
    top_risk_row = max(rows, key=lambda item: item[1].risk_score)
    hl_rev, hl_pred, hl_prod, hl_mkt = top_risk_row
    highlighted_assessment = {
        "review_id": hl_rev.id,
        "risk_score": hl_pred.risk_score,
        "risk_category": hl_pred.risk_category,
        "product_name": hl_prod.canonical_name,
        "marketplace": hl_mkt.name,
        "summary": (
            "This review shows suspicious patterns and requires investigation."
            if hl_pred.risk_score >= 30
            else "No significant suspicious indicators detected in recent reviews."
        ),
    }

    top_risk_factors = [
        {
            "factor": name,
            "count": count,
            "percentage": round((count / max(1, suspicious_total or total_reviews)) * 100, 1),
        }
        for name, count in factor_counts.most_common(5)
    ]

    recent_reviews = []
    for rev, pred, prod, mkt in rows[:8]:
        recent_reviews.append(
            {
                "id": rev.id,
                "review_snippet": rev.review_text[:90] + ("..." if len(rev.review_text) > 90 else ""),
                "product_id": prod.id,
                "product_name": prod.canonical_name,
                "category": prod.category,
                "marketplace": mkt.name,
                "rating": rev.rating,
                "risk_score": pred.risk_score,
                "risk_category": pred.risk_category,
                "status": "Genuine" if pred.risk_category == "Low Risk" else ("Review" if pred.risk_category == "Moderate Risk" else "Suspicious"),
                "review_date": (rev.review_date or rev.retrieved_at).isoformat(),
            }
        )

    return {
        "has_data": True,
        "period_days": days,
        "kpis": {
            "total_reviews": total_reviews,
            "suspicious_reviews": suspicious_total,
            "verified_genuine_pct": genuine_pct,
            "avg_trust_score": avg_trust,
        },
        "risk_distribution": {
            "at_risk_pct": at_risk_pct,
            "genuine_pct": genuine_pct,
            "suspicious_pct": moderate_pct,
            "high_risk_pct": high_pct,
        },
        "trends": trends,
        "highlighted_assessment": highlighted_assessment,
        "top_risk_factors": top_risk_factors,
        "recent_reviews": recent_reviews,
    }


@router.get("/search")
def global_search(q: str = Query(..., min_length=1, max_length=120), db: Session = Depends(get_db)):
    pattern = f"%{q.strip()}%"
    products = (
        db.query(Product)
        .filter(
            or_(
                Product.canonical_name.ilike(pattern),
                Product.brand.ilike(pattern),
                Product.model.ilike(pattern),
                Product.gtin.ilike(pattern),
            )
        )
        .limit(6)
        .all()
    )
    reviews = (
        db.query(Review, Prediction)
        .outerjoin(Prediction, Prediction.review_id == Review.id)
        .filter(Review.review_text.ilike(pattern))
        .limit(6)
        .all()
    )
    reviewers = (
        db.query(Reviewer)
        .filter(Reviewer.external_reviewer_id.ilike(pattern))
        .limit(6)
        .all()
    )
    return {
        "query": q,
        "products": [
            {"id": p.id, "name": p.canonical_name, "brand": p.brand, "category": p.category}
            for p in products
        ],
        "reviews": [
            {
                "id": r.id,
                "snippet": r.review_text[:100],
                "risk_score": p.risk_score if p else None,
            }
            for r, p in reviews
        ],
        "reviewers": [
            {"id": rv.id, "external_id": rv.external_reviewer_id}
            for rv in reviewers
        ],
    }
