import io
from datetime import datetime, timezone
from typing import Optional

import pandas as pd
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.connectors.registry import CONNECTOR_REGISTRY
from app.core.config import settings
from app.core.database import get_db
from app.matching.identity import extract_variant_attributes, match_product_identity
from app.models.entities import (
    Marketplace,
    MarketplaceListing,
    ModelVersion,
    PriceObservation,
    Product,
    ProductVariant,
    Review,
)
from app.services.review_pipeline import analyze_and_persist_review

router = APIRouter(prefix="/api", tags=["Data Sources & Settings"])


@router.get("/data-sources")
def list_data_sources(db: Session = Depends(get_db)):
    rows = db.query(Marketplace).order_by(Marketplace.id.asc()).all()
    items = []
    for m in rows:
        connector = CONNECTOR_REGISTRY.get(m.code)
        meta = connector.get_metadata() if connector else {}
        items.append(
            {
                "id": m.id,
                "code": m.code,
                "name": m.name,
                "country": m.country,
                "currency": m.currency,
                "integration_type": m.integration_type,
                "connection_status": m.connection_status,
                "authorization_status": (
                    "Authorized" if (connector and connector.is_configured()) else "Authorization Required"
                ),
                "last_successful_retrieval": (
                    m.last_successful_retrieval.isoformat() if m.last_successful_retrieval else None
                ),
                "last_error": m.last_error,
                "capabilities": m.capabilities,
                "rate_limit_info": m.rate_limit_info,
                "required_env_vars": meta.get("required_env_vars", []),
            }
        )
    return {"total": len(items), "items": items}


@router.post("/data-sources/{code}/test")
def test_data_source(code: str, db: Session = Depends(get_db)):
    connector = CONNECTOR_REGISTRY.get(code)
    if not connector:
        raise HTTPException(status_code=404, detail="Data source connector not found")

    res = connector.test_connection()
    mkt = db.query(Marketplace).filter(Marketplace.code == code).first()
    if mkt:
        mkt.connection_status = res.status
        mkt.last_error = None if res.connected else res.message
        if res.connected:
            mkt.last_successful_retrieval = res.checked_at
        db.commit()

    return {
        "code": code,
        "connected": res.connected,
        "status": res.status,
        "message": res.message,
        "checked_at": res.checked_at.isoformat(),
    }


@router.post("/data-sources/import-catalog-csv")
async def import_catalog_csv(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    """
    Import authorized product, variant, listing, price observation, and optional review records from CSV.
    """
    filename = (file.filename or "").lower()
    if not (filename.endswith(".csv") or filename.endswith(".xlsx")):
        raise HTTPException(status_code=400, detail="Only .csv and .xlsx files are supported.")
    content = await file.read()
    if len(content) > settings.max_upload_bytes:
        raise HTTPException(status_code=413, detail="File exceeds maximum allowed upload size.")

    try:
        df = pd.read_csv(io.BytesIO(content)) if filename.endswith(".csv") else pd.read_excel(io.BytesIO(content))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to parse file: {exc}") from exc

    required = {"canonical_name", "brand", "category", "marketplace_code", "external_product_id", "selling_price"}
    cols = {c.lower().strip(): c for c in df.columns}
    if not required.issubset(set(cols.keys())):
        raise HTTPException(
            status_code=400,
            detail=f"Missing required columns: {sorted(required - set(cols.keys()))}",
        )

    imported_listings = 0
    imported_prices = 0
    imported_reviews = 0

    for idx, row in df.head(500).iterrows():
        m_code = str(row[cols["marketplace_code"]]).strip()
        mkt = db.query(Marketplace).filter(Marketplace.code == m_code).first()
        if not mkt:
            continue

        c_name = str(row[cols["canonical_name"]]).strip()
        brand = str(row[cols["brand"]]).strip()
        category = str(row[cols["category"]]).strip()
        model = str(row[cols["model"]]).strip() if "model" in cols and pd.notna(row[cols["model"]]) else None
        gtin = str(row[cols["gtin"]]).strip() if "gtin" in cols and pd.notna(row[cols["gtin"]]) else None

        prod = None
        if gtin:
            prod = db.query(Product).filter(Product.gtin == gtin).first()
        if not prod:
            prod = db.query(Product).filter(Product.canonical_name == c_name, Product.brand == brand).first()
        if not prod:
            prod = Product(
                canonical_name=c_name,
                brand=brand,
                model=model,
                category=category,
                gtin=gtin,
                specifications={},
            )
            db.add(prod)
            db.flush()

        variant_name = (
            str(row[cols["variant_name"]]).strip()
            if "variant_name" in cols and pd.notna(row[cols["variant_name"]])
            else "Standard"
        )
        v_attrs = extract_variant_attributes(variant_name)
        var_id_str = "|".join(f"{k}={v}" for k, v in sorted(v_attrs.items())) or variant_name.lower()
        variant = (
            db.query(ProductVariant)
            .filter(ProductVariant.product_id == prod.id, ProductVariant.variant_identifier == var_id_str)
            .first()
        )
        if not variant:
            variant = ProductVariant(
                product_id=prod.id,
                variant_name=variant_name,
                attributes=v_attrs,
                variant_identifier=var_id_str,
            )
            db.add(variant)
            db.flush()

        ext_pid = str(row[cols["external_product_id"]]).strip()
        listing_title = (
            str(row[cols["listing_title"]]).strip()
            if "listing_title" in cols and pd.notna(row[cols["listing_title"]])
            else f"{c_name} ({variant_name})"
        )

        match_res = match_product_identity(
            {
                "title": listing_title,
                "brand": brand,
                "model": model,
                "gtin": gtin,
                "variant_attributes": v_attrs,
            },
            {
                "canonical_name": f"{prod.canonical_name} {variant.variant_name}",
                "brand": prod.brand,
                "model": prod.model,
                "gtin": prod.gtin,
                "variant_attributes": variant.attributes,
            },
        )

        listing = (
            db.query(MarketplaceListing)
            .filter(
                MarketplaceListing.marketplace_id == mkt.id,
                MarketplaceListing.external_product_id == ext_pid,
            )
            .first()
        )
        if not listing:
            listing = MarketplaceListing(
                marketplace_id=mkt.id,
                product_id=prod.id,
                variant_id=variant.id,
                external_product_id=ext_pid,
                product_url=str(row[cols["product_url"]]).strip() if "product_url" in cols and pd.notna(row[cols["product_url"]]) else None,
                seller_name=str(row[cols["seller_name"]]).strip() if "seller_name" in cols and pd.notna(row[cols["seller_name"]]) else None,
                listing_title=listing_title,
                platform_rating=float(row[cols["platform_rating"]]) if "platform_rating" in cols and pd.notna(row[cols["platform_rating"]]) else None,
                platform_review_count=int(row[cols["platform_review_count"]]) if "platform_review_count" in cols and pd.notna(row[cols["platform_review_count"]]) else None,
                match_confidence=match_res["match_confidence"],
                match_status=match_res["match_status"],
                match_evidence={"reasons": match_res["evidence"]},
            )
            db.add(listing)
            db.flush()
            imported_listings += 1

        selling_price = float(row[cols["selling_price"]])
        listed_price = (
            float(row[cols["listed_price"]])
            if "listed_price" in cols and pd.notna(row[cols["listed_price"]])
            else selling_price
        )
        shipping_price = (
            float(row[cols["shipping_price"]])
            if "shipping_price" in cols and pd.notna(row[cols["shipping_price"]])
            else 0.0
        )
        coupon_discount = (
            float(row[cols["coupon_discount"]])
            if "coupon_discount" in cols and pd.notna(row[cols["coupon_discount"]])
            else 0.0
        )
        currency = (
            str(row[cols["currency"]]).strip()
            if "currency" in cols and pd.notna(row[cols["currency"]])
            else mkt.currency
        )
        obs_dt = datetime.now(timezone.utc)
        if "observed_at" in cols and pd.notna(row[cols["observed_at"]]):
            try:
                obs_dt = pd.to_datetime(row[cols["observed_at"]], utc=True).to_pydatetime()
            except Exception:
                pass

        db.add(
            PriceObservation(
                listing_id=listing.id,
                listed_price=listed_price,
                selling_price=selling_price,
                shipping_price=shipping_price,
                coupon_discount=coupon_discount,
                currency=currency,
                availability=str(row[cols["availability"]]).strip() if "availability" in cols and pd.notna(row[cols["availability"]]) else "in_stock",
                observed_at=obs_dt,
                source_reference=f"authorized_import:{file.filename}#row={idx+1}",
            )
        )
        imported_prices += 1
        mkt.last_successful_retrieval = datetime.now(timezone.utc)

        if "review_text" in cols and pd.notna(row[cols["review_text"]]) and str(row[cols["review_text"]]).strip():
            analyze_and_persist_review(
                db,
                review_text=str(row[cols["review_text"]]).strip(),
                rating=float(row[cols["rating"]]) if "rating" in cols and pd.notna(row[cols["rating"]]) else None,
                marketplace_code=m_code,
                product_id=prod.id,
                reviewer_external_id=str(row[cols["reviewer_id"]]).strip() if "reviewer_id" in cols and pd.notna(row[cols["reviewer_id"]]) else None,
                verified_purchase=bool(row[cols["verified_purchase"]]) if "verified_purchase" in cols and pd.notna(row[cols["verified_purchase"]]) else None,
                source_reference=f"authorized_import:{file.filename}#row={idx+1}",
                save_to_db=True,
            )
            imported_reviews += 1

    db.commit()
    return {
        "filename": file.filename,
        "imported_listings": imported_listings,
        "imported_price_observations": imported_prices,
        "imported_reviews": imported_reviews,
    }


@router.get("/settings")
def get_settings_info(db: Session = Depends(get_db)):
    models = db.query(ModelVersion).order_by(ModelVersion.created_at.desc()).all()
    review_count = db.query(Review).count()
    product_count = db.query(Product).count()
    return {
        "environment": settings.APP_ENV,
        "max_upload_size_mb": settings.MAX_UPLOAD_SIZE_MB,
        "database_backend": "PostgreSQL" if "postgres" in settings.DATABASE_URL else "SQLite",
        "stored_records": {"reviews": review_count, "products": product_count},
        "model_versions": [
            {
                "id": mv.id,
                "model_name": mv.model_name,
                "version": mv.version,
                "evaluation_metrics": mv.evaluation_metrics,
                "training_dataset_reference": mv.training_dataset_reference,
                "created_at": mv.created_at.isoformat(),
            }
            for mv in models
        ],
    }


@router.delete("/settings/purge-reviews")
def purge_reviews(confirm: bool = False, db: Session = Depends(get_db)):
    if not confirm:
        raise HTTPException(status_code=400, detail="Set confirm=true to purge review records.")
    deleted = db.query(Review).delete()
    db.commit()
    return {"deleted_reviews": deleted}
