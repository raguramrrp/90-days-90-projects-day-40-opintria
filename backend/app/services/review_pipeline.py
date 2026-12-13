import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.ml.engine import review_engine
from app.models.entities import (
    Marketplace,
    Prediction,
    Product,
    Review,
    ReviewFeature,
    Reviewer,
)


def analyze_and_persist_review(
    db: Session,
    *,
    review_text: str,
    rating: Optional[float] = None,
    marketplace_code: str = "authorized_csv_import",
    product_id: Optional[int] = None,
    product_name: Optional[str] = None,
    reviewer_external_id: Optional[str] = None,
    external_review_id: Optional[str] = None,
    review_date: Optional[datetime] = None,
    verified_purchase: Optional[bool] = None,
    helpful_votes: Optional[int] = 0,
    source_reference: str = "manual_analyzer_submission",
    save_to_db: bool = True,
) -> Dict[str, Any]:
    marketplace = db.query(Marketplace).filter(Marketplace.code == marketplace_code).first()
    if not marketplace:
        marketplace = db.query(Marketplace).filter(Marketplace.code == "authorized_csv_import").first()

    # Resolve product if name given without id
    product = None
    if product_id:
        product = db.query(Product).filter(Product.id == product_id).first()
    elif product_name and save_to_db:
        product = db.query(Product).filter(Product.canonical_name == product_name).first()
        if not product:
            product = Product(
                canonical_name=product_name.strip(),
                brand="Unspecified",
                category="General",
                specifications={},
            )
            db.add(product)
            db.flush()

    # Gather real corpus reviews (recent 250 for fast similarity check)
    corpus_rows = (
        db.query(Review, Marketplace.name)
        .join(Marketplace, Review.marketplace_id == Marketplace.id)
        .order_by(Review.retrieved_at.desc())
        .limit(250)
        .all()
    )
    corpus_reviews = [
        {"id": r.id, "review_text": r.review_text, "marketplace_name": m_name}
        for r, m_name in corpus_rows
    ]

    # Gather real reviewer history if reviewer_external_id is provided
    reviewer = None
    reviewer_history: List[Dict[str, Any]] = []
    if reviewer_external_id and marketplace:
        reviewer = (
            db.query(Reviewer)
            .filter(
                Reviewer.marketplace_id == marketplace.id,
                Reviewer.external_reviewer_id == reviewer_external_id,
            )
            .first()
        )
        if reviewer:
            hist_rows = db.query(Review).filter(Review.reviewer_id == reviewer.id).all()
            reviewer_history = [
                {
                    "product_id": hr.product_id,
                    "rating": hr.rating,
                    "review_date": hr.review_date,
                }
                for hr in hist_rows
            ]

    product_review_dates: List[datetime] = []
    if product:
        product_review_dates = [
            rd[0]
            for rd in db.query(Review.review_date)
            .filter(Review.product_id == product.id, Review.review_date.isnot(None))
            .all()
        ]

    result = review_engine.score_review(
        review_text=review_text,
        rating=rating,
        verified_purchase=verified_purchase,
        review_date=review_date,
        reviewer_history=reviewer_history or None,
        account_metadata=reviewer.observed_account_metadata if reviewer else None,
        product_review_dates=product_review_dates or None,
        corpus_reviews=corpus_reviews,
    )

    saved_review_id = None
    if save_to_db and marketplace:
        if not product:
            product = Product(
                canonical_name="Unassigned Product Submission",
                brand="Unspecified",
                category="General",
                specifications={},
            )
            db.add(product)
            db.flush()

        if reviewer_external_id and not reviewer:
            reviewer = Reviewer(
                marketplace_id=marketplace.id,
                external_reviewer_id=reviewer_external_id,
                observed_account_metadata={},
            )
            db.add(reviewer)
            db.flush()

        ext_id = external_review_id or f"rev-{uuid.uuid4().hex[:12]}"
        existing_rev = (
            db.query(Review)
            .filter(
                Review.marketplace_id == marketplace.id,
                Review.external_review_id == ext_id,
            )
            .first()
        )
        if existing_rev:
            saved_review_id = existing_rev.id
        else:
            rev = Review(
                marketplace_id=marketplace.id,
                product_id=product.id,
                reviewer_id=reviewer.id if reviewer else None,
                external_review_id=ext_id,
                review_text=review_text.strip(),
                rating=rating,
                verified_purchase=verified_purchase,
                helpful_votes=helpful_votes or 0,
                language=result["text_features"]["language"],
                sentiment=result["text_features"]["sentiment"],
                sentiment_score=result["text_features"]["sentiment_score"],
                review_date=review_date or datetime.now(timezone.utc),
                source_reference=source_reference,
            )
            db.add(rev)
            db.flush()

            db.add(
                Prediction(
                    review_id=rev.id,
                    risk_score=result["risk_score"],
                    risk_category=result["risk_category"],
                    confidence=result["confidence"],
                    model_version=result["model_version"],
                    evidence=result["evidence"],
                )
            )
            db.add(
                ReviewFeature(
                    review_id=rev.id,
                    text_features=result["text_features"],
                    behavioural_features=result["behavioural_features"],
                    temporal_features=result["temporal_features"],
                )
            )
            db.commit()
            saved_review_id = rev.id

    result["review_id"] = saved_review_id
    return result
