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

- **Product Discovery Homepage (`/dashboard`)**: Search-first e-commerce discovery experience ("Find a product. Understand its reviews. Compare its real value.") with product grid, lowest verified prices, OPINTRIA trust badges, and real emerging review/price highlights.
- **3-Part Product Detail & Review Centerpiece (`/products/:id`)**: Gallery with zoom/navigation, product specs & exact variant selector, vertically stacked Marketplace Offers highlighting the lowest verified effective price, clickable 1–5★ distribution bars, data-supported topic chips, and expandable customer review cards with traceable authenticity evidence.
- **Review Analyzer (`/review-analyzer`)**: Single-review NLP/ML analysis and batch CSV/XLSX upload with explainable 0–100 risk scores (`Low Risk`, `Moderate Risk`, `High Risk`, `Very High Risk`), cosine-similarity duplicate detection, and explicit missing-metadata reporting.
- **Review Explorer & Detail (`/reviews`, `/reviews/:id`)**: Searchable, sortable, paginated review table with filters for marketplace, risk category, sentiment, and date, plus per-review feature breakdown and similar-review matches.
- **Product Identity Matching & Intelligence (`/products`, `/products/:id`)**: Hierarchical matcher prioritizing GTIN/UPC/EAN/ISBN, MPN, Brand+Model, and normalized title similarity with strict variant disambiguation (storage, colour, size, pack quantity, generation). Separates platform-reported ratings from OPINTRIA trust scores and surfaces cross-platform review discrepancies.
- **Cross-Platform Price Comparison (`/price-comparison`)**: Shipping- and coupon-adjusted effective price comparison across verified listings, lowest/median/highest metrics, bar charts, and target-price tracking alerts.
- **Reviewer Intelligence (`/reviewer-intelligence`, `/reviewers/:id`)**: Observed reviewer frequency, category spread, rating distributions, and anomaly indicators.
- **Investigations & Audit Trail (`/investigations`, `/investigations/:id`)**: Case workflow (`Open`, `Under Review`, `Escalated`, `Resolved`, `Closed`) with attached evidence, immutable audit history, and PDF export.
- **Reports & Exports (`/reports`)**: Seven analytical report views exportable to CSV, Excel (`.xlsx`), and PDF.
- **Data Sources & Connectors (`/data-sources`)**: Registry of 16 marketplace connectors (India: Amazon India, Flipkart, Myntra, Meesho, AJIO, Tata CLiQ, Croma, Reliance Digital, Vijay Sales, Nykaa; International: Amazon US, eBay, Walmart, AliExpress, Best Buy; plus Authorized CSV/XLSX Import). Unconfigured or non-public APIs are honestly marked `requires credentials` or `unavailable`—never faked.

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
- Backend Pytest (`backend/tests/test_opintria.py`): **3 passed** (ML edge cases, product/variant matching, end-to-end API/DB/export workflows)
- Frontend Vitest (`frontend/src/test/App.test.tsx`): **2 passed**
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

## License

MIT License — see [LICENSE](LICENSE).
