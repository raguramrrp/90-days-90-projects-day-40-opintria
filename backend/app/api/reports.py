from collections import defaultdict
from typing import Any, Dict, List, Tuple

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.entities import (
    Investigation,
    Marketplace,
    MarketplaceListing,
    Prediction,
    PriceObservation,
    Product,
    Review,
    Reviewer,
)
from app.services.exports import (
    export_records_csv,
    export_records_pdf,
    export_records_xlsx,
)

router = APIRouter(prefix="/api/reports", tags=["Reports & Exports"])

REPORT_TYPES = {
    "review_authenticity": "Review Authenticity Report",
    "product_trust": "Product Trust Report",
    "marketplace_comparison": "Marketplace Comparison Report",
    "price_comparison": "Price Comparison Report",
    "reviewer_behaviour": "Reviewer Behaviour Report",
    "investigation_summary": "Suspicious Review Investigation Report",
    "brand_intelligence": "Brand-Level Review Intelligence Report",
}


def _build_report_data(report_type: str, db: Session) -> Tuple[str, Dict[str, Any], List[Dict[str, Any]], List[str]]:
    if report_type not in REPORT_TYPES:
        raise HTTPException(status_code=400, detail=f"Unsupported report type: {report_type}")
    title = REPORT_TYPES[report_type]

    if report_type == "review_authenticity":
        rows_q = (
            db.query(Review, Prediction, Product, Marketplace)
            .outerjoin(Prediction, Prediction.review_id == Review.id)
            .join(Product, Product.id == Review.product_id)
            .join(Marketplace, Marketplace.id == Review.marketplace_id)
            .order_by(Review.retrieved_at.desc())
            .all()
        )
        rows = [
            {
                "review_id": r.id,
                "product": pr.canonical_name,
                "marketplace": m.name,
                "rating": r.rating,
                "sentiment": r.sentiment,
                "risk_score": p.risk_score if p else 0.0,
                "risk_category": p.risk_category if p else "Unscored",
                "snippet": r.review_text[:100],
            }
            for r, p, pr, m in rows_q
        ]
        susp = sum(1 for r in rows if r["risk_score"] >= 30)
        summary = {"Total Reviews": len(rows), "Suspicious Reviews": susp}
        cols = ["review_id", "product", "marketplace", "rating", "sentiment", "risk_score", "risk_category", "snippet"]
        return title, summary, rows, cols

    if report_type == "product_trust":
        prods = db.query(Product).all()
        rows = []
        for pr in prods:
            preds = (
                db.query(Prediction.risk_score)
                .join(Review, Review.id == Prediction.review_id)
                .filter(Review.product_id == pr.id)
                .all()
            )
            trust = round(sum(max(0.0, 100.0 - x[0]) for x in preds) / len(preds), 1) if preds else None
            rows.append(
                {
                    "product_id": pr.id,
                    "product_name": pr.canonical_name,
                    "brand": pr.brand,
                    "category": pr.category,
                    "reviews_analyzed": len(preds),
                    "trust_score": trust if trust is not None else "No Reviews",
                }
            )
        return title, {"Total Products": len(rows)}, rows, ["product_id", "product_name", "brand", "category", "reviews_analyzed", "trust_score"]

    if report_type == "marketplace_comparison":
        mkts = db.query(Marketplace).all()
        rows = []
        for m in mkts:
            preds = (
                db.query(Prediction.risk_score, Review.rating)
                .join(Review, Review.id == Prediction.review_id)
                .filter(Review.marketplace_id == m.id)
                .all()
            )
            if not preds:
                continue
            avg_risk = round(sum(p[0] for p in preds) / len(preds), 1)
            ratings = [p[1] for p in preds if p[1] is not None]
            rows.append(
                {
                    "marketplace": m.name,
                    "country": m.country,
                    "reviews_analyzed": len(preds),
                    "avg_rating": round(sum(ratings) / len(ratings), 2) if ratings else "N/A",
                    "avg_risk_score": avg_risk,
                }
            )
        return title, {"Marketplaces With Data": len(rows)}, rows, ["marketplace", "country", "reviews_analyzed", "avg_rating", "avg_risk_score"]

    if report_type == "price_comparison":
        listings = (
            db.query(MarketplaceListing, Product, Marketplace)
            .join(Product, Product.id == MarketplaceListing.product_id)
            .join(Marketplace, Marketplace.id == MarketplaceListing.marketplace_id)
            .all()
        )
        rows = []
        for lst, pr, m in listings:
            po = (
                db.query(PriceObservation)
                .filter(PriceObservation.listing_id == lst.id)
                .order_by(PriceObservation.observed_at.desc())
                .first()
            )
            if not po:
                continue
            eff = round(po.selling_price + po.shipping_price - po.coupon_discount, 2)
            rows.append(
                {
                    "product": pr.canonical_name,
                    "marketplace": m.name,
                    "listed_price": po.listed_price,
                    "selling_price": po.selling_price,
                    "shipping": po.shipping_price,
                    "effective_price": eff,
                    "currency": po.currency,
                    "observed_at": po.observed_at.isoformat(),
                }
            )
        return title, {"Observed Offers": len(rows)}, rows, ["product", "marketplace", "listed_price", "selling_price", "shipping", "effective_price", "currency", "observed_at"]

    if report_type == "reviewer_behaviour":
        reviewers = db.query(Reviewer).all()
        rows = []
        for rv in reviewers:
            preds = (
                db.query(Prediction.risk_score, Review.rating)
                .join(Review, Review.id == Prediction.review_id)
                .filter(Review.reviewer_id == rv.id)
                .all()
            )
            rows.append(
                {
                    "reviewer_id": rv.id,
                    "external_id": rv.external_reviewer_id,
                    "observed_reviews": len(preds),
                    "avg_risk_score": round(sum(p[0] for p in preds) / len(preds), 1) if preds else 0.0,
                }
            )
        return title, {"Observed Reviewers": len(rows)}, rows, ["reviewer_id", "external_id", "observed_reviews", "avg_risk_score"]

    if report_type == "investigation_summary":
        invs = db.query(Investigation).all()
        rows = [
            {
                "investigation_id": i.id,
                "title": i.title,
                "status": i.status,
                "evidence_count": len(i.evidence_items),
                "created_at": i.created_at.isoformat(),
            }
            for i in invs
        ]
        return title, {"Total Investigations": len(rows)}, rows, ["investigation_id", "title", "status", "evidence_count", "created_at"]

    # brand_intelligence
    prods = db.query(Product).all()
    by_brand = defaultdict(list)
    for pr in prods:
        preds = (
            db.query(Prediction.risk_score)
            .join(Review, Review.id == Prediction.review_id)
            .filter(Review.product_id == pr.id)
            .all()
        )
        by_brand[pr.brand].extend([p[0] for p in preds])
    rows = [
        {
            "brand": b,
            "reviews_analyzed": len(scores),
            "avg_trust_score": round(sum(max(0.0, 100.0 - s) for s in scores) / len(scores), 1) if scores else "N/A",
        }
        for b, scores in sorted(by_brand.items())
    ]
    return title, {"Brands Tracked": len(rows)}, rows, ["brand", "reviews_analyzed", "avg_trust_score"]


@router.get("")
def get_reports_overview(
    report_type: str = Query("review_authenticity"),
    db: Session = Depends(get_db),
):
    title, summary, rows, cols = _build_report_data(report_type, db)
    return {
        "available_reports": [{"key": k, "title": v} for k, v in REPORT_TYPES.items()],
        "selected_report": {"key": report_type, "title": title},
        "summary_metrics": summary,
        "columns": cols,
        "rows": rows[:200],
    }


@router.get("/export")
def export_report(
    report_type: str = Query("review_authenticity"),
    format: str = Query("csv", pattern="^(csv|xlsx|pdf)$"),
    db: Session = Depends(get_db),
):
    title, summary, rows, cols = _build_report_data(report_type, db)
    if format == "csv":
        data = export_records_csv(rows, cols)
        return Response(
            content=data,
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="opintria_{report_type}.csv"'},
        )
    if format == "xlsx":
        data = export_records_xlsx(title, summary, rows, cols)
        return Response(
            content=data,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f'attachment; filename="opintria_{report_type}.xlsx"'},
        )
    data = export_records_pdf(title, summary, rows, cols)
    return Response(
        content=data,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="opintria_{report_type}.pdf"'},
    )
