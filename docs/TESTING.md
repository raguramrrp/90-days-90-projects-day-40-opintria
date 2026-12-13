# Testing Documentation

## Executed Commands & Verified Results
1. **Backend Pytest** (`.\.venv\Scripts\pytest.exe backend\tests\test_opintria.py -v`):
   - **3 passed**: `test_ml_edge_cases`, `test_product_identity_and_variant_disambiguation`, `test_empty_dashboard_and_end_to_end_workflows` (including batch CSV upload with UTC timestamps, price tracking alerts, investigation audit trail, and CSV/XLSX/PDF exports).
2. **Frontend Vitest** (`cd frontend && npm test`):
   - **2 passed**: `src/test/App.test.tsx` (navigation, empty dashboard state, Review Analyzer route rendering).
3. **Frontend Build** (`cd frontend && npm run build`):
   - **PASS** (`tsc -b && vite build`).
4. **Live Browser Verification** (at `http://127.0.0.1:8000`):
   - Verified `/dashboard` (1440x900 desktop & 390x844 mobile), `/data-sources` CSV catalog import (`authorized_marketplace_feed.csv`), `/review-analyzer` single analysis, `/reviews`, `/products`, `/price-comparison`, `/reviewer-intelligence`, `/investigations`, `/reports`, and `/settings`.
   - Caught and fixed two defects during live QA: SPA static path resolution in `backend/app/main.py` and naive/aware datetime subtraction in `backend/app/ml/features.py` during batch CSV upload.
