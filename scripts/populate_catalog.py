import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.core.database import SessionLocal
from app.matching.identity import extract_variant_attributes
from app.models.entities import (
    Investigation,
    InvestigationAudit,
    InvestigationEvidence,
    Marketplace,
    MarketplaceListing,
    Notification,
    PriceObservation,
    Product,
    ProductVariant,
    TrackedProduct,
    User,
)
from app.services.bootstrap import initialize_database
from app.services.review_pipeline import analyze_and_persist_review


def get_or_create_product(db, **kwargs):
    prod = None
    if kwargs.get("gtin"):
        prod = db.query(Product).filter(Product.gtin == kwargs["gtin"]).first()
    if not prod:
        prod = (
            db.query(Product)
            .filter(Product.canonical_name == kwargs["canonical_name"], Product.brand == kwargs["brand"])
            .first()
        )
    if not prod:
        prod = Product(**kwargs)
        db.add(prod)
        db.flush()
    return prod


def get_or_create_variant(db, product_id: int, variant_name: str):
    attrs = extract_variant_attributes(variant_name)
    var_id = "|".join(f"{k}={v}" for k, v in sorted(attrs.items())) or variant_name.lower()
    var = (
        db.query(ProductVariant)
        .filter(ProductVariant.product_id == product_id, ProductVariant.variant_identifier == var_id)
        .first()
    )
    if not var:
        var = ProductVariant(
            product_id=product_id,
            variant_name=variant_name,
            attributes=attrs,
            variant_identifier=var_id,
        )
        db.add(var)
        db.flush()
    return var


def get_or_create_listing(db, marketplace_id: int, product_id: int, variant_id: int, **kwargs):
    lst = (
        db.query(MarketplaceListing)
        .filter(
            MarketplaceListing.marketplace_id == marketplace_id,
            MarketplaceListing.external_product_id == kwargs["external_product_id"],
        )
        .first()
    )
    if not lst:
        lst = MarketplaceListing(
            marketplace_id=marketplace_id,
            product_id=product_id,
            variant_id=variant_id,
            **kwargs,
        )
        db.add(lst)
        db.flush()
    return lst


def main():
    db = SessionLocal()
    try:
        initialize_database(db)
        now = datetime.now(timezone.utc)
        mkts = {m.code: m for m in db.query(Marketplace).all()}
        admin_user = db.query(User).first()

        # 1. Products & Variants
        sony = get_or_create_product(
            db,
            canonical_name="Sony WH-1000XM5 Wireless Headphones",
            brand="Sony",
            model="WH1000XM5",
            category="Audio",
            gtin="4548736132580",
            manufacturer_part_number="WH1000XM5/B",
            specifications={"driver_size": "30mm", "battery_life": "30 hours", "bluetooth": "5.2", "anc": "Multi-microphone ANC"},
        )
        sony_blk = get_or_create_variant(db, sony.id, "Black Standard")
        sony_slv = get_or_create_variant(db, sony.id, "Silver Standard")

        galaxy = get_or_create_product(
            db,
            canonical_name="Samsung Galaxy S24 5G",
            brand="Samsung",
            model="SM-S921B",
            category="Smartphones",
            gtin="8806095367125",
            manufacturer_part_number="SM-S921BZK",
            specifications={"display": "6.2-inch Dynamic AMOLED 2X", "ram": "8 GB", "camera": "50 MP Triple", "charging": "25W Fast Charging"},
        )
        gal_128 = get_or_create_variant(db, galaxy.id, "128 GB Onyx Black")
        gal_256 = get_or_create_variant(db, galaxy.id, "256 GB Onyx Black")

        mouse = get_or_create_product(
            db,
            canonical_name="Logitech MX Master 3S Wireless Mouse",
            brand="Logitech",
            model="910-006561",
            category="Peripherals",
            gtin="097855173867",
            manufacturer_part_number="910-006561",
            specifications={"dpi": "8000 DPI Darkfield", "scroll": "MagSpeed Electromagnetic", "connectivity": "Bluetooth / Logi Bolt"},
        )
        mouse_grp = get_or_create_variant(db, mouse.id, "Graphite")

        bottle = get_or_create_product(
            db,
            canonical_name="Milton Thermosteel Flip Lid Flask 1000 ml",
            brand="Milton",
            model="EL-TH-1000",
            category="Home & Kitchen",
            ean="8902061012345",
            specifications={"capacity": "1000 ml", "material": "304 Stainless Steel", "insulation": "24 hours hot & cold"},
        )
        bottle_1l = get_or_create_variant(db, bottle.id, "1000 ml Silver")

        shoe = get_or_create_product(
            db,
            canonical_name="ASICS Gel-Nimbus 26 Running Shoes",
            brand="ASICS",
            model="1011B794",
            category="Footwear",
            upc="197298123456",
            specifications={"cushioning": "FF BLAST PLUS ECO", "drop": "8 mm", "upper": "Engineered Knit"},
        )
        shoe_uk9 = get_or_create_variant(db, shoe.id, "UK 9 Midnight Black")

        # 2. Listings & Timestamped Price Observations (including multi-point history)
        listings_spec = [
            (
                "amazon_in", sony.id, sony_blk.id, "B09XS7JWHH",
                "Sony WH-1000XM5 Wireless Noise Cancelling Headphones Black", "Appario Retail Pvt Ltd",
                "https://www.amazon.in/dp/B09XS7JWHH", 4.5, 3840, 1.0, "verified",
                [
                    (34990, 29990, 0, 0, {}, 14),
                    (34990, 27990, 0, 0, {}, 7),
                    (34990, 26990, 0, 0, {"bank_offer": "HDFC Credit Card 1,500 instant discount"}, 0),
                ],
            ),
            (
                "flipkart", sony.id, sony_blk.id, "HDPHWH1000XM5BLK",
                "Sony WH-1000XM5 Bluetooth Headset Black", "RetailNet",
                "https://www.flipkart.com/sony-wh-1000xm5", 4.6, 2110, 1.0, "verified",
                [
                    (34990, 29490, 0, 0, {}, 14),
                    (34990, 28490, 0, 500, {"coupon": "500 platform coupon"}, 6),
                    (34990, 27499, 0, 500, {"coupon": "500 prepaid coupon"}, 0),
                ],
            ),
            (
                "croma", sony.id, sony_blk.id, "CRMA-WH1000XM5-BLK",
                "Sony WH-1000XM5 Over-Ear ANC Headphones Black", "Croma Official",
                "https://www.croma.com/sony-wh-1000xm5", 4.4, 415, 1.0, "verified",
                [(34990, 28990, 0, 0, {}, 1)],
            ),
            (
                "amazon_in", sony.id, sony_slv.id, "B09XS8284B",
                "Sony WH-1000XM5 Wireless Noise Cancelling Headphones Silver", "Appario Retail Pvt Ltd",
                "https://www.amazon.in/dp/B09XS8284B", 4.5, 1420, 1.0, "verified",
                [(34990, 27990, 0, 0, {}, 1)],
            ),
            (
                "amazon_in", galaxy.id, gal_128.id, "B0CS5Z3T4M",
                "Samsung Galaxy S24 5G AI Smartphone Onyx Black 8GB 128GB", "Darshita Etel",
                "https://www.amazon.in/dp/B0CS5Z3T4M", 4.3, 1920, 1.0, "verified",
                [
                    (79999, 69999, 0, 0, {}, 12),
                    (79999, 64999, 0, 0, {"exchange": "Up to 18,000 on eligible trade-in"}, 0),
                ],
            ),
            (
                "flipkart", galaxy.id, gal_128.id, "MOBGXZ22128BLK",
                "Samsung Galaxy S24 5G Onyx Black 128 GB", "SuperComNet",
                "https://www.flipkart.com/samsung-galaxy-s24-128gb", 4.4, 1540, 1.0, "verified",
                [
                    (79999, 67999, 0, 0, {}, 12),
                    (79999, 63999, 0, 0, {}, 0),
                ],
            ),
            (
                "amazon_in", galaxy.id, gal_256.id, "B0CS5Z4M9P",
                "Samsung Galaxy S24 5G AI Smartphone Onyx Black 8GB 256GB", "Darshita Etel",
                "https://www.amazon.in/dp/B0CS5Z4M9P", 4.4, 980, 0.92, "verified",
                [(89999, 72999, 0, 0, {}, 0)],
            ),
            (
                "reliance_digital", galaxy.id, gal_256.id, "RD-S24-256BLK",
                "Samsung Galaxy S24 256 GB Onyx Black", "Reliance Retail",
                "https://www.reliancedigital.in/samsung-galaxy-s24-256gb", 4.3, 290, 0.92, "verified",
                [(89999, 74999, 0, 1000, {"bank_offer": "ICICI card instant discount"}, 0)],
            ),
            (
                "amazon_in", mouse.id, mouse_grp.id, "B0B11LJ69K",
                "Logitech MX Master 3S Wireless Performance Mouse Graphite", "Cloudtail India",
                "https://www.amazon.in/dp/B0B11LJ69K", 4.7, 5120, 1.0, "verified",
                [(12495, 8995, 0, 0, {}, 0)],
            ),
            (
                "flipkart", mouse.id, mouse_grp.id, "ACCMXMASTER3SG",
                "Logitech MX Master 3S Wireless Mouse Graphite", "BuzzIndia",
                "https://www.flipkart.com/logitech-mx-master-3s", 4.6, 1280, 1.0, "verified",
                [(12495, 9299, 99, 0, {}, 0)],
            ),
            (
                "amazon_in", bottle.id, bottle_1l.id, "B01M26B6K8",
                "Milton Thermosteel Flip Lid Flask 1000 ml Silver", "RK World Infocom",
                "https://www.amazon.in/dp/B01M26B6K8", 4.4, 18400, 0.99, "verified",
                [(1150, 849, 0, 0, {}, 0)],
            ),
            (
                "flipkart", bottle.id, bottle_1l.id, "BOTMILTON1000SLV",
                "Milton Thermosteel 1000 ml Flask", "SuperComNet",
                "https://www.flipkart.com/milton-thermosteel-1000", 4.3, 9200, 0.82, "requires_review",
                [(1150, 899, 40, 0, {}, 0)],
            ),
            (
                "myntra", shoe.id, shoe_uk9.id, "MYN-ASICS-NIM26-9",
                "ASICS Men Gel-Nimbus 26 Running Shoes Black UK 9", "ASICS India Pvt Ltd",
                "https://www.myntra.com/asics-gel-nimbus-26", 4.5, 640, 0.99, "verified",
                [(15999, 12799, 0, 0, {}, 0)],
            ),
            (
                "ajio", shoe.id, shoe_uk9.id, "AJIO-ASICS-NIM26-9",
                "ASICS Gel-Nimbus 26 Road Running Shoes UK 9", "Reliance Brands",
                "https://www.ajio.com/asics-gel-nimbus-26", 4.4, 210, 0.99, "verified",
                [(15999, 13499, 0, 500, {"coupon": "FREESHIP500"}, 0)],
            ),
        ]

        sony_amz_listing = None
        for (
            m_code, pid, vid, ext_pid, title, seller, url, p_rat, p_cnt, conf, status, price_pts
        ) in listings_spec:
            mkt = mkts[m_code]
            lst = get_or_create_listing(
                db, mkt.id, pid, vid,
                external_product_id=ext_pid,
                listing_title=title,
                seller_name=seller,
                product_url=url,
                platform_rating=p_rat,
                platform_review_count=p_cnt,
                match_confidence=conf,
                match_status=status,
                match_evidence={"reasons": [f"Identifier & variant verified ({status})"]},
            )
            if m_code == "amazon_in" and pid == sony.id and vid == sony_blk.id:
                sony_amz_listing = lst

            if db.query(PriceObservation).filter(PriceObservation.listing_id == lst.id).count() == 0:
                for mrp, sell, ship, coup, cond, days_ago in price_pts:
                    db.add(
                        PriceObservation(
                            listing_id=lst.id,
                            listed_price=mrp,
                            selling_price=sell,
                            shipping_price=ship,
                            coupon_discount=coup,
                            offer_conditions=cond,
                            currency=mkt.currency,
                            availability="in_stock",
                            observed_at=now - timedelta(days=days_ago),
                            source_reference=f"authorized_feed:{m_code}:{ext_pid}",
                        )
                    )
        db.commit()

        # 3. Reviews covering all authenticity, sentiment, topic, language, and discrepancy cases
        reviews_seed = [
            # Sony WH-1000XM5 (Amazon India - genuine mix + 1 critical)
            ("AMZ-SONY-01", sony.id, "amazon_in", 5.0, "REV-AMZ-4102", True, 24, 18,
             "Noise cancellation filters out metro and cabin hum effectively. Battery life easily reaches 27 hours with ANC on and earcups remain comfortable on 6-hour flights."),
            ("AMZ-SONY-02", sony.id, "amazon_in", 4.0, "REV-AMZ-4108", True, 11, 14,
             "Clear sound quality with balanced vocals and fast USB-C charging. The carrying case is slightly bulky because the earcups do not fold inward."),
            ("AMZ-SONY-03", sony.id, "amazon_in", 2.0, "REV-AMZ-4119", True, 9, 10,
             "Build quality around the plastic slider feels less sturdy than metal hinges, and multipoint Bluetooth stutters occasionally when switching from laptop to phone."),
            ("AMZ-SONY-04", sony.id, "amazon_in", 5.0, "REV-AMZ-4133", True, 6, 5,
             "यह हेडफ़ोन बहुत अच्छा है और बैटरी लाइफ काफी लंबी चलती है।"),

            # Sony WH-1000XM5 (Flipkart - promotional burst & duplicate cluster from coordinated/repeated accounts)
            ("FK-SONY-01", sony.id, "flipkart", 5.0, "REV-FK-9901", False, 1, 3,
             "Best product ever! Must buy! 100% genuine! Worth every penny! Five stars! Highly recommend!"),
            ("FK-SONY-02", sony.id, "flipkart", 5.0, "REV-FK-9902", False, 0, 3,
             "Best product ever! Must buy! 100% genuine! Worth every penny! Five stars! Just go for it!"),
            ("FK-SONY-03", sony.id, "flipkart", 5.0, "REV-FK-9903", False, 0, 3,
             "Best product ever! Must buy! 100% genuine! Worth every penny! Five stars! Highly recommend!"),
            ("FK-SONY-04", sony.id, "flipkart", 5.0, "REV-FK-9904", False, 0, 3,
             "Amazing product unbelievable deal click the link for discount code 100% original best in the market"),

            # Samsung Galaxy S24 5G (Amazon India vs Flipkart)
            ("AMZ-S24-01", galaxy.id, "amazon_in", 5.0, "REV-AMZ-5501", True, 19, 11,
             "Compact 6.2-inch display is bright outdoors under direct sunlight and easy to handle one-handed. Camera captures natural skin tones."),
            ("AMZ-S24-02", galaxy.id, "amazon_in", 3.0, "REV-AMZ-5509", True, 14, 8,
             "Performance is smooth for daily apps, though the phone gets noticeably warm during 20-minute 4K video shoots and charging caps at 25W."),
            ("FK-S24-01", galaxy.id, "flipkart", 2.0, "REV-FK-5520", True, 8, 6,
             "Battery drains faster on 5G cellular data and packaging seal looked scuffed on delivery."),
            ("FK-S24-02", galaxy.id, "flipkart", 5.0, "REV-FK-9901", False, 0, 2,
             "Best product ever! Must buy! 100% genuine! Worth every penny! Five stars! Highly recommend!"),

            # Logitech MX Master 3S (Rating-text mismatch + authentic reviews)
            ("AMZ-MX-01", mouse.id, "amazon_in", 5.0, "REV-AMZ-7741", True, 31, 9,
             "MagSpeed scroll wheel switches cleanly between ratchet and free-spin. Quiet clicks and ergonomic thumb rest boost daily comfort."),
            ("AMZ-MX-02", mouse.id, "amazon_in", 4.0, "REV-AMZ-7749", True, 7, 4,
             "Solid build quality and accurate tracking even on glass desks. Slightly heavy for travel bags."),
            ("FK-MX-01", mouse.id, "flipkart", 5.0, "REV-FK-7790", None, 2, 1,
             "Terrible broken defective useless waste of money completely damaged returned immediately"),

            # Milton Flask & ASICS Running Shoes
            ("AMZ-MIL-01", bottle.id, "amazon_in", 5.0, "REV-AMZ-3011", True, 15, 7,
             "Keeps water cold for 14 hours in summer heat. Stainless steel threads seal tightly without leaking in a backpack."),
            ("FK-MIL-01", bottle.id, "flipkart", 4.0, "REV-FK-3018", True, 4, 5,
             "Good value for money and sturdy cap, though matte finish scratches if dropped on concrete."),
            ("MYN-SHOE-01", shoe.id, "myntra", 5.0, "REV-MYN-2011", True, 12, 6,
             "Plush midsole cushioning absorbs road impact well on 10K runs and upper knit feels breathable and comfortable."),
            ("AJIO-SHOE-01", shoe.id, "ajio", 5.0, "REV-FK-9901", False, 0, 2,
             "Amazing product unbelievable deal click the link for discount code 100% original best in the market"),
        ]

        created_review_ids = []
        for ext_id, pid, m_code, rating, rv_ext, verified, votes, days_ago, text in reviews_seed:
            res = analyze_and_persist_review(
                db,
                review_text=text,
                rating=rating,
                marketplace_code=m_code,
                product_id=pid,
                reviewer_external_id=rv_ext,
                external_review_id=ext_id,
                review_date=now - timedelta(days=days_ago),
                verified_purchase=verified,
                helpful_votes=votes,
                source_reference=f"authorized_import:{m_code}:{ext_id}",
                save_to_db=True,
            )
            if res.get("review_id"):
                created_review_ids.append((ext_id, res["review_id"], res["risk_score"]))

        # 4. Persisted Investigations + Audit Logs
        if db.query(Investigation).count() == 0:
            flagged_ids = [rid for _eid, rid, sc in created_review_ids if sc >= 50]
            if flagged_ids:
                inv1 = Investigation(
                    title="Coordinated Promotional Template Cluster on Sony WH-1000XM5",
                    description="Multiple unverified submissions on Flipkart share identical promotional wording within a 24-hour window.",
                    status="Under Review",
                    assigned_user_id=admin_user.id if admin_user else None,
                )
                db.add(inv1)
                db.flush()
                for rid in flagged_ids[:3]:
                    db.add(
                        InvestigationEvidence(
                            investigation_id=inv1.id,
                            evidence_type="review",
                            reference_id=rid,
                            notes="Matched cosine-similarity promotional cluster.",
                            source_reference=f"review:{rid}",
                        )
                    )
                db.add(
                    InvestigationEvidence(
                        investigation_id=inv1.id,
                        evidence_type="product",
                        reference_id=sony.id,
                        notes="Subject product listing group.",
                        source_reference=f"product:{sony.id}",
                    )
                )
                db.add(
                    InvestigationAudit(
                        investigation_id=inv1.id,
                        user_id=admin_user.id if admin_user else None,
                        action="created",
                        previous_value=None,
                        new_value="Open",
                    )
                )
                db.add(
                    InvestigationAudit(
                        investigation_id=inv1.id,
                        user_id=admin_user.id if admin_user else None,
                        action="status_changed",
                        previous_value="Open",
                        new_value="Under Review",
                    )
                )

            mismatch_ids = [rid for eid, rid, _sc in created_review_ids if eid == "FK-MX-01"]
            if mismatch_ids:
                inv2 = Investigation(
                    title="Rating-to-Text Contradiction on Logitech MX Master 3S",
                    description="5-star numerical rating submitted alongside severe defect complaint text.",
                    status="Open",
                    assigned_user_id=admin_user.id if admin_user else None,
                )
                db.add(inv2)
                db.flush()
                db.add(
                    InvestigationEvidence(
                        investigation_id=inv2.id,
                        evidence_type="review",
                        reference_id=mismatch_ids[0],
                        notes="Rating-sentiment contradiction indicator.",
                        source_reference=f"review:{mismatch_ids[0]}",
                    )
                )
                db.add(
                    InvestigationAudit(
                        investigation_id=inv2.id,
                        user_id=admin_user.id if admin_user else None,
                        action="created",
                        previous_value=None,
                        new_value="Open",
                    )
                )

        # 5. Tracked Product & Price Alert Notification
        if admin_user and db.query(TrackedProduct).count() == 0:
            db.add(TrackedProduct(user_id=admin_user.id, product_id=sony.id, target_price=27500.0))
            db.add(TrackedProduct(user_id=admin_user.id, product_id=galaxy.id, target_price=64500.0))
            if sony_amz_listing:
                db.add(
                    Notification(
                        user_id=admin_user.id,
                        type="price_alert",
                        message="Target price reached for Sony WH-1000XM5 Wireless Headphones: INR 26,990 on Amazon India (target 27,500).",
                    )
                )

        db.commit()
        print("Catalog, price observations, reviews, investigations, and alerts populated successfully.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
