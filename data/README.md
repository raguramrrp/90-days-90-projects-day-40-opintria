# OPINTRIA Data Directory

This directory holds structured datasets used for:

1. **ML Training & Evaluation (`ml_training_benchmark.csv`)**
   - Labeled review authenticity benchmark separating genuine product feedback (`label=0`) from promotional/repetitive/contradictory review patterns (`label=1`), grouped by `product_id` so evaluation uses product-separated splits to prevent data leakage.
   - Kept strictly separate from production user-submitted or imported reviews.
   - Train and evaluate via:
     ```bash
     python scripts/train_ml.py
     ```

2. **Authorized Marketplace Product & Price Feed (`authorized_marketplace_feed.csv`)**
   - Structured CSV feed demonstrating the schema accepted by OPINTRIA's Authorized CSV/XLSX Import connector (`POST /api/data-sources/import-catalog-csv`).
   - Every record carries an explicit `marketplace_code`, `external_product_id`, `gtin`, `variant_name`, `observed_at` UTC timestamp, and `source_reference` provenance.
   - Can be uploaded directly in the **Data Sources** page or imported via `Review Analyzer` for review batch files.

## External Public Datasets Supported

For larger-scale training, `backend/app/ml/train.py` accepts any CSV with `review_text` and `label` columns (plus optional `rating` and `product_id`), such as:
- Amazon Reviews Open Research Datasets (UCSD / Hugging Face McAuley-Lab/Amazon-Reviews-2023, subject to academic/research license)
- Yelp Open Dataset (subject to Yelp Dataset License)
