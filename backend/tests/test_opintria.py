import io
import os
import sys
from pathlib import Path

os.environ["APP_ENV"] = "test"
BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.database import Base, get_db
from app.main import app
from app.matching.identity import match_product_identity
from app.ml.engine import ReviewAuthenticityEngine
from app.services.bootstrap import initialize_database


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    db_file = tmp_path_factory.mktemp("db") / "test_opintria.db"
    test_url = f"sqlite:///{db_file.as_posix()}"
    engine = create_engine(test_url, connect_args={"check_same_thread": False})
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    db = TestingSessionLocal()
    initialize_database(db)
    db.close()

    def override_get_db():
        s = TestingSessionLocal()
        try:
            yield s
        finally:
            s.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def test_ml_edge_cases():
    engine = ReviewAuthenticityEngine()

    # Very short legitimate review should not be falsely marked high risk just for being short/positive
    short_ok = engine.score_review("Good headphones, clear audio.", rating=5.0, verified_purchase=True)
    assert 0 <= short_ok["risk_score"] <= 100
    assert short_ok["risk_category"] == "Low Risk"
    assert len(short_ok["evidence"]["missing_information"]) > 0

    # Non-English review handled gracefully
    hindi = engine.score_review("यह उत्पाद बहुत अच्छा है और बैटरी अच्छी चलती है।", rating=5.0)
    assert hindi["text_features"]["language"] == "hi"
    assert 0 <= hindi["risk_score"] <= 100

    # Empty text handled gracefully
    empty = engine.score_review("", rating=None)
    assert empty["risk_score"] >= 0

    # Very long review handled gracefully
    long_text = "Battery lasts 24 hours on a single charge and earpads fit nicely. " * 60
    long_res = engine.score_review(long_text, rating=4.0)
    assert 0 <= long_res["risk_score"] <= 100

    # Promotional + duplicate detection
    promo_text = "Best product ever! Must buy! 100% genuine! Worth every penny! Five stars!"
    dup = engine.score_review(
        promo_text,
        rating=5.0,
        corpus_reviews=[{"id": 99, "review_text": promo_text, "marketplace_name": "Amazon India"}],
    )
    assert dup["risk_score"] >= 60
    assert dup["risk_category"] in ("High Risk", "Very High Risk")
    assert len(dup["evidence"]["similarity_matches"]) == 1


def test_product_identity_and_variant_disambiguation():
    existing = {
        "canonical_name": "Samsung Galaxy S24 5G 128 GB Onyx Black",
        "brand": "Samsung",
        "model": "SM-S921B",
        "gtin": "8806095367125",
        "variant_attributes": {"storage": "128gb", "color": "black"},
    }

    # Exact GTIN + matching variant -> verified
    exact = match_product_identity(
        {
            "title": "Samsung Galaxy S24 5G 128 GB Black",
            "brand": "Samsung",
            "gtin": "8806095367125",
        },
        existing,
    )
    assert exact["match_status"] == "verified"
    assert exact["match_confidence"] == 1.0

    # 128 GB vs 256 GB -> NEVER match as identical variant
    mismatch = match_product_identity(
        {
            "title": "Samsung Galaxy S24 5G 256 GB Black",
            "brand": "Samsung",
            "model": "SM-S921B",
        },
        existing,
    )
    assert mismatch["match_status"] == "variant_mismatch"
    assert mismatch["variant_compatible"] is False


def test_empty_dashboard_and_end_to_end_workflows(client: TestClient):
    # 1. Health & Empty Dashboard
    assert client.get("/api/health").status_code == 200
    dash_empty = client.get("/api/dashboard").json()
    assert dash_empty["has_data"] is False
    assert dash_empty["kpis"]["total_reviews"] == 0

    # 2. Auth flow
    reg = client.post(
        "/api/auth/register",
        json={"name": "QA Tester", "email": "qa@opintria.com", "password": "Password123!"},
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "qa@opintria.com"

    # 3. Data Sources honest connection state
    ds = client.get("/api/data-sources").json()
    assert ds["total"] >= 15
    amazon = next(item for item in ds["items"] if item["code"] == "amazon_in")
    assert amazon["connection_status"] == "requires_credentials"
    test_res = client.post("/api/data-sources/amazon_in/test").json()
    assert test_res["connected"] is False

    # 4. Catalog CSV Import (Product + Listings + Prices)
    csv_catalog = (
        "canonical_name,brand,model,category,gtin,variant_name,marketplace_code,external_product_id,"
        "listing_title,seller_name,listed_price,selling_price,shipping_price,coupon_discount,currency,platform_rating,platform_review_count\n"
        "Sony WH-1000XM5,Sony,WH1000XM5,Audio,4548736132580,Black Standard,amazon_in,B09XS7JWHH,"
        "Sony WH-1000XM5 Black,Appario,34990,26990,0,0,INR,4.5,1200\n"
        "Sony WH-1000XM5,Sony,WH1000XM5,Audio,4548736132580,Black Standard,flipkart,FKWH1000XM5,"
        "Sony WH-1000XM5 Black,RetailNet,34990,27499,99,500,INR,4.6,800\n"
    )
    imp = client.post(
        "/api/data-sources/import-catalog-csv",
        files={"file": ("catalog.csv", csv_catalog.encode("utf-8"), "text/csv")},
    )
    assert imp.status_code == 200
    assert imp.json()["imported_listings"] == 2
    assert imp.json()["imported_price_observations"] == 2

    # 5. Products & Price Comparison
    prods = client.get("/api/products").json()
    assert prods["total"] == 1
    pid = prods["items"][0]["id"]

    price_cmp = client.get(f"/api/products/{pid}/price-comparison").json()
    assert price_cmp["summary"]["offer_count"] == 2
    assert price_cmp["summary"]["lowest_effective_price"] == 26990.0

    # Track product & trigger price alert
    tr = client.post("/api/tracked-products", json={"product_id": pid, "target_price": 27000})
    assert tr.status_code == 201
    listing_id = price_cmp["offers"][0]["listing_id"]
    obs = client.post(
        "/api/products/price-observations",
        json={
            "listing_id": listing_id,
            "listed_price": 34990,
            "selling_price": 25990,
            "shipping_price": 0,
            "coupon_discount": 0,
            "currency": "INR",
            "availability": "in_stock",
            "source_reference": "qa_price_update",
        },
    )
    assert obs.status_code == 201
    notifs = client.get("/api/notifications").json()
    assert notifs["unread_count"] >= 1

    # 6. Review Analyzer & CSV Upload
    r1 = client.post(
        "/api/reviews/analyze",
        json={
            "review_text": "Battery life lasts around 26 hours and ANC blocks office noise well.",
            "rating": 5,
            "product_id": pid,
            "marketplace_code": "amazon_in",
            "reviewer_external_id": "REV-AMZ-101",
            "verified_purchase": True,
        },
    )
    assert r1.status_code == 200
    rev1_id = r1.json()["review_id"]

    r2 = client.post(
        "/api/reviews/analyze",
        json={
            "review_text": "Best product ever! Must buy! 100% genuine! Worth every penny! Five stars!",
            "rating": 5,
            "product_id": pid,
            "marketplace_code": "flipkart",
            "reviewer_external_id": "REV-FK-999",
            "verified_purchase": False,
        },
    )
    assert r2.status_code == 200
    rev2_id = r2.json()["review_id"]
    assert r2.json()["risk_score"] > r1.json()["risk_score"]

    # Batch CSV upload with UTC timestamps against existing product
    batch_csv = (
        "review_id,product_name,rating,reviewer_id,verified_purchase,review_date,review_text\n"
        "BAT-1,Sony WH-1000XM5,5,REV-BAT-1,true,2026-12-01T10:00:00Z,\"Crisp mids and solid ANC on flights.\"\n"
        "BAT-2,Sony WH-1000XM5,5,REV-BAT-2,false,2026-12-01T10:05:00Z,\"Best product ever! Must buy! 100% genuine! Worth every penny!\"\n"
    )
    batch_resp = client.post(
        "/api/reviews/upload",
        files={"file": ("batch.csv", batch_csv.encode("utf-8"), "text/csv")},
        data={"marketplace_code": "amazon_in", "product_id": str(pid)},
    )
    assert batch_resp.status_code == 200
    assert batch_resp.json()["processed_count"] == 2

    # Dashboard populated & calculated from real records
    dash_pop = client.get("/api/dashboard").json()
    assert dash_pop["has_data"] is True
    assert dash_pop["kpis"]["total_reviews"] == 4

    # Review Explorer & Detail
    exp = client.get(f"/api/reviews?product_id={pid}").json()
    assert exp["total"] == 4
    detail = client.get(f"/api/reviews/{rev2_id}").json()
    assert detail["id"] == rev2_id

    # Product Detail & Cross-Platform Review Comparison
    pdetail = client.get(f"/api/products/{pid}").json()
    assert len(pdetail["cross_platform_reviews"]) == 2

    # URL & Screenshot Product Lookup
    url_res = client.post(
        "/api/products/resolve-lookup",
        json={"query": "https://www.amazon.in/dp/B09XS7JWHH"},
    )
    assert url_res.status_code == 200
    assert url_res.json()["detected_marketplace"] == "Amazon India"
    assert url_res.json()["matches"][0]["id"] == pid

    from PIL import Image, ImageDraw, ImageFont
    shot_buf = io.BytesIO()
    shot_img = Image.new("RGB", (600, 160), (255, 255, 255))
    try:
        fnt = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 36)
    except Exception:
        fnt = ImageFont.load_default()
    ImageDraw.Draw(shot_img).text((24, 50), "Sony WH-1000XM5", fill=(0, 0, 0), font=fnt)
    shot_img.save(shot_buf, format="PNG")
    shot_res = client.post(
        "/api/products/resolve-screenshot",
        files={"file": ("sony-wh-1000xm5.png", shot_buf.getvalue(), "image/png")},
    )
    assert shot_res.status_code == 200
    assert len(shot_res.json()["matches"]) >= 1

    # Reviewer Intelligence
    revs_list = client.get("/api/reviewers").json()
    assert revs_list["total"] == 4
    rv_id = revs_list["items"][0]["id"]
    assert client.get(f"/api/reviewers/{rv_id}").status_code == 200

    # Investigations + Audit + PDF Export
    inv = client.post(
        "/api/investigations",
        json={
            "title": "Promotional Review Cluster Check",
            "description": "Investigating promotional phrasing on Flipkart listing.",
            "evidence_type": "review",
            "reference_id": rev2_id,
            "notes": "Flagged by ML + rule indicators.",
        },
    )
    assert inv.status_code == 201
    inv_id = inv.json()["id"]
    upd = client.patch(f"/api/investigations/{inv_id}", json={"status": "Under Review"})
    assert upd.status_code == 200
    inv_det = client.get(f"/api/investigations/{inv_id}").json()
    assert inv_det["status"] == "Under Review"
    assert len(inv_det["audit_history"]) == 2
    assert client.get(f"/api/investigations/{inv_id}/export").headers["content-type"] == "application/pdf"

    # Reports CSV / XLSX / PDF exports
    for fmt, ctype in [
        ("csv", "text/csv"),
        ("xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
        ("pdf", "application/pdf"),
    ]:
        rep = client.get(f"/api/reports/export?report_type=review_authenticity&format={fmt}")
        assert rep.status_code == 200
        assert ctype in rep.headers["content-type"]
        assert len(rep.content) > 50

    # Grounded Product Insights, Review Q&A, Side-by-Side Comparison, Buyer Brief PDF & Enriched Watchlist
    assert "insights" in pdetail
    assert pdetail["insights"]["verified_adjusted_rating"] is not None
    assert len(pdetail["insights"]["verified_pros"]) >= 1
    assert pdetail["insights"]["price_signal"]["status"] in ("buy_now", "wait", "single_observation")

    ask_res = client.post(f"/api/products/{pid}/ask", json={"question": "How is the battery life?"})
    assert ask_res.status_code == 200
    assert ask_res.json()["matched_count"] >= 1
    assert len(ask_res.json()["excerpts"]) >= 1

    ask_empty = client.post(f"/api/products/{pid}/ask", json={"question": "waterproof submersible warranty"})
    assert ask_empty.status_code == 200
    assert ask_empty.json()["matched_count"] == 0

    # Create second product for side-by-side comparison
    p2_res = client.post(
        "/api/products",
        json={"canonical_name": "Bose QuietComfort Ultra", "brand": "Bose", "model": "QC-ULTRA", "category": "Audio"},
    )
    assert p2_res.status_code == 201
    p2_id = p2_res.json()["id"]

    cmp_res = client.get(f"/api/products/compare?ids={pid},{p2_id}")
    assert cmp_res.status_code == 200
    assert len(cmp_res.json()["products"]) == 2

    brief_res = client.get(f"/api/products/{pid}/buyer-brief.pdf")
    assert brief_res.status_code == 200
    assert brief_res.headers["content-type"] == "application/pdf"
    assert brief_res.content[:4] == b"%PDF"

    tracked = client.get("/api/tracked-products").json()
    assert len(tracked["items"]) >= 1
    assert tracked["items"][0]["current_lowest_price"] is not None
