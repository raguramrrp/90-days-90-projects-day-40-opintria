import time
from collections import defaultdict
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api import auth, dashboard, datasources, investigations, products, reports, reviewers, reviews
from app.core.config import settings
from app.core.database import SessionLocal
from app.services.bootstrap import initialize_database


@asynccontextmanager
async def lifespan(_app: FastAPI):
    db = SessionLocal()
    try:
        initialize_database(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="OPINTRIA API",
    description="Review Integrity & Cross-Platform E-Commerce Intelligence API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Simple sliding-window rate limiter per client IP (300 requests / 60s)
_REQUEST_BUCKETS: dict[str, list[float]] = defaultdict(list)


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    if settings.APP_ENV != "test":
        client_ip = request.client.host if request.client else "unknown"
        now = time.time()
        bucket = [t for t in _REQUEST_BUCKETS[client_ip] if now - t < 60.0]
        if len(bucket) >= 300:
            return Response(status_code=429, content="Rate limit exceeded. Try again shortly.")
        bucket.append(now)
        _REQUEST_BUCKETS[client_ip] = bucket
    return await call_next(request)


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "opintria-backend", "version": "1.0.0"}


app.include_router(auth.router)
app.include_router(dashboard.router)
app.include_router(reviews.router)
app.include_router(products.router)
app.include_router(reviewers.router)
app.include_router(investigations.router)
app.include_router(reports.router)
app.include_router(datasources.router)

_FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if _FRONTEND_DIST.exists():
    _ASSETS_DIR = _FRONTEND_DIST / "assets"
    if _ASSETS_DIR.exists():
        app.mount("/assets", StaticFiles(directory=str(_ASSETS_DIR)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api"):
            return Response(status_code=404, content="API endpoint not found")
        candidate = _FRONTEND_DIST / full_path
        if candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(_FRONTEND_DIST / "index.html"))

