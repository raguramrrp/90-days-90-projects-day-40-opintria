import math
import re
from collections import Counter
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple


def _to_utc_aware(dt: Any) -> Optional[datetime]:
    if dt is None:
        return None
    if isinstance(dt, datetime):
        return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)
    return None


STOPWORDS = {
    "the", "a", "an", "and", "or", "but", "in", "on", "at", "to", "for", "of",
    "with", "by", "from", "is", "are", "was", "were", "be", "been", "being",
    "have", "has", "had", "do", "does", "did", "will", "would", "could", "should",
    "this", "that", "these", "those", "it", "its", "i", "my", "me", "we", "our",
    "you", "your", "they", "their", "as", "if", "so", "than", "very", "just",
}

POSITIVE_WORDS = {
    "good", "great", "excellent", "amazing", "awesome", "fantastic", "wonderful",
    "perfect", "love", "loved", "best", "nice", "happy", "satisfied", "solid",
    "reliable", "durable", "fast", "smooth", "clean", "worth", "recommend",
    "recommended", "superb", "brilliant", "impressive", "comfortable", "sturdy",
    "authentic", "original", "value", "responsive", "crisp", "quiet", "bright",
}

NEGATIVE_WORDS = {
    "bad", "poor", "terrible", "horrible", "awful", "worst", "hate", "hated",
    "broken", "defective", "damaged", "cheap", "fake", "counterfeit", "slow",
    "disappointed", "disappointing", "useless", "waste", "refund", "return",
    "returned", "dead", "stopped", "leaking", "overheating", "noisy", "flimsy",
    "scratched", "missing", "late", "delayed", "unresponsive", "fraud", "scam",
}

NEGATIONS = {"not", "no", "never", "neither", "hardly", "barely", "dont", "don't", "didnt", "didn't", "isnt", "isn't"}

PROMOTIONAL_PHRASES = [
    "best product ever",
    "must buy",
    "buy now",
    "100% genuine",
    "100% original",
    "worth every penny",
    "five stars",
    "5 stars",
    "highly recommend",
    "life changing",
    "mind blowing",
    "unbelievable deal",
    "don't think twice",
    "just go for it",
    "best in the market",
    "world's best",
    "number one",
    "super duper",
    "click the link",
    "promo code",
    "discount code",
]


def clean_text(text: str) -> str:
    text = text.strip()
    text = re.sub(r"\s+", " ", text)
    return text


def tokenize(text: str) -> List[str]:
    return re.findall(r"[a-zA-Z0-9']+", text.lower())


def identify_language(text: str) -> str:
    if not text.strip():
        return "unknown"
    if re.search(r"[\u0900-\u097F]", text):
        return "hi"
    if re.search(r"[\u0600-\u06FF]", text):
        return "ar"
    if re.search(r"[\u4E00-\u9FFF]", text):
        return "zh"
    tokens = set(tokenize(text))
    if len(tokens & {"el", "la", "los", "las", "muy", "bueno", "producto"}) >= 2:
        return "es"
    if len(tokens & {"le", "la", "les", "tres", "bon", "produit", "avec"}) >= 2:
        return "fr"
    if len(tokens & {"der", "die", "das", "und", "sehr", "gut", "produkt"}) >= 2:
        return "de"
    ascii_letters = sum(1 for c in text if c.isascii() and c.isalpha())
    if ascii_letters >= 3 or len(tokens) > 0:
        return "en"
    return "other"


def analyze_sentiment(text: str) -> Tuple[str, float]:
    tokens = tokenize(text)
    if not tokens:
        return "neutral", 0.0

    score = 0.0
    for idx, tok in enumerate(tokens):
        window = tokens[max(0, idx - 2) : idx]
        negated = any(w in NEGATIONS for w in window)
        if tok in POSITIVE_WORDS:
            score += -1.0 if negated else 1.0
        elif tok in NEGATIVE_WORDS:
            score += 0.7 if negated else -1.0

    normalized = max(-1.0, min(1.0, score / max(3.0, math.sqrt(len(tokens)))))
    if normalized >= 0.15:
        return "positive", round(normalized, 4)
    if normalized <= -0.15:
        return "negative", round(normalized, 4)
    return "neutral", round(normalized, 4)


def extract_text_features(text: str, rating: Optional[float] = None) -> Dict[str, Any]:
    cleaned = clean_text(text)
    tokens = tokenize(cleaned)
    content_tokens = [t for t in tokens if t not in STOPWORDS]
    sentences = [s.strip() for s in re.split(r"[.!?]+", cleaned) if s.strip()]

    word_count = len(tokens)
    char_count = len(cleaned)
    sentence_count = len(sentences)
    unique_words = len(set(tokens))
    word_diversity = round(unique_words / word_count, 4) if word_count > 0 else 0.0

    # Bigram repetition inside the review itself
    bigrams = [f"{tokens[i]} {tokens[i+1]}" for i in range(len(tokens) - 1)]
    bigram_counts = Counter(bigrams)
    repeated_bigrams = sum(c - 1 for c in bigram_counts.values() if c > 1)
    repeated_phrase_frequency = round(repeated_bigrams / max(1, len(bigrams)), 4)

    lowered = cleaned.lower()
    promo_hits = [p for p in PROMOTIONAL_PHRASES if p in lowered]
    promotional_wording_frequency = len(promo_hits)

    exclamations = cleaned.count("!")
    questions = cleaned.count("?")
    excessive_punctuation = round((exclamations + questions) / max(1, char_count), 4)

    alpha_chars = [c for c in cleaned if c.isalpha()]
    uppercase_ratio = round(
        sum(1 for c in alpha_chars if c.isupper()) / max(1, len(alpha_chars)), 4
    )

    sentiment_label, sentiment_score = analyze_sentiment(cleaned)
    sentiment_intensity = round(abs(sentiment_score), 4)

    # Rating-to-text consistency: only flag strong contradiction (e.g. 5-star with strongly negative text or 1-star with strongly positive text)
    text_rating_mismatch = 0.0
    if rating is not None:
        if rating >= 4.5 and sentiment_score <= -0.35:
            text_rating_mismatch = round(abs(sentiment_score), 4)
        elif rating <= 1.5 and sentiment_score >= 0.35:
            text_rating_mismatch = round(abs(sentiment_score), 4)

    # Generic praise detection (only when promotional phrases + very low specificity)
    specific_nouns_or_details = len([t for t in content_tokens if len(t) >= 5])
    generic_praise_score = 0.0
    if promo_hits and word_count <= 25 and specific_nouns_or_details <= 4:
        generic_praise_score = round(min(1.0, len(promo_hits) * 0.4 + 0.2), 4)

    return {
        "char_count": char_count,
        "word_count": word_count,
        "sentence_count": sentence_count,
        "word_diversity": word_diversity,
        "repeated_phrase_frequency": repeated_phrase_frequency,
        "promotional_wording_frequency": promotional_wording_frequency,
        "promotional_phrases_matched": promo_hits,
        "exclamation_count": exclamations,
        "excessive_punctuation": excessive_punctuation,
        "uppercase_ratio": uppercase_ratio,
        "sentiment": sentiment_label,
        "sentiment_score": sentiment_score,
        "sentiment_intensity": sentiment_intensity,
        "text_rating_mismatch": text_rating_mismatch,
        "generic_praise_score": generic_praise_score,
        "language": identify_language(cleaned),
    }


def extract_behavioural_features(
    reviewer_reviews: Optional[List[Dict[str, Any]]] = None,
    account_metadata: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    if not reviewer_reviews:
        return {
            "observed_review_count": None,
            "reviews_per_day": None,
            "products_reviewed": None,
            "repeated_rating_ratio": None,
            "account_age_days": (account_metadata or {}).get("account_age_days"),
        }

    total = len(reviewer_reviews)
    products = {r.get("product_id") for r in reviewer_reviews if r.get("product_id") is not None}
    ratings = [r.get("rating") for r in reviewer_reviews if r.get("rating") is not None]
    dates = sorted([d for d in (_to_utc_aware(r.get("review_date")) for r in reviewer_reviews) if d is not None])

    reviews_per_day = None
    if len(dates) >= 2:
        span_days = max(1.0, (dates[-1] - dates[0]).total_seconds() / 86400.0)
        reviews_per_day = round(total / span_days, 4)

    repeated_rating_ratio = None
    if ratings:
        most_common_count = Counter(ratings).most_common(1)[0][1]
        repeated_rating_ratio = round(most_common_count / len(ratings), 4)

    return {
        "observed_review_count": total,
        "reviews_per_day": reviews_per_day,
        "products_reviewed": len(products) if products else None,
        "repeated_rating_ratio": repeated_rating_ratio,
        "account_age_days": (account_metadata or {}).get("account_age_days"),
    }


def extract_temporal_features(
    review_date: Any = None,
    product_review_dates: Optional[List[Any]] = None,
) -> Dict[str, Any]:
    target_dt = _to_utc_aware(review_date)
    norm_dates = [d for d in (_to_utc_aware(x) for x in (product_review_dates or [])) if d is not None]
    if not target_dt or not norm_dates:
        return {
            "burst_count_24h": None,
            "burst_ratio_24h": None,
        }
    within_24h = sum(
        1
        for d in norm_dates
        if abs((d - target_dt).total_seconds()) <= 86400
    )
    return {
        "burst_count_24h": within_24h,
        "burst_ratio_24h": round(within_24h / max(1, len(norm_dates)), 4),
    }
