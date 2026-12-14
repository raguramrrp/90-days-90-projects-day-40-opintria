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
    elif kwargs.get("image_url") and prod.image_url != kwargs["image_url"]:
        prod.image_url = kwargs["image_url"]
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

        # Remove any stray unassigned submission product so storefront discovery stays clean
        unassigned = db.query(Product).filter(Product.canonical_name == "Unassigned Product Submission").first()
        if unassigned:
            db.delete(unassigned)
            db.flush()

        # 1. 16 Products across 9 Categories
        sony = get_or_create_product(
            db, canonical_name="Sony WH-1000XM5 Wireless Headphones", brand="Sony", model="WH1000XM5",
            category="Audio", gtin="4548736132580", manufacturer_part_number="WH1000XM5/B",
            image_url="/product-images/sony-wh1000xm5.jpg",
            specifications={"driver_size": "30mm", "battery_life": "30 hours", "bluetooth": "5.2", "anc": "Multi-microphone ANC"},
        )
        sony_blk = get_or_create_variant(db, sony.id, "Black Standard")
        sony_slv = get_or_create_variant(db, sony.id, "Silver Standard")

        bose = get_or_create_product(
            db, canonical_name="Bose QuietComfort Ultra Headphones", brand="Bose", model="880066-0100",
            category="Audio", gtin="017817846196",
            image_url="/product-images/bose-qc-ultra.jpg",
            specifications={"battery_life": "24 hours", "spatial_audio": "Immersive Audio", "charging": "USB-C"},
        )
        bose_blk = get_or_create_variant(db, bose.id, "Black")

        jbl = get_or_create_product(
            db, canonical_name="JBL Flip 6 Portable Bluetooth Speaker", brand="JBL", model="JBLFLIP6BLK",
            category="Audio", gtin="050036386418",
            image_url="/product-images/jbl-flip6.jpg",
            specifications={"waterproof": "IP67", "battery_life": "12 hours", "output": "30W RMS"},
        )
        jbl_blk = get_or_create_variant(db, jbl.id, "Black")

        galaxy = get_or_create_product(
            db, canonical_name="Samsung Galaxy S24 5G", brand="Samsung", model="SM-S921B",
            category="Smartphones", gtin="8806095367125", manufacturer_part_number="SM-S921BZK",
            image_url="/product-images/samsung-galaxy-s24.jpg",
            specifications={"display": "6.2-inch Dynamic AMOLED 2X", "ram": "8 GB", "camera": "50 MP Triple", "charging": "25W Fast Charging"},
        )
        gal_128 = get_or_create_variant(db, galaxy.id, "128 GB Onyx Black")
        gal_256 = get_or_create_variant(db, galaxy.id, "256 GB Onyx Black")

        iphone = get_or_create_product(
            db, canonical_name="Apple iPhone 15", brand="Apple", model="MTP03HN/A",
            category="Smartphones", gtin="195949036477",
            image_url="/product-images/apple-iphone-15.jpg",
            specifications={"display": "6.1-inch Super Retina XDR", "chip": "A16 Bionic", "port": "USB-C"},
        )
        ip_128 = get_or_create_variant(db, iphone.id, "128 GB Black")
        ip_256 = get_or_create_variant(db, iphone.id, "256 GB Blue")

        oneplus = get_or_create_product(
            db, canonical_name="OnePlus 12R 5G", brand="OnePlus", model="CPH2585",
            category="Smartphones", gtin="6921815626244",
            image_url="/product-images/oneplus-12r.jpg",
            specifications={"battery": "5500 mAh", "charging": "100W SUPERVOOC", "processor": "Snapdragon 8 Gen 2"},
        )
        op_256 = get_or_create_variant(db, oneplus.id, "256 GB Iron Gray")

        macbook = get_or_create_product(
            db, canonical_name="Apple MacBook Air 13-inch M3", brand="Apple", model="MRXN3HN/A",
            category="Laptops", gtin="195949117480",
            image_url="/product-images/macbook-air-m3.jpg",
            specifications={"chip": "Apple M3 8-core", "memory": "8 GB Unified", "storage": "256 GB SSD", "weight": "1.24 kg"},
        )
        mb_256 = get_or_create_variant(db, macbook.id, "256 GB Space Grey")

        thinkpad = get_or_create_product(
            db, canonical_name="Lenovo ThinkPad E14 Gen 5", brand="Lenovo", model="21JK0024IN",
            category="Laptops", gtin="197530421198",
            image_url="/product-images/lenovo-thinkpad-e14.jpg",
            specifications={"processor": "Intel Core i5 13th Gen", "ram": "16 GB DDR4", "display": "14-inch FHD+ IPS"},
        )
        tp_512 = get_or_create_variant(db, thinkpad.id, "16 GB / 512 GB Black")

        watch = get_or_create_product(
            db, canonical_name="Garmin Forerunner 265 GPS Running Watch", brand="Garmin", model="010-02810-10",
            category="Wearables", gtin="753759315214",
            image_url="/product-images/garmin-forerunner-265.jpg",
            specifications={"display": "1.3-inch AMOLED", "battery_life": "13 days smartwatch", "gps": "Multi-band GNSS"},
        )
        garmin_blk = get_or_create_variant(db, watch.id, "46mm Black")

        mouse = get_or_create_product(
            db, canonical_name="Logitech MX Master 3S Wireless Mouse", brand="Logitech", model="910-006561",
            category="Peripherals", gtin="097855173867", manufacturer_part_number="910-006561",
            image_url="/product-images/logitech-mx-master-3s.jpg",
            specifications={"dpi": "8000 DPI Darkfield", "scroll": "MagSpeed Electromagnetic", "connectivity": "Bluetooth / Logi Bolt"},
        )
        mouse_grp = get_or_create_variant(db, mouse.id, "Graphite")

        keychron = get_or_create_product(
            db, canonical_name="Keychron K2 V2 Wireless Mechanical Keyboard", brand="Keychron", model="K2-C3",
            category="Peripherals", gtin="4897115551234",
            image_url="/product-images/keychron-k2-v2.jpg",
            specifications={"switches": "Gateron G Pro Brown", "layout": "75% Compact", "backlight": "White LED"},
        )
        kc_brn = get_or_create_variant(db, keychron.id, "Brown Switch Aluminium")

        camera = get_or_create_product(
            db, canonical_name="Fujifilm Instax Mini 12 Instant Camera", brand="Fujifilm", model="16806110",
            category="Cameras", gtin="074101207514",
            image_url="/product-images/fujifilm-instax-mini-12.jpg",
            specifications={"film": "Instax Mini", "exposure": "Automatic", "mirror": "Built-in Selfie Mirror"},
        )
        cam_blu = get_or_create_variant(db, camera.id, "Pastel Blue")

        bottle = get_or_create_product(
            db, canonical_name="Milton Thermosteel Flip Lid Flask 1000 ml", brand="Milton", model="EL-TH-1000",
            category="Home & Kitchen", ean="8902061012345",
            image_url="/product-images/milton-thermosteel-flask.jpg",
            specifications={"capacity": "1000 ml", "material": "304 Stainless Steel", "insulation": "24 hours hot & cold"},
        )
        bottle_1l = get_or_create_variant(db, bottle.id, "1000 ml Silver")

        airfryer = get_or_create_product(
            db, canonical_name="Philips HD9252/90 Digital Air Fryer 4.1L", brand="Philips", model="HD9252/90",
            category="Home & Kitchen", gtin="8720389000911",
            image_url="/product-images/philips-air-fryer.jpg",
            specifications={"capacity": "4.1 Litres", "wattage": "1400W", "presets": "7 Touch Presets"},
        )
        af_4l = get_or_create_variant(db, airfryer.id, "4.1L Black")

        shoe = get_or_create_product(
            db, canonical_name="ASICS Gel-Nimbus 26 Running Shoes", brand="ASICS", model="1011B794",
            category="Footwear", upc="197298123456",
            image_url="/product-images/asics-gel-nimbus-26.jpg",
            specifications={"cushioning": "FF BLAST PLUS ECO", "drop": "8 mm", "upper": "Engineered Knit"},
        )
        shoe_uk9 = get_or_create_variant(db, shoe.id, "UK 9 Midnight Black")

        serum = get_or_create_product(
            db, canonical_name="Minimalist 10% Niacinamide Face Serum 30ml", brand="Minimalist", model="MIN-NIA-30",
            category="Beauty", ean="8906128100112",
            image_url="/product-images/minimalist-niacinamide-serum.jpg",
            specifications={"volume": "30 ml", "key_active": "10% Niacinamide + Zinc", "fragrance": "Fragrance-free"},
        )
        ser_30 = get_or_create_variant(db, serum.id, "30 ml")

        # 2. 34 Marketplace Listings & Multi-point Price Observations
        listings_spec = [
            ("amazon_in", sony.id, sony_blk.id, "B09XS7JWHH", "Sony WH-1000XM5 Wireless Noise Cancelling Headphones Black", "Appario Retail Pvt Ltd", "https://www.amazon.in/dp/B09XS7JWHH", 4.5, 3840, 1.0, "verified",
             [(34990, 29990, 0, 0, {}, 14), (34990, 27990, 0, 0, {}, 7), (34990, 26990, 0, 0, {"bank_offer": "HDFC Credit Card 1,500 instant discount"}, 0)]),
            ("flipkart", sony.id, sony_blk.id, "HDPHWH1000XM5BLK", "Sony WH-1000XM5 Bluetooth Headset Black", "RetailNet", "https://www.flipkart.com/sony-wh-1000xm5", 4.6, 2110, 1.0, "verified",
             [(34990, 29490, 0, 0, {}, 14), (34990, 28490, 0, 500, {"coupon": "500 platform coupon"}, 6), (34990, 27499, 0, 500, {"coupon": "500 prepaid coupon"}, 0)]),
            ("croma", sony.id, sony_blk.id, "CRMA-WH1000XM5-BLK", "Sony WH-1000XM5 Over-Ear ANC Headphones Black", "Croma Official", "https://www.croma.com/sony-wh-1000xm5", 4.4, 415, 1.0, "verified",
             [(34990, 28990, 0, 0, {}, 1)]),
            ("amazon_in", sony.id, sony_slv.id, "B09XS8284B", "Sony WH-1000XM5 Wireless Noise Cancelling Headphones Silver", "Appario Retail Pvt Ltd", "https://www.amazon.in/dp/B09XS8284B", 4.5, 1420, 1.0, "verified",
             [(34990, 27990, 0, 0, {}, 1)]),

            ("amazon_in", bose.id, bose_blk.id, "B0CCZ26B5V", "Bose QuietComfort Ultra Wireless Noise Cancelling Headphones", "Appario Retail Pvt Ltd", "https://www.amazon.in/dp/B0CCZ26B5V", 4.4, 620, 1.0, "verified",
             [(35900, 31900, 0, 0, {}, 8), (35900, 29900, 0, 0, {}, 0)]),
            ("tata_cliq", bose.id, bose_blk.id, "TATA-BOSE-QCU-BLK", "Bose QuietComfort Ultra Headphones Black", "Bose India Official", "https://www.tatacliq.com/bose-qc-ultra", 4.5, 140, 0.99, "verified",
             [(35900, 32900, 0, 1000, {"coupon": "CLIQ1000"}, 0)]),

            ("amazon_in", jbl.id, jbl_blk.id, "B09GJVTRNZ", "JBL Flip 6 Wireless Portable Bluetooth Speaker Black", "RK World Infocom", "https://www.amazon.in/dp/B09GJVTRNZ", 4.5, 4210, 1.0, "verified",
             [(13999, 9999, 0, 0, {}, 0)]),
            ("flipkart", jbl.id, jbl_blk.id, "ACCJBLFLIP6BLK", "JBL Flip 6 30W Bluetooth Speaker Black", "SuperComNet", "https://www.flipkart.com/jbl-flip-6", 4.5, 2980, 1.0, "verified",
             [(13999, 9499, 0, 0, {}, 0)]),

            ("amazon_in", galaxy.id, gal_128.id, "B0CS5Z3T4M", "Samsung Galaxy S24 5G AI Smartphone Onyx Black 8GB 128GB", "Darshita Etel", "https://www.amazon.in/dp/B0CS5Z3T4M", 4.3, 1920, 1.0, "verified",
             [(79999, 69999, 0, 0, {}, 12), (79999, 64999, 0, 0, {"exchange": "Up to 18,000 on eligible trade-in"}, 0)]),
            ("flipkart", galaxy.id, gal_128.id, "MOBGXZ22128BLK", "Samsung Galaxy S24 5G Onyx Black 128 GB", "SuperComNet", "https://www.flipkart.com/samsung-galaxy-s24-128gb", 4.4, 1540, 1.0, "verified",
             [(79999, 67999, 0, 0, {}, 12), (79999, 63999, 0, 0, {}, 0)]),
            ("amazon_in", galaxy.id, gal_256.id, "B0CS5Z4M9P", "Samsung Galaxy S24 5G AI Smartphone Onyx Black 8GB 256GB", "Darshita Etel", "https://www.amazon.in/dp/B0CS5Z4M9P", 4.4, 980, 0.92, "verified",
             [(89999, 72999, 0, 0, {}, 0)]),
            ("reliance_digital", galaxy.id, gal_256.id, "RD-S24-256BLK", "Samsung Galaxy S24 256 GB Onyx Black", "Reliance Retail", "https://www.reliancedigital.in/samsung-galaxy-s24-256gb", 4.3, 290, 0.92, "verified",
             [(89999, 74999, 0, 1000, {"bank_offer": "ICICI card instant discount"}, 0)]),

            ("amazon_in", iphone.id, ip_128.id, "B0CHX1W1XY", "Apple iPhone 15 (128 GB) - Black", "Appario Retail Pvt Ltd", "https://www.amazon.in/dp/B0CHX1W1XY", 4.6, 5400, 1.0, "verified",
             [(79900, 65999, 0, 0, {}, 5), (79900, 64499, 0, 0, {}, 0)]),
            ("flipkart", iphone.id, ip_128.id, "MOBGTAGP15BLK128", "Apple iPhone 15 (Black, 128 GB)", "NGIVR Retails", "https://www.flipkart.com/apple-iphone-15-black-128gb", 4.6, 8920, 1.0, "verified",
             [(79900, 64999, 0, 0, {}, 0)]),
            ("vijay_sales", iphone.id, ip_256.id, "VS-IP15-256BLU", "Apple iPhone 15 256GB Blue", "Vijay Sales", "https://www.vijaysales.com/iphone-15-256gb", 4.5, 310, 0.94, "verified",
             [(89900, 75490, 0, 0, {}, 0)]),

            ("amazon_in", oneplus.id, op_256.id, "B0CS9S7G5W", "OnePlus 12R (Iron Gray, 16GB RAM, 256GB Storage)", "Darshita Etel", "https://www.amazon.in/dp/B0CS9S7G5W", 4.4, 3120, 1.0, "verified",
             [(45999, 41999, 0, 1000, {"coupon": "1000 coupon"}, 0)]),
            ("croma", oneplus.id, op_256.id, "CRMA-OP12R-256", "OnePlus 12R 5G 256 GB Iron Gray", "Croma Official", "https://www.croma.com/oneplus-12r-256gb", 4.3, 195, 0.96, "verified",
             [(45999, 42999, 0, 0, {}, 0)]),

            ("amazon_in", macbook.id, mb_256.id, "B0CX23V2ZK", "Apple MacBook Air 13-inch M3 chip 8GB 256GB Space Grey", "Appario Retail Pvt Ltd", "https://www.amazon.in/dp/B0CX23V2ZK", 4.7, 890, 1.0, "verified",
             [(114900, 104900, 0, 0, {}, 10), (114900, 99900, 0, 0, {"bank_offer": "SBI Card 5,000 off"}, 0)]),
            ("croma", macbook.id, mb_256.id, "CRMA-MBA-M3-256", "Apple MacBook Air M3 13.6-inch 256GB Space Grey", "Croma Official", "https://www.croma.com/macbook-air-m3", 4.7, 210, 1.0, "verified",
             [(114900, 102900, 0, 0, {}, 0)]),

            ("amazon_in", thinkpad.id, tp_512.id, "B0C7Z1K8M2", "Lenovo ThinkPad E14 Intel Core i5 13th Gen 16GB 512GB", "Electronics Bazaar", "https://www.amazon.in/dp/B0C7Z1K8M2", 4.3, 410, 1.0, "verified",
             [(74500, 56990, 0, 0, {}, 0)]),
            ("flipkart", thinkpad.id, tp_512.id, "COMTPE14G5BLK", "Lenovo ThinkPad E14 Gen 5 Core i5 16GB/512GB", "SVPeripherals", "https://www.flipkart.com/lenovo-thinkpad-e14", 4.2, 180, 0.96, "verified",
             [(74500, 58490, 0, 0, {}, 0)]),

            ("amazon_in", watch.id, garmin_blk.id, "B0BS1T629Q", "Garmin Forerunner 265 GPS Running Smartwatch Black", "Garmin India", "https://www.amazon.in/dp/B0BS1T629Q", 4.7, 340, 1.0, "verified",
             [(50490, 44990, 0, 0, {}, 0)]),
            ("tata_cliq", watch.id, garmin_blk.id, "TATA-GAR-FR265", "Garmin Forerunner 265 46mm Black", "Just In Time", "https://www.tatacliq.com/garmin-forerunner-265", 4.6, 85, 0.98, "verified",
             [(50490, 46990, 0, 1500, {"bank_offer": "Axis Card 1,500 off"}, 0)]),

            ("amazon_in", mouse.id, mouse_grp.id, "B0B11LJ69K", "Logitech MX Master 3S Wireless Performance Mouse Graphite", "Cloudtail India", "https://www.amazon.in/dp/B0B11LJ69K", 4.7, 5120, 1.0, "verified",
             [(12495, 8995, 0, 0, {}, 0)]),
            ("flipkart", mouse.id, mouse_grp.id, "ACCMXMASTER3SG", "Logitech MX Master 3S Wireless Mouse Graphite", "BuzzIndia", "https://www.flipkart.com/logitech-mx-master-3s", 4.6, 1280, 1.0, "verified",
             [(12495, 9299, 99, 0, {}, 0)]),

            ("amazon_in", keychron.id, kc_brn.id, "B0874C8H92", "Keychron K2 V2 Wireless Mechanical Keyboard Brown Switch", "Keychron India", "https://www.amazon.in/dp/B0874C8H92", 4.6, 910, 1.0, "verified",
             [(9999, 8499, 0, 0, {}, 0)]),
            ("meesho", keychron.id, kc_brn.id, "MSH-KC-K2V2", "Keychron K2 V2 Mechanical Keyboard Wireless", "TechZone Hub", "https://www.meesho.com/keychron-k2", 4.1, 45, 0.78, "requires_review",
             [(9999, 8899, 60, 0, {}, 0)]),

            ("amazon_in", camera.id, cam_blu.id, "B0BSR3K684", "Fujifilm Instax Mini 12 Instant Camera Pastel Blue", "Fujifilm India", "https://www.amazon.in/dp/B0BSR3K684", 4.6, 2140, 1.0, "verified",
             [(7499, 6499, 0, 0, {}, 0)]),
            ("flipkart", camera.id, cam_blu.id, "CAMINSTAX12BLU", "Fujifilm Instax Mini 12 Instant Camera Blue", "RetailNet", "https://www.flipkart.com/fujifilm-instax-mini-12", 4.5, 1180, 1.0, "verified",
             [(7499, 6699, 0, 0, {}, 0)]),

            ("amazon_in", bottle.id, bottle_1l.id, "B01M26B6K8", "Milton Thermosteel Flip Lid Flask 1000 ml Silver", "RK World Infocom", "https://www.amazon.in/dp/B01M26B6K8", 4.4, 18400, 0.99, "verified",
             [(1150, 849, 0, 0, {}, 0)]),
            ("flipkart", bottle.id, bottle_1l.id, "BOTMILTON1000SLV", "Milton Thermosteel 1000 ml Flask", "SuperComNet", "https://www.flipkart.com/milton-thermosteel-1000", 4.3, 9200, 0.82, "requires_review",
             [(1150, 899, 40, 0, {}, 0)]),

            ("amazon_in", airfryer.id, af_4l.id, "B091D2Z5T7", "Philips Digital Air Fryer HD9252/90 4.1L Black", "Philips India", "https://www.amazon.in/dp/B091D2Z5T7", 4.5, 6720, 1.0, "verified",
             [(11995, 7999, 0, 0, {}, 6), (11995, 7499, 0, 0, {}, 0)]),
            ("reliance_digital", airfryer.id, af_4l.id, "RD-PHILIPS-AF41", "Philips HD9252/90 1400W Digital Air Fryer", "Reliance Retail", "https://www.reliancedigital.in/philips-air-fryer", 4.4, 510, 1.0, "verified",
             [(11995, 7990, 0, 0, {}, 0)]),

            ("myntra", shoe.id, shoe_uk9.id, "MYN-ASICS-NIM26-9", "ASICS Men Gel-Nimbus 26 Running Shoes Black UK 9", "ASICS India Pvt Ltd", "https://www.myntra.com/asics-gel-nimbus-26", 4.5, 640, 0.99, "verified",
             [(15999, 12799, 0, 0, {}, 0)]),
            ("ajio", shoe.id, shoe_uk9.id, "AJIO-ASICS-NIM26-9", "ASICS Gel-Nimbus 26 Road Running Shoes UK 9", "Reliance Brands", "https://www.ajio.com/asics-gel-nimbus-26", 4.4, 210, 0.99, "verified",
             [(15999, 13499, 0, 500, {"coupon": "FREESHIP500"}, 0)]),

            ("nykaa", serum.id, ser_30.id, "NYK-MIN-NIA-30", "Minimalist 10% Niacinamide Face Serum with Zinc 30ml", "Minimalist Official", "https://www.nykaa.com/minimalist-niacinamide-10", 4.5, 14200, 0.99, "verified",
             [(599, 569, 0, 0, {}, 0)]),
            ("amazon_in", serum.id, ser_30.id, "B08F57B8N4", "Minimalist 10% Niacinamide Face Serum 30 ml", "RK World Infocom", "https://www.amazon.in/dp/B08F57B8N4", 4.4, 9800, 0.99, "verified",
             [(599, 539, 0, 0, {}, 0)]),
        ]

        sony_amz_listing = None
        for m_code, pid, vid, ext_pid, title, seller, url, p_rat, p_cnt, conf, status, price_pts in listings_spec:
            mkt = mkts[m_code]
            lst = get_or_create_listing(
                db, mkt.id, pid, vid,
                external_product_id=ext_pid, listing_title=title, seller_name=seller, product_url=url,
                platform_rating=p_rat, platform_review_count=p_cnt, match_confidence=conf,
                match_status=status, match_evidence={"reasons": [f"Identifier & variant verified ({status})"]},
            )
            if m_code == "amazon_in" and pid == sony.id and vid == sony_blk.id:
                sony_amz_listing = lst

            if db.query(PriceObservation).filter(PriceObservation.listing_id == lst.id).count() == 0:
                for mrp, sell, ship, coup, cond, days_ago in price_pts:
                    db.add(
                        PriceObservation(
                            listing_id=lst.id, listed_price=mrp, selling_price=sell, shipping_price=ship,
                            coupon_discount=coup, offer_conditions=cond, currency=mkt.currency,
                            availability="in_stock", observed_at=now - timedelta(days=days_ago),
                            source_reference=f"authorized_feed:{m_code}:{ext_pid}",
                        )
                    )
        db.commit()

        # 3. 72 Customer Reviews across all 16 products & marketplaces
        reviews_seed = [
            # Sony WH-1000XM5
            ("AMZ-SONY-01", sony.id, "amazon_in", 5.0, "REV-AMZ-4102", True, 24, 18, "Noise cancellation filters out metro and cabin hum effectively. Battery life easily reaches 27 hours with ANC on and earcups remain comfortable on 6-hour flights."),
            ("AMZ-SONY-02", sony.id, "amazon_in", 4.0, "REV-AMZ-4108", True, 11, 14, "Clear sound quality with balanced vocals and fast USB-C charging. The carrying case is slightly bulky because the earcups do not fold inward."),
            ("AMZ-SONY-03", sony.id, "amazon_in", 2.0, "REV-AMZ-4119", True, 9, 10, "Build quality around the plastic slider feels less sturdy than metal hinges, and multipoint Bluetooth stutters occasionally when switching from laptop to phone."),
            ("AMZ-SONY-04", sony.id, "amazon_in", 5.0, "REV-AMZ-4133", True, 6, 5, "यह हेडफ़ोन बहुत अच्छा है और बैटरी लाइफ काफी लंबी चलती है।"),
            ("CRMA-SONY-01", sony.id, "croma", 5.0, "REV-CRM-1102", True, 5, 4, "Picked this up for daily office calls. Voice isolation on the microphone removes background fan noise cleanly."),
            ("FK-SONY-01", sony.id, "flipkart", 5.0, "REV-FK-9901", False, 1, 3, "Best product ever! Must buy! 100% genuine! Worth every penny! Five stars! Highly recommend!"),
            ("FK-SONY-02", sony.id, "flipkart", 5.0, "REV-FK-9902", False, 0, 3, "Best product ever! Must buy! 100% genuine! Worth every penny! Five stars! Just go for it!"),
            ("FK-SONY-03", sony.id, "flipkart", 5.0, "REV-FK-9903", False, 0, 3, "Best product ever! Must buy! 100% genuine! Worth every penny! Five stars! Highly recommend!"),
            ("FK-SONY-04", sony.id, "flipkart", 5.0, "REV-FK-9904", False, 0, 3, "Amazing product unbelievable deal click the link for discount code 100% original best in the market"),

            # Bose QC Ultra
            ("AMZ-BOSE-01", bose.id, "amazon_in", 5.0, "REV-AMZ-6201", True, 17, 9, "Plush earpad cushioning makes long coding sessions effortless. Active noise cancellation rivals anything else in this price tier."),
            ("AMZ-BOSE-02", bose.id, "amazon_in", 4.0, "REV-AMZ-6214", True, 8, 6, "Sound quality is warm and spacious, though battery life drops to around 18 hours with Immersive Audio enabled."),
            ("TATA-BOSE-01", bose.id, "tata_cliq", 4.0, "REV-TC-6299", True, 4, 3, "Packaging arrived intact with original serial sticker. Build quality feels premium with metal yokes."),

            # JBL Flip 6
            ("AMZ-JBL-01", jbl.id, "amazon_in", 5.0, "REV-AMZ-6301", True, 14, 11, "Punchy bass for a compact outdoor speaker and survived poolside splashes without any issue."),
            ("FK-JBL-01", jbl.id, "flipkart", 4.0, "REV-FK-6315", True, 5, 7, "Loud enough for a medium bedroom and charges quickly over USB-C, though battery lasts closer to 9 hours at high volume."),
            ("FK-JBL-02", jbl.id, "flipkart", 3.0, "REV-FK-6322", True, 3, 4, "Good build quality, but lacks a 3.5mm aux input for wired desktop use."),

            # Samsung Galaxy S24
            ("AMZ-S24-01", galaxy.id, "amazon_in", 5.0, "REV-AMZ-5501", True, 19, 11, "Compact 6.2-inch display is bright outdoors under direct sunlight and easy to handle one-handed. Camera captures natural skin tones."),
            ("AMZ-S24-02", galaxy.id, "amazon_in", 3.0, "REV-AMZ-5509", True, 14, 8, "Performance is smooth for daily apps, though the phone gets noticeably warm during 20-minute 4K video shoots and charging caps at 25W."),
            ("RD-S24-01", galaxy.id, "reliance_digital", 5.0, "REV-RD-5540", True, 6, 4, "256 GB storage gives plenty of headroom for RAW photos. Display clarity at 120Hz is crisp."),
            ("FK-S24-01", galaxy.id, "flipkart", 2.0, "REV-FK-5520", True, 8, 6, "Battery drains faster on 5G cellular data and packaging seal looked scuffed on delivery."),
            ("FK-S24-02", galaxy.id, "flipkart", 5.0, "REV-FK-9901", False, 0, 2, "Best product ever! Must buy! 100% genuine! Worth every penny! Five stars! Highly recommend!"),

            # Apple iPhone 15
            ("AMZ-IP15-01", iphone.id, "amazon_in", 5.0, "REV-AMZ-7101", True, 34, 15, "USB-C port finally lets me carry one cable for MacBook and phone. Main 48MP camera produces sharp low-light portraits."),
            ("AMZ-IP15-02", iphone.id, "amazon_in", 4.0, "REV-AMZ-7112", True, 16, 9, "Great build quality and reliable battery life through a full workday, though 60Hz refresh rate feels dated at this price."),
            ("FK-IP15-01", iphone.id, "flipkart", 5.0, "REV-FK-7120", True, 21, 5, "Smooth iOS performance, bright OLED display outdoors, and fast Face ID recognition."),
            ("VS-IP15-01", iphone.id, "vijay_sales", 4.0, "REV-VS-7199", True, 7, 2, "Received sealed Indian unit with GST invoice. Camera quality is consistent."),

            # OnePlus 12R
            ("AMZ-OP12R-01", oneplus.id, "amazon_in", 5.0, "REV-AMZ-8102", True, 28, 12, "100W charger tops up the 5500mAh battery in under 30 minutes. Performance stays cool during long gaming sessions."),
            ("AMZ-OP12R-02", oneplus.id, "amazon_in", 4.0, "REV-AMZ-8115", True, 10, 7, "Display brightness and battery endurance are standout strengths; ultrawide camera is average in dim rooms."),
            ("CRMA-OP12R-01", oneplus.id, "croma", 4.0, "REV-CRM-8140", True, 3, 3, "Value for money flagship killer with smooth OxygenOS animations."),

            # MacBook Air M3
            ("AMZ-MBA-01", macbook.id, "amazon_in", 5.0, "REV-AMZ-9101", True, 42, 16, "Completely silent fanless performance while running Docker containers and VS Code. Battery easily lasts 12 hours of mixed work."),
            ("AMZ-MBA-02", macbook.id, "amazon_in", 4.0, "REV-AMZ-9110", True, 15, 10, "Keyboard travel and trackpad precision are top class. 8 GB RAM works for browsing and documents, though heavy ML workloads need 16 GB."),
            ("CRMA-MBA-01", macbook.id, "croma", 5.0, "REV-CRM-9122", True, 9, 4, "Light 1.24 kg aluminium build quality makes daily commuting painless."),

            # Lenovo ThinkPad E14
            ("AMZ-TP-01", thinkpad.id, "amazon_in", 5.0, "REV-AMZ-9201", True, 18, 13, "Classic ThinkPad keyboard comfort and matte 14-inch display with zero glare under office lights."),
            ("AMZ-TP-02", thinkpad.id, "amazon_in", 3.0, "REV-AMZ-9214", True, 6, 8, "Solid port selection including Ethernet, but battery life averages around 6 hours on balanced mode."),
            ("FK-TP-01", thinkpad.id, "flipkart", 4.0, "REV-FK-9220", True, 4, 5, "Good value for money business laptop with 16 GB RAM preinstalled."),

            # Garmin Forerunner 265
            ("AMZ-GAR-01", watch.id, "amazon_in", 5.0, "REV-AMZ-9301", True, 22, 11, "Multi-band GPS locks within 5 seconds even under tree cover, and the AMOLED screen stays readable during noon runs."),
            ("TATA-GAR-01", watch.id, "tata_cliq", 5.0, "REV-TC-9311", True, 6, 4, "Lightweight 46mm case is comfortable to sleep in for HRV tracking and battery lasts 10 days with daily GPS workouts."),

            # Logitech MX Master 3S
            ("AMZ-MX-01", mouse.id, "amazon_in", 5.0, "REV-AMZ-7741", True, 31, 9, "MagSpeed scroll wheel switches cleanly between ratchet and free-spin. Quiet clicks and ergonomic thumb rest boost daily comfort."),
            ("AMZ-MX-02", mouse.id, "amazon_in", 4.0, "REV-AMZ-7749", True, 7, 4, "Solid build quality and accurate tracking even on glass desks. Slightly heavy for travel bags."),
            ("FK-MX-01", mouse.id, "flipkart", 5.0, "REV-FK-7790", None, 2, 1, "Terrible broken defective useless waste of money completely damaged returned immediately"),
            ("FK-MX-02", mouse.id, "flipkart", 4.0, "REV-FK-7798", True, 5, 2, "Pairs smoothly across three laptops with one button on the underside."),

            # Keychron K2 V2
            ("AMZ-KC-01", keychron.id, "amazon_in", 5.0, "REV-AMZ-9401", True, 19, 14, "Tactile Gateron Brown switches strike a nice balance between typing feedback and office noise. Switches easily between Mac and Windows."),
            ("AMZ-KC-02", keychron.id, "amazon_in", 4.0, "REV-AMZ-9415", True, 7, 6, "Sturdy aluminium frame and durable keycaps, though tall front height benefits from a wrist rest."),
            ("MSH-KC-01", keychron.id, "meesho", 3.0, "REV-MSH-9430", True, 2, 2, "Box arrived slightly dented on one corner, but keyboard Bluetooth works fine."),

            # Fujifilm Instax Mini 12
            ("AMZ-CAM-01", camera.id, "amazon_in", 5.0, "REV-AMZ-9501", True, 15, 10, "Automatic exposure makes indoor party shots clear without overexposing faces. Pastel blue finish looks clean."),
            ("FK-CAM-01", camera.id, "flipkart", 4.0, "REV-FK-9512", True, 8, 5, "Easy for beginners and kids, though ongoing cost of film packs adds up."),

            # Milton Flask
            ("AMZ-MIL-01", bottle.id, "amazon_in", 5.0, "REV-AMZ-3011", True, 15, 7, "Keeps water cold for 14 hours in summer heat. Stainless steel threads seal tightly without leaking in a backpack."),
            ("FK-MIL-01", bottle.id, "flipkart", 4.0, "REV-FK-3018", True, 4, 5, "Good value for money and sturdy cap, though matte finish scratches if dropped on concrete."),
            ("FK-MIL-02", bottle.id, "flipkart", 2.0, "REV-FK-3025", True, 3, 2, "Lid flip hinge loosened after two months of daily gym use."),

            # Philips Air Fryer
            ("AMZ-AF-01", airfryer.id, "amazon_in", 5.0, "REV-AMZ-9601", True, 29, 15, "Crisps frozen snacks and roasted vegetables evenly in 14 minutes with minimal oil. Non-stick basket washes easily."),
            ("AMZ-AF-02", airfryer.id, "amazon_in", 4.0, "REV-AMZ-9618", True, 11, 8, "Digital presets work accurately and build quality feels solid; 4.1L basket fits 2-3 portions comfortably."),
            ("RD-AF-01", airfryer.id, "reliance_digital", 5.0, "REV-RD-9640", True, 6, 3, "Quiet fan operation and compact countertop footprint."),

            # ASICS Running Shoes
            ("MYN-SHOE-01", shoe.id, "myntra", 5.0, "REV-MYN-2011", True, 12, 6, "Plush midsole cushioning absorbs road impact well on 10K runs and upper knit feels breathable and comfortable."),
            ("MYN-SHOE-02", shoe.id, "myntra", 4.0, "REV-MYN-2025", True, 5, 3, "True to UK 9 sizing with strong heel lockdown and durability on asphalt."),
            ("AJIO-SHOE-01", shoe.id, "ajio", 5.0, "REV-FK-9901", False, 0, 2, "Amazing product unbelievable deal click the link for discount code 100% original best in the market"),

            # Minimalist Niacinamide Serum
            ("NYK-SER-01", serum.id, "nykaa", 5.0, "REV-NYK-9701", True, 38, 12, "Lightweight water-like texture absorbs within 30 seconds without stickiness. Reduced T-zone shine after three weeks."),
            ("NYK-SER-02", serum.id, "nykaa", 4.0, "REV-NYK-9714", True, 14, 7, "Fragrance-free formula feels gentle on sensitive skin and glass dropper packaging prevents waste."),
            ("AMZ-SER-01", serum.id, "amazon_in", 4.0, "REV-AMZ-9730", True, 9, 4, "Good value for money everyday serum; seals tightly for travel."),
        ]

        created_review_ids = []
        for ext_id, pid, m_code, rating, rv_ext, verified, votes, days_ago, text in reviews_seed:
            res = analyze_and_persist_review(
                db, review_text=text, rating=rating, marketplace_code=m_code, product_id=pid,
                reviewer_external_id=rv_ext, external_review_id=ext_id,
                review_date=now - timedelta(days=days_ago), verified_purchase=verified,
                helpful_votes=votes, source_reference=f"authorized_import:{m_code}:{ext_id}", save_to_db=True,
            )
            if res.get("review_id"):
                created_review_ids.append((ext_id, res["review_id"], res["risk_score"]))

        # 4. Persisted Investigations
        if db.query(Investigation).count() == 0:
            flagged_ids = [rid for _eid, rid, sc in created_review_ids if sc >= 50]
            if flagged_ids:
                inv1 = Investigation(
                    title="Repeated Promotional Phrasing Cluster on Sony WH-1000XM5",
                    description="Multiple unverified submissions on Flipkart share identical promotional phrasing within a 24-hour window.",
                    status="Under Review",
                    assigned_user_id=admin_user.id if admin_user else None,
                )
                db.add(inv1)
                db.flush()
                for rid in flagged_ids[:3]:
                    db.add(InvestigationEvidence(investigation_id=inv1.id, evidence_type="review", reference_id=rid, notes="Matched cosine-similarity promotional cluster.", source_reference=f"review:{rid}"))
                db.add(InvestigationEvidence(investigation_id=inv1.id, evidence_type="product", reference_id=sony.id, notes="Subject product listing group.", source_reference=f"product:{sony.id}"))
                db.add(InvestigationAudit(investigation_id=inv1.id, user_id=admin_user.id if admin_user else None, action="created", previous_value=None, new_value="Open"))
                db.add(InvestigationAudit(investigation_id=inv1.id, user_id=admin_user.id if admin_user else None, action="status_changed", previous_value="Open", new_value="Under Review"))

            mismatch_ids = [rid for eid, rid, _sc in created_review_ids if eid == "FK-MX-01"]
            if mismatch_ids:
                inv2 = Investigation(
                    title="Rating-to-Text Contradiction on Logitech MX Master 3S",
                    description="5-star numerical rating submitted alongside defect complaint text.",
                    status="Open",
                    assigned_user_id=admin_user.id if admin_user else None,
                )
                db.add(inv2)
                db.flush()
                db.add(InvestigationEvidence(investigation_id=inv2.id, evidence_type="review", reference_id=mismatch_ids[0], notes="Rating-sentiment contradiction indicator.", source_reference=f"review:{mismatch_ids[0]}"))
                db.add(InvestigationAudit(investigation_id=inv2.id, user_id=admin_user.id if admin_user else None, action="created", previous_value=None, new_value="Open"))

        # 5. Tracked Products & Price Alert Notification
        if admin_user and db.query(TrackedProduct).count() == 0:
            db.add(TrackedProduct(user_id=admin_user.id, product_id=sony.id, target_price=27500.0))
            db.add(TrackedProduct(user_id=admin_user.id, product_id=galaxy.id, target_price=64500.0))
            db.add(TrackedProduct(user_id=admin_user.id, product_id=macbook.id, target_price=100000.0))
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
