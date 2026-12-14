import os
import re
import subprocess
import tempfile
from pathlib import Path
from typing import Any, Dict, List, Optional
from urllib.parse import parse_qs, unquote, urlparse

from sqlalchemy.orm import Session

from app.matching.identity import match_product_identity, normalize_text
from app.models.entities import Marketplace, MarketplaceListing, PriceObservation, Product


OCR_SCRIPT_PATH = Path(__file__).resolve().parent / "winrt_ocr.ps1"

DOMAIN_MARKETPLACE_MAP = {
    "amazon.in": "Amazon India",
    "amzn.in": "Amazon India",
    "amazon.com": "Amazon US",
    "flipkart.com": "Flipkart",
    "fkrt.it": "Flipkart",
    "croma.com": "Croma",
    "reliancedigital.in": "Reliance Digital",
    "vijaysales.com": "Vijay Sales",
    "tatacliq.com": "Tata CLiQ",
    "myntra.com": "Myntra",
    "ajio.com": "AJIO",
    "nykaa.com": "Nykaa",
    "meesho.com": "Meesho",
    "ebay.com": "eBay",
    "walmart.com": "Walmart",
    "bestbuy.com": "Best Buy",
}

NOISE_URL_WORDS = {
    "dp", "gp", "product", "p", "itm", "buy", "ref", "sr", "keywords", "qid",
    "dib", "th", "psc", "sp", "html", "htm", "www", "http", "https", "com", "in",
}


def parse_product_url(raw_url: str) -> Dict[str, Optional[str]]:
    url = raw_url.strip()
    if not url.startswith(("http://", "https://")):
        url = f"https://{url}"
    parsed = urlparse(url)
    host = (parsed.netloc or "").lower().removeprefix("www.")

    detected_marketplace = None
    for domain, name in DOMAIN_MARKETPLACE_MAP.items():
        if domain in host:
            detected_marketplace = name
            break

    external_id = None
    asin_match = re.search(r"/(?:dp|gp/product)/([A-Z0-9]{10})(?:[/?]|$)", parsed.path, re.IGNORECASE)
    if asin_match:
        external_id = asin_match.group(1).upper()
    else:
        qs = parse_qs(parsed.query)
        if "pid" in qs and qs["pid"]:
            external_id = qs["pid"][0].strip()

    raw_slug = unquote(parsed.path)
    tokens = [
        t
        for t in re.split(r"[^a-zA-Z0-9]+", raw_slug)
        if t and t.lower() not in NOISE_URL_WORDS and len(t) >= 2
    ]
    # Remove ASIN-like token from human query string if captured
    if external_id:
        tokens = [t for t in tokens if t.upper() != external_id.upper()]

    extracted_query = " ".join(tokens[:12]).strip()
    return {
        "normalized_url": raw_url.strip(),
        "detected_marketplace": detected_marketplace,
        "external_product_id": external_id,
        "extracted_query": extracted_query,
    }


def extract_text_from_screenshot(image_bytes: bytes, suffix: str = ".png") -> Dict[str, Any]:
    if not OCR_SCRIPT_PATH.exists():
        return {"ocr_engine": "unavailable", "extracted_text": "", "error": "OCR script missing."}

    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(image_bytes)
            tmp_path = tmp.name

        proc = subprocess.run(
            [
                "powershell",
                "-NoProfile",
                "-ExecutionPolicy",
                "Bypass",
                "-File",
                str(OCR_SCRIPT_PATH),
                tmp_path,
            ],
            capture_output=True,
            text=True,
            timeout=12,
        )
        text = (proc.stdout or "").strip()
        if proc.returncode == 0 and text:
            return {"ocr_engine": "windows_winrt_ocr", "extracted_text": text, "error": None}
        return {
            "ocr_engine": "windows_winrt_ocr",
            "extracted_text": "",
            "error": (proc.stderr or "").strip() or None,
        }
    except Exception as exc:
        return {"ocr_engine": "unavailable", "extracted_text": "", "error": str(exc)}
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass


def search_catalog_by_text_or_url(db: Session, query_text: str) -> Dict[str, Any]:
    raw = (query_text or "").strip()
    is_url = bool(
        re.match(r"^https?://", raw, re.IGNORECASE)
        or any(dom in raw.lower() for dom in DOMAIN_MARKETPLACE_MAP)
    )

    url_info: Dict[str, Optional[str]] = {}
    search_terms = raw

    if is_url:
        url_info = parse_product_url(raw)
        if url_info.get("extracted_query"):
            search_terms = url_info["extracted_query"] or raw

        # Check direct listing URL or external product ID match first
        direct_listing = None
        if url_info.get("external_product_id"):
            direct_listing = (
                db.query(MarketplaceListing)
                .filter(MarketplaceListing.external_product_id.ilike(url_info["external_product_id"]))
                .first()
            )
        if not direct_listing:
            norm_path = urlparse(raw if raw.startswith("http") else f"https://{raw}").path.rstrip("/")
            if len(norm_path) >= 4:
                direct_listing = (
                    db.query(MarketplaceListing)
                    .filter(MarketplaceListing.product_url.ilike(f"%{norm_path}%"))
                    .first()
                )
        if direct_listing:
            prod = db.query(Product).filter(Product.id == direct_listing.product_id).first()
            if prod:
                return {
                    "mode": "url_exact_match",
                    "detected_marketplace": url_info.get("detected_marketplace"),
                    "external_product_id": url_info.get("external_product_id"),
                    "extracted_query": prod.canonical_name,
                    "matches": [_serialize_product_match(db, prod, 1.0, "Exact listing URL/ID match")],
                }

    # Token + identifier matching across stored products
    norm_query = normalize_text(search_terms)
    query_tokens = {t for t in norm_query.split() if len(t) >= 2}
    products = db.query(Product).all()
    scored: List[Dict[str, Any]] = []

    for prod in products:
        if prod.brand == "Unspecified" and not prod.listings:
            continue

        # Exact GTIN / UPC / EAN / Model / External Listing ID hit inside query
        if prod.gtin and prod.gtin.lower() in raw.lower():
            scored.append(_serialize_product_match(db, prod, 1.0, f"Exact GTIN match ({prod.gtin})"))
            continue
        if prod.model and len(prod.model) >= 4 and prod.model.lower() in raw.lower():
            scored.append(_serialize_product_match(db, prod, 0.96, f"Exact model match ({prod.model})"))
            continue
        ext_hit = next(
            (
                lst.external_product_id
                for lst in prod.listings
                if lst.external_product_id and len(lst.external_product_id) >= 5 and lst.external_product_id.lower() in raw.lower()
            ),
            None,
        )
        if ext_hit:
            scored.append(_serialize_product_match(db, prod, 0.98, f"Exact listing ID match ({ext_hit})"))
            continue

        prod_text = normalize_text(
            f"{prod.canonical_name} {prod.brand} {prod.model or ''} {prod.category}"
        )
        prod_tokens = {t for t in prod_text.split() if len(t) >= 2}
        if not query_tokens or not prod_tokens:
            continue

        overlap = query_tokens & prod_tokens
        if not overlap:
            continue

        # Favor product token recall so noisy full-page screenshots still match accurately
        token_recall = len(overlap) / max(1, len(prod_tokens))
        query_precision = len(overlap) / max(1, len(query_tokens))
        id_res = match_product_identity(
            {"title": search_terms},
            {"canonical_name": prod.canonical_name, "brand": prod.brand, "model": prod.model},
        )
        conf = round(min(0.95, max(id_res["match_confidence"], 0.78 * token_recall + 0.22 * query_precision)), 2)

        brand_hit = normalize_text(prod.brand) in overlap
        cat_hit = normalize_text(prod.category) in overlap
        if len(overlap) >= 2 or (len(overlap) == 1 and (brand_hit or cat_hit)) or token_recall >= 0.45:
            scored.append(
                _serialize_product_match(
                    db,
                    prod,
                    conf,
                    f"Matched terms: {', '.join(sorted(overlap))}",
                )
            )

    scored.sort(key=lambda x: x["confidence"], reverse=True)
    return {
        "mode": "url_slug_match" if is_url else "text_match",
        "detected_marketplace": url_info.get("detected_marketplace"),
        "external_product_id": url_info.get("external_product_id"),
        "extracted_query": search_terms,
        "matches": scored[:8],
    }


def _serialize_product_match(db: Session, prod: Product, confidence: float, reason: str) -> Dict[str, Any]:
    listings = (
        db.query(MarketplaceListing, Marketplace)
        .join(Marketplace, Marketplace.id == MarketplaceListing.marketplace_id)
        .filter(MarketplaceListing.product_id == prod.id)
        .all()
    )
    lowest_price = None
    currency = "INR"
    for lst, _mkt in listings:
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

    return {
        "id": prod.id,
        "canonical_name": prod.canonical_name,
        "brand": prod.brand,
        "model": prod.model,
        "category": prod.category,
        "image_url": prod.image_url,
        "marketplaces": list({m.name for _l, m in listings}),
        "latest_verified_price": lowest_price,
        "currency": currency,
        "confidence": confidence,
        "reason": reason,
    }
