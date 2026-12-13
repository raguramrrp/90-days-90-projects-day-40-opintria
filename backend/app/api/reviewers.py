from collections import Counter
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.entities import Marketplace, Prediction, Product, Review, Reviewer

router = APIRouter(prefix="/api/reviewers", tags=["Reviewer Intelligence"])


@router.get("")
def list_reviewers(db: Session = Depends(get_db)):
    reviewers = db.query(Reviewer).order_by(Reviewer.first_seen_at.desc()).limit(100).all()
    items = []
    for rv in reviewers:
        mkt = db.query(Marketplace).filter(Marketplace.id == rv.marketplace_id).first()
        revs = (
            db.query(Review, Prediction, Product)
            .outerjoin(Prediction, Prediction.review_id == Review.id)
            .join(Product, Product.id == Review.product_id)
            .filter(Review.reviewer_id == rv.id)
            .all()
        )
        total = len(revs)
        ratings = [r.rating for r, _p, _pr in revs if r.rating is not None]
        avg_rating = round(sum(ratings) / len(ratings), 2) if ratings else None
        risk_scores = [p.risk_score for _r, p, _pr in revs if p]
        avg_risk = round(sum(risk_scores) / len(risk_scores), 1) if risk_scores else 0.0
        categories = sorted({pr.category for _r, _p, pr in revs})

        indicators = []
        if total >= 5 and ratings and Counter(ratings).most_common(1)[0][1] / len(ratings) >= 0.9:
            indicators.append("Uniform rating concentration")
        if avg_risk >= 60:
            indicators.append("Elevated suspicious review score")

        items.append(
            {
                "id": rv.id,
                "external_reviewer_id": rv.external_reviewer_id,
                "marketplace": mkt.name if mkt else "Unknown",
                "total_observed_reviews": total,
                "categories_reviewed": categories,
                "average_rating": avg_rating,
                "average_risk_score": avg_risk,
                "indicators": indicators,
                "first_seen_at": rv.first_seen_at.isoformat(),
            }
        )
    return {"total": len(items), "items": items}


@router.get("/{reviewer_id}")
def get_reviewer_detail(reviewer_id: int, db: Session = Depends(get_db)):
    rv = db.query(Reviewer).filter(Reviewer.id == reviewer_id).first()
    if not rv:
        raise HTTPException(status_code=404, detail="Reviewer not found")

    mkt = db.query(Marketplace).filter(Marketplace.id == rv.marketplace_id).first()
    revs = (
        db.query(Review, Prediction, Product)
        .outerjoin(Prediction, Prediction.review_id == Review.id)
        .join(Product, Product.id == Review.product_id)
        .filter(Review.reviewer_id == rv.id)
        .order_by(Review.review_date.desc())
        .all()
    )

    ratings = [r.rating for r, _p, _pr in revs if r.rating is not None]
    rating_dist = {str(s): sum(1 for rt in ratings if round(rt) == s) for s in range(1, 6)}
    dates = sorted([r.review_date for r, _p, _pr in revs if r.review_date is not None])
    freq_per_day = None
    if len(dates) >= 2:
        span = max(1.0, (dates[-1] - dates[0]).total_seconds() / 86400.0)
        freq_per_day = round(len(revs) / span, 2)

    return {
        "id": rv.id,
        "external_reviewer_id": rv.external_reviewer_id,
        "marketplace": mkt.name if mkt else "Unknown",
        "first_seen_at": rv.first_seen_at.isoformat(),
        "total_observed_reviews": len(revs),
        "categories_reviewed": sorted({pr.category for _r, _p, pr in revs}),
        "average_rating": round(sum(ratings) / len(ratings), 2) if ratings else None,
        "rating_distribution": rating_dist,
        "reviews_per_day": freq_per_day,
        "reviews": [
            {
                "id": r.id,
                "product_id": pr.id,
                "product_name": pr.canonical_name,
                "review_text": r.review_text,
                "rating": r.rating,
                "risk_score": p.risk_score if p else 0.0,
                "risk_category": p.risk_category if p else "Unscored",
                "review_date": (r.review_date or r.retrieved_at).isoformat(),
            }
            for r, p, pr in revs
        ],
    }
