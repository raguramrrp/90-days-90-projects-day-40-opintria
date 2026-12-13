import re
from difflib import SequenceMatcher
from typing import Any, Dict, Optional, Tuple


STORAGE_PATTERN = re.compile(r"\b(\d+(?:\.\d+)?)\s*(gb|tb|mb)\b", re.IGNORECASE)
PACK_PATTERN = re.compile(r"\b(?:pack of|set of|x)\s*(\d+)\b|\b(\d+)\s*(?:pack|pcs|pieces)\b", re.IGNORECASE)
GENERATION_PATTERN = re.compile(r"\b(\d+(?:st|nd|rd|th)\s+gen(?:eration)?|gen\s*\d+|mk\s*\d+)\b", re.IGNORECASE)
COMMON_COLORS = {
    "black", "white", "blue", "red", "green", "silver", "gold", "grey", "gray",
    "midnight", "starlight", "titanium", "purple", "pink", "yellow", "orange",
    "graphite", "navy", "bronze", "beige", "brown",
}


def normalize_text(value: Optional[str]) -> str:
    if not value:
        return ""
    cleaned = re.sub(r"[^a-z0-9\s]", " ", value.lower())
    return re.sub(r"\s+", " ", cleaned).strip()


def extract_variant_attributes(title: str, explicit_attrs: Optional[Dict[str, Any]] = None) -> Dict[str, str]:
    attrs: Dict[str, str] = {}
    if explicit_attrs:
        for k, v in explicit_attrs.items():
            if v is not None and str(v).strip():
                attrs[k.lower().strip()] = normalize_text(str(v))

    lowered = title.lower()
    if "storage" not in attrs:
        m = STORAGE_PATTERN.search(lowered)
        if m:
            attrs["storage"] = f"{m.group(1)}{m.group(2).lower()}"

    if "pack_quantity" not in attrs:
        p = PACK_PATTERN.search(lowered)
        if p:
            qty = p.group(1) or p.group(2)
            if qty:
                attrs["pack_quantity"] = qty

    if "generation" not in attrs:
        g = GENERATION_PATTERN.search(lowered)
        if g:
            attrs["generation"] = normalize_text(g.group(1))

    if "color" not in attrs and "colour" not in attrs:
        tokens = set(normalize_text(title).split())
        matched_colors = sorted(tokens & COMMON_COLORS)
        if matched_colors:
            attrs["color"] = matched_colors[0]
    elif "colour" in attrs and "color" not in attrs:
        attrs["color"] = attrs.pop("colour")

    return attrs


def compare_variants(attrs_a: Dict[str, str], attrs_b: Dict[str, str]) -> Tuple[bool, list[str]]:
    """
    Compare two normalized variant attribute dictionaries.
    Returns (is_compatible, conflict_reasons).
    A 128 GB smartphone will NEVER match a 256 GB smartphone.
    """
    conflicts = []
    critical_keys = ["storage", "color", "size", "pack_quantity", "generation", "region", "warranty"]
    for key in critical_keys:
        va = attrs_a.get(key)
        vb = attrs_b.get(key)
        if va and vb and va != vb:
            conflicts.append(f"Variant mismatch on '{key}': '{va}' vs '{vb}'")
    return len(conflicts) == 0, conflicts


def match_product_identity(
    candidate: Dict[str, Any],
    existing: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Evaluate whether a candidate listing represents the same product and exact variant
    as an existing canonical product + variant.
    Returns match_confidence (0.0-1.0), match_status ('verified'|'requires_review'|'variant_mismatch'|'no_match'),
    and detailed evidence.
    """
    evidence = []
    cand_attrs = extract_variant_attributes(
        candidate.get("title", ""), candidate.get("variant_attributes")
    )
    exist_attrs = extract_variant_attributes(
        existing.get("canonical_name", ""), existing.get("variant_attributes")
    )
    variant_ok, variant_conflicts = compare_variants(cand_attrs, exist_attrs)

    # 1. Exact global identifiers (GTIN, UPC, EAN, ISBN)
    for id_field, conf, label in [
        ("gtin", 1.0, "Exact GTIN match"),
        ("upc", 0.99, "Exact UPC match"),
        ("ean", 0.99, "Exact EAN match"),
        ("isbn", 0.99, "Exact ISBN match"),
    ]:
        cv = normalize_text(candidate.get(id_field))
        ev = normalize_text(existing.get(id_field))
        if cv and ev:
            if cv == ev:
                evidence.append(f"{label}: {cv}")
                if not variant_ok:
                    return {
                        "match_confidence": 0.45,
                        "match_status": "variant_mismatch",
                        "variant_compatible": False,
                        "evidence": evidence + variant_conflicts,
                        "candidate_variant": cand_attrs,
                    }
                return {
                    "match_confidence": conf,
                    "match_status": "verified",
                    "variant_compatible": True,
                    "evidence": evidence,
                    "candidate_variant": cand_attrs,
                }
            else:
                return {
                    "match_confidence": 0.05,
                    "match_status": "no_match",
                    "variant_compatible": False,
                    "evidence": [f"{id_field.upper()} mismatch: '{cv}' vs '{ev}'"],
                    "candidate_variant": cand_attrs,
                }

    # 2. Manufacturer Part Number + Brand
    c_mpn = normalize_text(candidate.get("manufacturer_part_number"))
    e_mpn = normalize_text(existing.get("manufacturer_part_number"))
    c_brand = normalize_text(candidate.get("brand"))
    e_brand = normalize_text(existing.get("brand"))

    if c_mpn and e_mpn and c_mpn == e_mpn:
        if not c_brand or not e_brand or c_brand == e_brand:
            evidence.append(f"Manufacturer Part Number match: {c_mpn}")
            if not variant_ok:
                return {
                    "match_confidence": 0.48,
                    "match_status": "variant_mismatch",
                    "variant_compatible": False,
                    "evidence": evidence + variant_conflicts,
                    "candidate_variant": cand_attrs,
                }
            return {
                "match_confidence": 0.96,
                "match_status": "verified",
                "variant_compatible": True,
                "evidence": evidence,
                "candidate_variant": cand_attrs,
            }

    # 3. Brand + Model number
    c_model = normalize_text(candidate.get("model"))
    e_model = normalize_text(existing.get("model"))
    if c_brand and e_brand and c_brand != e_brand:
        return {
            "match_confidence": 0.1,
            "match_status": "no_match",
            "variant_compatible": False,
            "evidence": [f"Brand mismatch: '{c_brand}' vs '{e_brand}'"],
            "candidate_variant": cand_attrs,
        }

    if c_brand and e_brand and c_brand == e_brand and c_model and e_model:
        if c_model == e_model:
            evidence.append(f"Brand ({c_brand}) and Model ({c_model}) exact match")
            if not variant_ok:
                return {
                    "match_confidence": 0.50,
                    "match_status": "variant_mismatch",
                    "variant_compatible": False,
                    "evidence": evidence + variant_conflicts,
                    "candidate_variant": cand_attrs,
                }
            return {
                "match_confidence": 0.92,
                "match_status": "verified",
                "variant_compatible": True,
                "evidence": evidence,
                "candidate_variant": cand_attrs,
            }

    # 4. Normalized title similarity
    c_title = normalize_text(candidate.get("title", ""))
    e_title = normalize_text(existing.get("canonical_name", ""))
    title_sim = SequenceMatcher(None, c_title, e_title).ratio() if c_title and e_title else 0.0
    evidence.append(f"Normalized title similarity: {title_sim:.2f}")

    if not variant_ok:
        return {
            "match_confidence": round(min(0.55, title_sim * 0.6), 2),
            "match_status": "variant_mismatch",
            "variant_compatible": False,
            "evidence": evidence + variant_conflicts,
            "candidate_variant": cand_attrs,
        }

    if title_sim >= 0.85 and (not c_brand or not e_brand or c_brand == e_brand):
        return {
            "match_confidence": round(min(0.88, title_sim), 2),
            "match_status": "verified",
            "variant_compatible": True,
            "evidence": evidence,
            "candidate_variant": cand_attrs,
        }

    if title_sim >= 0.62:
        return {
            "match_confidence": round(title_sim, 2),
            "match_status": "requires_review",
            "variant_compatible": True,
            "evidence": evidence + ["Low-confidence title match requires manual confirmation."],
            "candidate_variant": cand_attrs,
        }

    return {
        "match_confidence": round(title_sim, 2),
        "match_status": "no_match",
        "variant_compatible": False,
        "evidence": evidence,
        "candidate_variant": cand_attrs,
    }
