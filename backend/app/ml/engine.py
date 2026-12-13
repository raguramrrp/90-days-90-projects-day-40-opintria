from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional
import joblib
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.ml.features import (
    clean_text,
    extract_behavioural_features,
    extract_temporal_features,
    extract_text_features,
)


ARTIFACTS_DIR = Path(__file__).resolve().parents[2] / "artifacts"
MODEL_PATH = ARTIFACTS_DIR / "review_classifier.joblib"
DEFAULT_ENGINE_VERSION = "opintria-hybrid-v1.0"


def classify_risk_category(risk_score: float) -> str:
    if risk_score >= 80:
        return "Very High Risk"
    if risk_score >= 60:
        return "High Risk"
    if risk_score >= 30:
        return "Moderate Risk"
    return "Low Risk"


class ReviewAuthenticityEngine:
    """
    Explainable multi-signal review authenticity scoring engine.
    Combines trained ML text classifier (when available), Isolation Forest anomaly
    detection, cosine-similarity duplicate detection, and transparent rule evidence.
    """

    def __init__(self):
        self.model_bundle = None
        self.load_model()

    def load_model(self) -> None:
        if MODEL_PATH.exists():
            try:
                self.model_bundle = joblib.load(MODEL_PATH)
            except Exception:
                self.model_bundle = None

    def find_similar_reviews(
        self,
        review_text: str,
        corpus_reviews: List[Dict[str, Any]],
        threshold: float = 0.72,
        limit: int = 5,
    ) -> List[Dict[str, Any]]:
        cleaned = clean_text(review_text)
        if not cleaned or not corpus_reviews:
            return []

        texts = [clean_text(r.get("review_text", "")) for r in corpus_reviews]
        valid_pairs = [(r, t) for r, t in zip(corpus_reviews, texts) if t]
        if not valid_pairs:
            return []

        try:
            vectorizer = TfidfVectorizer(ngram_range=(1, 2), min_df=1)
            matrix = vectorizer.fit_transform([cleaned] + [t for _, t in valid_pairs])
            sims = cosine_similarity(matrix[0:1], matrix[1:]).flatten()
        except ValueError:
            return []

        matches = []
        for idx, sim in enumerate(sims):
            if sim >= threshold:
                item = valid_pairs[idx][0]
                matches.append(
                    {
                        "review_id": item.get("id"),
                        "similarity": round(float(sim), 4),
                        "snippet": valid_pairs[idx][1][:140],
                        "marketplace": item.get("marketplace_name"),
                    }
                )
        matches.sort(key=lambda m: m["similarity"], reverse=True)
        return matches[:limit]

    def score_review(
        self,
        review_text: str,
        rating: Optional[float] = None,
        verified_purchase: Optional[bool] = None,
        review_date: Optional[datetime] = None,
        reviewer_history: Optional[List[Dict[str, Any]]] = None,
        account_metadata: Optional[Dict[str, Any]] = None,
        product_review_dates: Optional[List[datetime]] = None,
        corpus_reviews: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        cleaned = clean_text(review_text or "")
        text_feats = extract_text_features(cleaned, rating=rating)
        behav_feats = extract_behavioural_features(reviewer_history, account_metadata)
        temp_feats = extract_temporal_features(review_date, product_review_dates)
        similar_matches = self.find_similar_reviews(cleaned, corpus_reviews or [])

        indicators: List[Dict[str, Any]] = []
        supporting_evidence: List[str] = []
        missing_info: List[str] = []

        if rating is None:
            missing_info.append("Review rating was not provided.")
        if verified_purchase is None:
            missing_info.append("Verified-purchase status is unavailable from source.")
        if not reviewer_history:
            missing_info.append("Reviewer historical activity is unavailable.")
        if review_date is None:
            missing_info.append("Review submission timestamp is unavailable.")

        # 1. Duplicate / near-duplicate similarity signal
        max_sim = max((m["similarity"] for m in similar_matches), default=0.0)
        similarity_points = 0.0
        if max_sim >= 0.95:
            similarity_points = 42.0
            indicators.append({"factor": "Duplicate or Near-Identical Review", "weight": 42, "detail": f"Cosine similarity {max_sim:.2f} with existing review(s)."})
            supporting_evidence.append(f"Review text matches {len(similar_matches)} existing review(s) with up to {max_sim*100:.0f}% similarity.")
        elif max_sim >= 0.78:
            similarity_points = 26.0
            indicators.append({"factor": "Repeated Phrases Across Reviews", "weight": 26, "detail": f"Cosine similarity {max_sim:.2f} with existing review(s)."})
            supporting_evidence.append(f"Substantial textual overlap ({max_sim*100:.0f}%) detected against {len(similar_matches)} stored review(s).")

        # 2. Internal phrase repetition & promotional template language
        promo_points = 0.0
        if text_feats["promotional_wording_frequency"] >= 2:
            promo_points = 22.0
            indicators.append({"factor": "Promotional Language Pattern", "weight": 22, "detail": f"Matched promotional phrases: {', '.join(text_feats['promotional_phrases_matched'][:3])}"})
            supporting_evidence.append(f"Contains {text_feats['promotional_wording_frequency']} promotional template phrases.")
        elif text_feats["generic_praise_score"] >= 0.5:
            promo_points = 14.0
            indicators.append({"factor": "Generic Promotional Praise", "weight": 14, "detail": "Short review relying on generic promotional phrasing without product specifics."})
            supporting_evidence.append("High promotional phrasing relative to specific product details.")

        if text_feats["repeated_phrase_frequency"] >= 0.15:
            promo_points += 12.0
            indicators.append({"factor": "Repeated Internal Phrases", "weight": 12, "detail": f"Internal bigram repetition rate {text_feats['repeated_phrase_frequency']:.2f}."})
            supporting_evidence.append("Contains unnatural repetition of multi-word phrases within the same review.")

        # 3. Rating-to-text mismatch
        mismatch_points = 0.0
        if text_feats["text_rating_mismatch"] >= 0.35:
            mismatch_points = 24.0
            indicators.append({"factor": "Rating-to-Text Mismatch", "weight": 24, "detail": f"Rating ({rating}) conflicts with detected text sentiment ({text_feats['sentiment_score']:.2f})."})
            supporting_evidence.append(f"Submitted rating ({rating}) contradicts {text_feats['sentiment']} sentiment in text.")

        # 4. Excessive punctuation / shouting
        style_points = 0.0
        if text_feats["exclamation_count"] >= 4 or text_feats["uppercase_ratio"] >= 0.45:
            style_points = 8.0
            indicators.append({"factor": "Excessive Emphasis / Punctuation", "weight": 8, "detail": f"Exclamations: {text_feats['exclamation_count']}, uppercase ratio: {text_feats['uppercase_ratio']:.2f}."})

        # 5. Behavioural anomalies (only when real history exists)
        behav_points = 0.0
        if behav_feats["reviews_per_day"] is not None and behav_feats["reviews_per_day"] >= 5.0:
            behav_points += 18.0
            indicators.append({"factor": "High Review Frequency", "weight": 18, "detail": f"Observed {behav_feats['reviews_per_day']:.1f} reviews/day."})
            supporting_evidence.append(f"Reviewer posted at an elevated rate ({behav_feats['reviews_per_day']:.1f} reviews/day).")
        if (
            behav_feats["observed_review_count"] is not None
            and behav_feats["observed_review_count"] >= 4
            and behav_feats["repeated_rating_ratio"] is not None
            and behav_feats["repeated_rating_ratio"] >= 0.95
        ):
            behav_points += 10.0
            indicators.append({"factor": "Uniform Rating Pattern", "weight": 10, "detail": f"{behav_feats['repeated_rating_ratio']*100:.0f}% identical ratings across {behav_feats['observed_review_count']} reviews."})

        # 6. Temporal burst (only when product timestamps exist)
        temporal_points = 0.0
        if temp_feats["burst_count_24h"] is not None and temp_feats["burst_count_24h"] >= 5 and temp_feats["burst_ratio_24h"] >= 0.4:
            temporal_points = 15.0
            indicators.append({"factor": "Sudden Review Burst", "weight": 15, "detail": f"{temp_feats['burst_count_24h']} reviews within 24 hours ({temp_feats['burst_ratio_24h']*100:.0f}% of observed total)."})
            supporting_evidence.append("Review falls inside a concentrated 24-hour submission cluster.")

        # 7. Verified purchase adjustment (slight risk reduction when explicitly verified)
        verified_adj = -5.0 if verified_purchase is True else 0.0

        heuristic_score = max(
            0.0,
            min(
                100.0,
                similarity_points + promo_points + mismatch_points + style_points + behav_points + temporal_points + verified_adj,
            ),
        )

        # 8. Trained ML Classifier + Isolation Forest blend (if artifact exists)
        ml_prob = None
        anomaly_flag = False
        model_version = DEFAULT_ENGINE_VERSION
        if self.model_bundle and cleaned:
            try:
                clf = self.model_bundle["classifier"]
                prob = float(clf.predict_proba([cleaned])[0][1])
                ml_prob = round(prob, 4)
                model_version = self.model_bundle.get("version", DEFAULT_ENGINE_VERSION)
                iso = self.model_bundle.get("isolation_forest")
                if iso is not None:
                    vec = np.array([[
                        text_feats["word_count"],
                        text_feats["word_diversity"],
                        text_feats["repeated_phrase_frequency"],
                        text_feats["promotional_wording_frequency"],
                        text_feats["sentiment_intensity"],
                        text_feats["excessive_punctuation"],
                    ]])
                    anomaly_flag = bool(iso.predict(vec)[0] == -1)
                    if anomaly_flag:
                        indicators.append({"factor": "Structural Anomaly (Isolation Forest)", "weight": 10, "detail": "Feature profile deviates from baseline distribution."})
            except Exception:
                ml_prob = None

        if ml_prob is not None:
            ml_score = ml_prob * 100.0
            anomaly_bonus = 6.0 if anomaly_flag else 0.0
            # Blend calibrated ML probability with verifiable evidence signals
            final_score = round(max(0.0, min(100.0, 0.55 * heuristic_score + 0.45 * ml_score + anomaly_bonus)), 1)
        else:
            final_score = round(heuristic_score, 1)

        risk_category = classify_risk_category(final_score)

        # Confidence reflects data completeness + signal clarity
        completeness = 1.0 - (len(missing_info) * 0.12)
        signal_clarity = min(1.0, 0.55 + abs(final_score - 50.0) / 110.0)
        confidence = round(max(0.35, min(0.98, completeness * signal_clarity)), 2)

        if not supporting_evidence:
            if final_score < 30:
                supporting_evidence.append("No suspicious duplication, promotional template, or rating-text contradiction patterns detected.")
            else:
                supporting_evidence.append("Elevated risk score driven by combined structural and model indicators; manual review recommended.")

        return {
            "risk_score": final_score,
            "risk_category": risk_category,
            "confidence": confidence,
            "model_version": model_version,
            "text_features": text_feats,
            "behavioural_features": behav_feats,
            "temporal_features": temp_feats,
            "evidence": {
                "main_risk_indicators": indicators,
                "supporting_evidence": supporting_evidence,
                "missing_information": missing_info,
                "similarity_matches": similar_matches,
                "ml_probability": ml_prob,
                "isolation_forest_anomaly": anomaly_flag,
                "analysis_timestamp": datetime.now(timezone.utc).isoformat(),
                "disclaimer": "Risk indicators highlight patterns requiring investigation and do not constitute proof of manipulation.",
            },
        }


review_engine = ReviewAuthenticityEngine()
