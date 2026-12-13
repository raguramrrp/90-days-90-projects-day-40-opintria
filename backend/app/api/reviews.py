import io
from datetime import datetime
from typing import Optional

import pandas as pd
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from sqlalchemy import asc, desc, or_
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.ml.engine import review_engine
from app.models.entities import (
    Investigation,
    InvestigationEvidence,
    Marketplace,
    Prediction,
    Product,
    Review,
    ReviewFeature,
    Reviewer,
)
from app.schemas.common import ReviewAnalyzeRequest
from app.services.review_pipeline import analyze_and_persist_review

router = APIRouter(prefix="/api/reviews", tags=["Reviews & Analyzer"])


@router.post("/analyze")
def analyze_single_review(payload: ReviewAnalyzeRequest, db: Session = Depends(get_db)):
    return analyze_and_persist_review(
        db,
        review_text=payload.review_text,
        rating=payload.rating,
        marketplace_code=payload.marketplace_code,
        product_id=payload.product_id,
        product_name=payload.product_name,
        reviewer_external_id=payload.reviewer_external_id,
        review_date=payload.review_date,
        verified_purchase=payload.verified_purchase,
        helpful_votes=payload.helpful_votes,
        source_reference=payload.source_reference,
        save_to_db=payload.save_to_db,
    )


@router.post("/upload")
async def upload_reviews_batch(
    file: UploadFile = File(...),
    marketplace_code: str = Form("authorized_csv_import"),
    product_id: Optional[int] = Form(None),
    db: Session = Depends(get_db),
):
    filename = (file.filename or "").lower()
    if not (filename.endswith(".csv") or filename.endswith(".xlsx")):
        raise HTTPException(status_code=400, detail="Only .csv and .xlsx files are supported.")

    content = await file.read()
    if len(content) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB} MB.",
        )

    try:
        if filename.endswith(".csv"):
            df = pd.read_csv(io.BytesIO(content))
        else:
            df = pd.read_excel(io.BytesIO(content))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not parse uploaded file: {exc}") from exc

    normalized_cols = {c.lower().strip(): c for c in df.columns}
    text_col = next((normalized_cols[k] for k in ("review_text", "text", "review", "comment") if k in normalized_cols), None)
    if not text_col:
        raise HTTPException(
            status_code=400,
            detail="Uploaded file must include a 'review_text' (or 'text'/'review') column.",
        )

    results = []
    processed = 0
    for idx, row in df.head(500).iterrows():
        raw_text = str(row.get(text_col, "")).strip()
        if not raw_text or raw_text.lower() == "nan":
            continue

        rating_val = None
        for r_col in ("rating", "stars", "score"):
            if r_col in normalized_cols and pd.notna(row.get(normalized_cols[r_col])):
                try:
                    val = float(row.get(normalized_cols[r_col]))
                    if 1.0 <= val <= 5.0:
                        rating_val = val
                except (ValueError, TypeError):
                    pass
                break

        verified_val = None
        if "verified_purchase" in normalized_cols and pd.notna(row.get(normalized_cols["verified_purchase"])):
            v_raw = str(row.get(normalized_cols["verified_purchase"])).strip().lower()
            verified_val = v_raw in ("true", "1", "yes", "y")

        reviewer_ext = None
        for rv_col in ("reviewer_id", "user_id", "author_id"):
            if rv_col in normalized_cols and pd.notna(row.get(normalized_cols[rv_col])):
                reviewer_ext = str(row.get(normalized_cols[rv_col])).strip()
                break

        prod_name = None
        for p_col in ("product_name", "product", "title"):
            if p_col in normalized_cols and pd.notna(row.get(normalized_cols[p_col])):
                prod_name = str(row.get(normalized_cols[p_col])).strip()
                break

        ext_rev_id = None
        if "review_id" in normalized_cols and pd.notna(row.get(normalized_cols["review_id"])):
            ext_rev_id = str(row.get(normalized_cols["review_id"])).strip()

        rev_dt = None
        if "review_date" in normalized_cols and pd.notna(row.get(normalized_cols["review_date"])):
            try:
                rev_dt = pd.to_datetime(row.get(normalized_cols["review_date"]), utc=True).to_pydatetime()
            except Exception:
                rev_dt = None

        res = analyze_and_persist_review(
            db,
            review_text=raw_text,
            rating=rating_val,
            marketplace_code=marketplace_code,
            product_id=product_id,
            product_name=prod_name,
            reviewer_external_id=reviewer_ext,
            external_review_id=ext_rev_id,
            review_date=rev_dt,
            verified_purchase=verified_val,
            source_reference=f"file_upload:{file.filename}#row={idx+1}",
            save_to_db=True,
        )
        processed += 1
        results.append(
            {
                "review_id": res["review_id"],
                "snippet": raw_text[:100],
                "rating": rating_val,
                "risk_score": res["risk_score"],
                "risk_category": res["risk_category"],
                "confidence": res["confidence"],
            }
        )

    return {
        "filename": file.filename,
        "processed_count": processed,
        "results": results,
    }


@router.get("")
def list_reviews(
    marketplace: Optional[str] = None,
    product_id: Optional[int] = None,
    brand: Optional[str] = None,
    category: Optional[str] = None,
    rating: Optional[float] = None,
    risk_category: Optional[str] = None,
    verified_purchase: Optional[bool] = None,
    sentiment: Optional[str] = None,
    reviewer_id: Optional[int] = None,
    language: Optional[str] = None,
    topic: Optional[str] = None,
    suspicious_only: Optional[bool] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    search: Optional[str] = None,
    sort_by: str = Query("retrieved_at", pattern="^(retrieved_at|risk_score|rating|review_date|helpful_votes)$"),
    sort_dir: str = Query("desc", pattern="^(asc|desc)$"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    q = (
        db.query(Review, Prediction, Product, Marketplace, Reviewer)
        .outerjoin(Prediction, Prediction.review_id == Review.id)
        .join(Product, Product.id == Review.product_id)
        .join(Marketplace, Marketplace.id == Review.marketplace_id)
        .outerjoin(Reviewer, Reviewer.id == Review.reviewer_id)
    )

    if marketplace:
        q = q.filter(Marketplace.code == marketplace)
    if product_id:
        q = q.filter(Review.product_id == product_id)
    if brand:
        q = q.filter(Product.brand.ilike(f"%{brand}%"))
    if category:
        q = q.filter(Product.category.ilike(f"%{category}%"))
    if rating is not None:
        q = q.filter(Review.rating == rating)
    if risk_category:
        q = q.filter(Prediction.risk_category == risk_category)
    if verified_purchase is not None:
        q = q.filter(Review.verified_purchase == verified_purchase)
    if sentiment:
        q = q.filter(Review.sentiment == sentiment)
    if reviewer_id:
        q = q.filter(Review.reviewer_id == reviewer_id)
    if language:
        q = q.filter(Review.language == language)
    if topic:
        q = q.filter(Review.review_text.ilike(f"%{topic.strip()}%"))
    if suspicious_only:
        q = q.filter(Prediction.risk_score >= 30)
    if date_from:
        q = q.filter(Review.review_date >= date_from)
    if date_to:
        q = q.filter(Review.review_date <= date_to)
    if search:
        pat = f"%{search.strip()}%"
        q = q.filter(or_(Review.review_text.ilike(pat), Product.canonical_name.ilike(pat)))

    total = q.count()
    sort_col = {
        "retrieved_at": Review.retrieved_at,
        "risk_score": Prediction.risk_score,
        "rating": Review.rating,
        "review_date": Review.review_date,
        "helpful_votes": Review.helpful_votes,
    }[sort_by]
    order_fn = desc if sort_dir == "desc" else asc
    rows = q.order_by(order_fn(sort_col)).offset((page - 1) * page_size).limit(page_size).all()

    items = []
    for rev, pred, prod, mkt, reviewer in rows:
        items.append(
            {
                "id": rev.id,
                "review_text": rev.review_text,
                "product_id": prod.id,
                "product_name": prod.canonical_name,
                "brand": prod.brand,
                "category": prod.category,
                "marketplace_code": mkt.code,
                "marketplace_name": mkt.name,
                "reviewer_id": reviewer.id if reviewer else None,
                "reviewer_external_id": reviewer.external_reviewer_id if reviewer else "Unavailable",
                "rating": rev.rating,
                "verified_purchase": rev.verified_purchase,
                "helpful_votes": rev.helpful_votes,
                "sentiment": rev.sentiment,
                "language": rev.language,
                "risk_score": pred.risk_score if pred else 0.0,
                "risk_category": pred.risk_category if pred else "Unscored",
                "confidence": pred.confidence if pred else None,
                "model_version": pred.model_version if pred else None,
                "evidence": pred.evidence if pred else None,
                "review_date": (rev.review_date or rev.retrieved_at).isoformat(),
            }
        )

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": items,
    }


@router.get("/{review_id}")
def get_review_detail(review_id: int, db: Session = Depends(get_db)):
    row = (
        db.query(Review, Prediction, ReviewFeature, Product, Marketplace, Reviewer)
        .outerjoin(Prediction, Prediction.review_id == Review.id)
        .outerjoin(ReviewFeature, ReviewFeature.review_id == Review.id)
        .join(Product, Product.id == Review.product_id)
        .join(Marketplace, Marketplace.id == Review.marketplace_id)
        .outerjoin(Reviewer, Reviewer.id == Review.reviewer_id)
        .filter(Review.id == review_id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Review not found")

    rev, pred, feat, prod, mkt, reviewer = row

    # Live similarity check against other stored reviews
    other_rows = (
        db.query(Review, Marketplace.name)
        .join(Marketplace, Marketplace.id == Review.marketplace_id)
        .filter(Review.id != rev.id)
        .limit(200)
        .all()
    )
    similar = review_engine.find_similar_reviews(
        rev.review_text,
        [{"id": r.id, "review_text": r.review_text, "marketplace_name": mn} for r, mn in other_rows],
    )

    investigations = (
        db.query(Investigation)
        .join(InvestigationEvidence, InvestigationEvidence.investigation_id == Investigation.id)
        .filter(
            InvestigationEvidence.evidence_type == "review",
            InvestigationEvidence.reference_id == rev.id,
        )
        .all()
    )

    return {
        "id": rev.id,
        "external_review_id": rev.external_review_id,
        "review_text": rev.review_text,
        "rating": rev.rating,
        "verified_purchase": rev.verified_purchase,
        "helpful_votes": rev.helpful_votes,
        "language": rev.language,
        "sentiment": rev.sentiment,
        "sentiment_score": rev.sentiment_score,
        "review_date": rev.review_date.isoformat() if rev.review_date else None,
        "retrieved_at": rev.retrieved_at.isoformat(),
        "source_reference": rev.source_reference,
        "product": {
            "id": prod.id,
            "canonical_name": prod.canonical_name,
            "brand": prod.brand,
            "model": prod.model,
            "category": prod.category,
        },
        "marketplace": {"code": mkt.code, "name": mkt.name, "country": mkt.country},
        "reviewer": (
            {
                "id": reviewer.id,
                "external_reviewer_id": reviewer.external_reviewer_id,
                "first_seen_at": reviewer.first_seen_at.isoformat(),
            }
            if reviewer
            else None
        ),
        "prediction": (
            {
                "risk_score": pred.risk_score,
                "risk_category": pred.risk_category,
                "confidence": pred.confidence,
                "model_version": pred.model_version,
                "evidence": pred.evidence,
                "created_at": pred.created_at.isoformat(),
            }
            if pred
            else None
        ),
        "features": (
            {
                "text_features": feat.text_features,
                "behavioural_features": feat.behavioural_features,
                "temporal_features": feat.temporal_features,
            }
            if feat
            else None
        ),
        "similar_reviews": similar,
        "investigations": [
            {"id": inv.id, "title": inv.title, "status": inv.status, "created_at": inv.created_at.isoformat()}
            for inv in investigations
        ],
    }
