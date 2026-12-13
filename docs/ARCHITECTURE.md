# System Architecture

## Components
1. **Frontend (`frontend/src/`)**: React SPA with 14 routes sharing a deep-navy administrative layout (`Layout.tsx`). Uses TanStack Query for API caching/invalidation and Recharts for visualizations.
2. **FastAPI Backend (`backend/app/api/`)**: Modular routers for `auth`, `dashboard`, `reviews`, `products`, `reviewers`, `investigations`, `reports`, and `datasources`.
3. **ML Pipeline (`backend/app/ml/`)**: Feature extraction (`features.py`), hybrid scoring (`engine.py`), and product-grouped model trainer (`train.py`).
4. **Product Matching (`backend/app/matching/identity.py`)**: GTIN/UPC/EAN/ISBN -> MPN -> Brand+Model -> Variant Disambiguation -> Title similarity.
5. **Connectors (`backend/app/connectors/`)**: Abstract `MarketplaceConnector` registry separating catalog, pricing, seller, rating, review, and historical capabilities.
6. **Relational Database (`backend/app/models/entities.py`)**: 16 normalized SQLAlchemy tables managed via Alembic.

```mermaid
flowchart LR
    UI["React SPA (14 Routes)"] --> API["FastAPI REST API"]
    API --> ML["Review Authenticity ML Engine"]
    API --> Match["Product Identity & Variant Matcher"]
    API --> Conn["Marketplace Connector Registry"]
    API --> DB[("PostgreSQL / SQLite")]
```
