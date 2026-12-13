# OPINTRIA 90-Second Demo Script

1. **Empty State Integrity (0:00–0:15)**
   - Open `http://127.0.0.1:8000/dashboard`. Point out that OPINTRIA displays zero fabricated metrics until real records are imported or analyzed.

2. **Honest Data Sources & Catalog Import (0:15–0:35)**
   - Navigate to **Data Sources** (`/data-sources`). Show the 16 Indian & International marketplace connectors honestly reflecting `Connected` vs `requires credentials` / `unavailable`.
   - Upload `data/authorized_marketplace_feed.csv` to import verified products, variants, listings, and timestamped price observations.

3. **Review Authenticity Analysis (0:35–0:55)**
   - Navigate to **Review Analyzer** (`/review-analyzer`).
   - Upload `data/authorized_reviews_batch.csv` (or paste a review) to inspect real-time risk scores (0–100), risk indicators (promotional phrasing, duplicates), confidence, and missing-data caveats.

4. **Dashboard, Product Matching & Price Comparison (0:55–1:20)**
   - Return to **Dashboard** (`/dashboard`) to show live computed KPIs, Risk Distribution donut, Trend Analysis, Risk Assessment gauge, and Top Risk Factors.
   - Open **Product Intelligence** (`/products`) and test the Variant Matcher (`128 GB` vs `256 GB` mismatch protection), then open **Price Comparison** (`/price-comparison`) to compare effective prices and set a target alert.

5. **Investigations & Exports (1:20–1:30)**
   - Click **Investigate Review**, update the case status to track the audit trail, and export a PDF/Excel/CSV report from **Reports** (`/reports`).
