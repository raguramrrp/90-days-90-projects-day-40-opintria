# OPINTRIA — Review Integrity & E-Commerce Intelligence Platform

OPINTRIA is a full-stack e-commerce review authenticity and cross-platform product intelligence platform. It combines explainable NLP + machine learning risk scoring, strict variant-aware product identity resolution, cross-platform price & review comparison, investigation case management, and multi-format reporting (CSV, Excel, PDF).

![OPINTRIA Product Discovery & Review Intelligence](screenshots/01_product_discovery.png)

## Screenshots

| Feature | 4K 16:9 Capture |
|---|---|
| Product Discovery & Catalog Grid | ![Product Discovery](screenshots/01_product_discovery.png) |
| URL & Screenshot OCR Product Lookup | ![Screenshot & Link Lookup](screenshots/02_screenshot_and_link_lookup.png) |
| Product Detail, Verified Pros/Cons & Review Q&A | ![Product Detail & Review Q&A](screenshots/03_product_detail_reviews_qa.png) |
| Side-by-Side Product Comparison | ![Compare Products](screenshots/04_compare_products_side_by_side.png) |
| Cross-Platform Price Comparison & Real Price Toggles | ![Price Comparison](screenshots/05_price_comparison_offers.png) |
| Cross-Marketplace Review & Trust Comparison | ![Trust Intelligence](screenshots/06_trust_intelligence_comparison.png) |

## Problem Statement & Motivation

Online shoppers and brand/marketplace analysts face two major trust problems:
1. **Suspicious and coordinated reviews** (promotional templates, duplicate wording across accounts, rating-text contradictions, and burst activity) distort product ratings.
2. **Cross-platform comparison errors** happen when identical products with different titles—or distinct variants such as `128 GB` vs `256 GB`—are mistakenly grouped together without GTIN/model/variant verification.

OPINTRIA addresses both with an evidence-first workflow where every risk score, product match, price observation, and dashboard metric is computed strictly from persisted database records and transparent provenance.

## Intended Users

- Trust & Safety / Marketplace Integrity Analysts
- E-Commerce Category & Pricing Analysts
- Brand Protection Teams & Informed Consumers

## Key Features

- **Product Discovery, URL & Screenshot Lookup (`/dashboard`)**: Search by product name, model, or GTIN, paste an e-commerce product link, or paste/upload a product screenshot (`Ctrl+V` / Windows WinRT OCR) to locate matching store comparisons instantly. Includes a **1-Click Browser Check Bookmarklet** (`?q=...` auto-lookup) and **Saved Watchlist** price-target alerts.
- **3-Part Product Detail, Buyer Insights & Review Q&A (`/products/:id`)**: Product image gallery with zoom/navigation, exact variant selector, **Verified Buyer Rating** vs. raw rating comparison, plain-English **Verified Pros & Cons** splitting product issues from seller/delivery feedback, grounded **Ask About This Product** Q&A over stored reviews, **My Real Price** bank-card/coupon eligibility toggles, and 1-click **Buyer Brief PDF** export.
- **Side-by-Side Product Comparison (`/compare`)**: Select up to 3 competing products from Discovery or dropdowns to compare best verified store price, verified buyer rating, praised features, complaints, and technical specifications side-by-side.
- **Cross-Platform Price Comparison (`/price-comparison`)**: Shipping-, coupon-, and bank-offer-adjusted checkout pricing across marketplaces, historical price-timing signal, observed price-history chart, and target-price alert watchlist.
- **Cross-Marketplace Trust Intelligence & Public Reviews (`/trust-intelligence`, `/reviews`)**: Aligned marketplace rating distributions, discrepancy indicators, topic filtering, and searchable buyer review cards.
- **Manager & Analyst Workflows (Role-Gated)**: Authenticated analysts gain access to **Review Analyzer (`/review-analyzer`)** (single review + batch CSV/XLSX NLP/ML scoring), **Reviewer Intelligence (`/reviewer-intelligence`)**, **Investigations (`/investigations`)** with audit trails & PDF dossiers, **Reports (`/reports`)** (CSV/XLSX/PDF exports), and **Data Sources (`/data-sources`)** managing 16 marketplace connectors (honestly marked `requires credentials` or `unavailable` when unconfigured).

## Architecture Overview

```
React + TypeScript + Vite + Tailwind CSS + Recharts + TanStack Query
                              │  (/api/*)
                              ▼
                     FastAPI Backend (Python)
        ┌─────────────────────┼─────────────────────┐
        ▼                     ▼                     ▼
  ML / NLP Engine     Identity Matching     Marketplace Connectors
  (TF-IDF + LogReg     (GTIN/MPN/Model +     (Official Credentialed
   + IsolationForest    Variant Conflict      APIs + Authorized CSV
   + Cosine Sim)        Guards)               Feed Ingestion)
        └─────────────────────┼─────────────────────┘
                              ▼
             SQLAlchemy ORM + Alembic Migrations
                 (PostgreSQL / SQLite local)
```

## Technology Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, TanStack Query, React Router, Recharts, Lucide Icons
- **Backend**: Python 3.14, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, PyJWT, OpenPyXL, ReportLab
- **ML / NLP**: scikit-learn (`TfidfVectorizer`, `LogisticRegression`, `LinearSVC`, `IsolationForest`), Pandas, NumPy, Joblib
- **Database**: PostgreSQL 16+ (or SQLite for standalone local execution)
- **Testing**: Pytest, FastAPI TestClient, Vitest, React Testing Library

## Project Directory Structure

```
90-days-90-projects-day-40-opintria/
├── backend/
│   ├── alembic/                  # Database migrations
│   ├── app/
│   │   ├── api/                  # FastAPI route modules
│   │   ├── connectors/           # Marketplace connector interfaces & registry
│   │   ├── core/                 # Config, DB engine, PBKDF2/JWT security
│   │   ├── matching/             # Product identity & variant disambiguation
│   │   ├── ml/                   # Feature extraction, scoring engine, trainer
│   │   ├── models/               # 16 SQLAlchemy relational tables
│   │   ├── schemas/              # Pydantic request/response schemas
│   │   └── services/             # Bootstrap, review pipeline, CSV/XLSX/PDF exports
│   ├── tests/                    # Backend Pytest unit & integration tests
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/                  # Fetch client & file download helpers
│   │   ├── components/           # Shared Layout, RiskBadge, EmptyState
│   │   ├── pages/                # All 14 application routes
│   │   └── test/                 # Vitest + React Testing Library tests
│   └── package.json
├── data/                         # ML benchmark CSV, authorized catalog/review feeds
├── docs/                         # Technical & user documentation
├── scripts/                      # ML training & evaluation script
├── screenshots/                  # Verified UI screenshots
├── .env.example
├── Dockerfile
├── docker-compose.yml
├── setup.bat / run.bat / test.bat
└── README.md / QUICKSTART.md / DEMO_SCRIPT.md
```

## Prerequisites

- **Windows 10/11**
- **Python 3.10+** (tested on Python 3.14.7)
- **Node.js 18+** & **npm** (tested on Node v24.19.0 / npm 11.17.0)
- Optional: **PostgreSQL 16+** (defaults to local SQLite in `.env.example` for zero-config startup)

## Step-by-Step Windows Installation & Quick Start

### Automated Setup (Recommended)

```bat
setup.bat
run.bat
```

Then open `http://127.0.0.1:8040/dashboard` in your browser (API docs at `http://127.0.0.1:8040/docs`).

### Manual Setup

See [QUICKSTART.md](QUICKSTART.md) for manual PowerShell commands, PostgreSQL configuration, and Docker Compose startup.

## Environment Variables

Copy `.env.example` to `.env` (never commit `.env`). Key variables:
- `SECRET_KEY`: Signing key for JWT session tokens.
- `DATABASE_URL`: `sqlite:///./opintria.db` (local) or `postgresql+psycopg://postgres:password@localhost:5432/opintria`.
- `MAX_UPLOAD_SIZE_MB`: Upload size cap (default `10`).
- Marketplace API keys (`AMAZON_PAAPI_*`, `FLIPKART_AFFILIATE_*`, `EBAY_*`, `WALMART_API_KEY`, `BESTBUY_API_KEY`): Optional; leave blank to keep connectors honestly marked `requires_credentials`.

## ML Training & Evaluation

Train and evaluate the review authenticity classifier on a product-grouped split:

```bat
.\.venv\Scripts\python.exe scripts\train_ml.py
```

Recorded evaluation on `data/ml_training_benchmark.csv` (`product_grouped_split`, 30 train / 20 test):
- Selected model: `tfidf_logreg` (`opintria-tfidf_logreg-v1.0`)
- Accuracy: `0.90` | Precision: `1.00` | Recall: `0.80` | F1: `0.8889` | ROC-AUC: `1.00` | FPR: `0.00`

For larger experiments, pass any licensed external dataset (such as Amazon Reviews or Yelp Open Dataset CSV with `review_text` and `label` columns) to `backend/app/ml/train.py --dataset <path>`.

## Testing

Run all automated backend and frontend tests:

```bat
test.bat
```

Latest verified test results:
- Backend Pytest (`backend/tests/test_opintria.py`): **3 passed** (ML edge cases, product/variant matching, end-to-end API/DB/Q&A/comparison/export workflows)
- Frontend Vitest (`frontend/src/test/App.test.tsx`): **3 passed**
- Frontend Production Build (`tsc -b && vite build`): **PASS**

## Known Limitations

- Marketplaces without open self-serve APIs (Myntra, Meesho, AJIO, Tata CLiQ, Croma, Reliance Digital, Vijay Sales, Nykaa, AliExpress) cannot be queried live without partner authorization and rely on the Authorized CSV/XLSX Import pipeline.
- Credentialed APIs (Amazon PA-API, Flipkart Affiliate, eBay, Walmart, Best Buy) remain `requires_credentials` until valid keys are added to `.env`.
- `backend/tests/test_opintria.py` and default `.env.example` use SQLite locally; PostgreSQL schemas are fully compatible via `DATABASE_URL` and Alembic.

## Security & Privacy Notes

- Passwords use PBKDF2-HMAC-SHA256 with random 16-byte salts; sessions use HS256 JWTs.
- API keys stay exclusively in backend environment settings and are never returned to the browser.
- Uploaded files are validated for extension (`.csv`, `.xlsx`) and size (`MAX_UPLOAD_SIZE_MB`).
- Sliding-window rate limiting protects API endpoints.

## Copyright, Trademarks & Brand Attribution

### E-Commerce Platforms, Brands & Product Identifiers
- OPINTRIA is an independent educational and research platform built for the **90 Days – 90 Projects Challenge (Day 40)**. It is **not affiliated with, endorsed by, sponsored by, or officially connected to** any e-commerce marketplace or manufacturer.
- All third-party marketplace names referenced in connector interfaces, URL parsers, or product comparison records—including **Amazon India, Amazon US, Flipkart, Myntra, Meesho, AJIO, Tata CLiQ, Croma, Reliance Digital, Vijay Sales, Nykaa, eBay, Walmart, AliExpress, and Best Buy**—are registered trademarks or brand names of their respective owners.
- All product brands, model numbers, and product titles referenced in comparison records—including **Sony, Samsung, Logitech, Apple, OnePlus, Bose, Keychron, Lenovo, Garmin, Fujifilm, Philips, Milton, Minimalist, and ASICS**—belong to their respective trademark holders and are used strictly for technical interoperability, nominative product-identity matching (GTIN/UPC/EAN/MPN disambiguation), and verification.
- All pricing observations, stock statuses, and customer reviews remain attributed to their documented source feeds or user-authorized imports with retrieval timestamps. OPINTRIA never bypasses authentication, CAPTCHAs, or marketplace restrictions.

### Product Visuals & Screenshots Attribution
- Product thumbnails and studio visuals in `frontend/public/products/` were generated specifically for this application using AI-assisted image generation and programmatic Pillow rendering solely for clean visual identification; no copyrighted retailer or manufacturer product photographs were scraped or redistributed.
- Screenshots in `screenshots/` (`01` through `06`) were captured from the live local application via Playwright at `3840×2160` (`16:9`). Additional local-only captures in `screenshots/extra/` are excluded from version control via `.gitignore`.

### Open-Source Software & Library Attribution
OPINTRIA builds upon open-source software ecosystems, including:
- **Frontend**: React, TypeScript, Vite, Tailwind CSS, TanStack Query, React Router, Recharts, and Lucide Icons.
- **Backend & Document Generation**: FastAPI, Starlette, Pydantic, SQLAlchemy, Alembic, PyJWT, Uvicorn, OpenPyXL, and ReportLab.
- **Machine Learning & OCR**: scikit-learn, Pandas, NumPy, Joblib, and Windows Media OCR (WinRT) via local PowerShell interop.

## Contributing

Contributions are welcome! To contribute:
1. Fork the repository and create a feature branch (`git checkout -b feat/your-feature`).
2. Keep frontend, backend, ML, and marketplace connector logic modular and do not commit secrets, `.env` files, local SQLite `.db` files, virtual environments, or files in `screenshots/extra/`.
3. Verify all checks pass before opening a pull request:
   ```bat
   cd frontend && npm run build && cd ..
   test.bat
   ```
4. Submit a clear pull request describing the change, tests executed, and any connector/API assumptions.

## License

MIT License — Copyright (c) 2026 Raguram (`raguramrrp`) & OPINTRIA Contributors. See [LICENSE](LICENSE) for full license text.
