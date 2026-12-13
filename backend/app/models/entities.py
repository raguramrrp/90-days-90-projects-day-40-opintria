from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.core.database import Base


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    email = Column(String(255), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(40), nullable=False, default="analyst")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Marketplace(Base):
    __tablename__ = "marketplaces"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(64), unique=True, nullable=False, index=True)
    name = Column(String(120), unique=True, nullable=False)
    country = Column(String(64), nullable=False)
    currency = Column(String(16), nullable=False, default="INR")
    integration_type = Column(String(80), nullable=False)
    connection_status = Column(String(40), nullable=False, default="not_connected")
    last_successful_retrieval = Column(DateTime(timezone=True), nullable=True)
    last_error = Column(Text, nullable=True)
    capabilities = Column(JSON, nullable=False, default=dict)
    rate_limit_info = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    listings = relationship("MarketplaceListing", back_populates="marketplace")
    reviews = relationship("Review", back_populates="marketplace")


class Product(Base):
    __tablename__ = "products"

    id = Column(Integer, primary_key=True, index=True)
    canonical_name = Column(String(255), nullable=False, index=True)
    brand = Column(String(120), nullable=False, index=True)
    model = Column(String(120), nullable=True, index=True)
    category = Column(String(120), nullable=False, index=True)
    gtin = Column(String(32), nullable=True, index=True)
    upc = Column(String(32), nullable=True, index=True)
    ean = Column(String(32), nullable=True, index=True)
    isbn = Column(String(32), nullable=True, index=True)
    manufacturer_part_number = Column(String(120), nullable=True, index=True)
    image_url = Column(String(500), nullable=True)
    specifications = Column(JSON, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    variants = relationship("ProductVariant", back_populates="product", cascade="all, delete-orphan")
    listings = relationship("MarketplaceListing", back_populates="product", cascade="all, delete-orphan")
    reviews = relationship("Review", back_populates="product", cascade="all, delete-orphan")


class ProductVariant(Base):
    __tablename__ = "product_variants"
    __table_args__ = (
        UniqueConstraint("product_id", "variant_identifier", name="uq_product_variant_identifier"),
    )

    id = Column(Integer, primary_key=True, index=True)
    product_id = Column(Integer, ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True)
    variant_name = Column(String(255), nullable=False)
    attributes = Column(JSON, nullable=False, default=dict)
    variant_identifier = Column(String(255), nullable=False, index=True)

    product = relationship("Product", back_populates="variants")
    listings = relationship("MarketplaceListing", back_populates="variant")


class MarketplaceListing(Base):
    __tablename__ = "marketplace_listings"
    __table_args__ = (
        UniqueConstraint("marketplace_id", "external_product_id", name="uq_marketplace_external_product"),
        Index("ix_listing_product_marketplace", "product_id", "marketplace_id"),
    )

    id = Column(Integer, primary_key=True, index=True)
    marketplace_id = Column(Integer, ForeignKey("marketplaces.id", ondelete="CASCADE"), nullable=False, index=True)
    product_id = Column(Integer, ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True)
    variant_id = Column(Integer, ForeignKey("product_variants.id", ondelete="SET NULL"), nullable=True, index=True)
    external_product_id = Column(String(160), nullable=False)
    product_url = Column(String(600), nullable=True)
    seller_name = Column(String(160), nullable=True)
    listing_title = Column(String(300), nullable=False)
    platform_rating = Column(Float, nullable=True)
    platform_review_count = Column(Integer, nullable=True)
    match_confidence = Column(Float, nullable=False, default=1.0)
    match_status = Column(String(40), nullable=False, default="verified")
    match_evidence = Column(JSON, nullable=False, default=dict)
    last_verified_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    marketplace = relationship("Marketplace", back_populates="listings")
    product = relationship("Product", back_populates="listings")
    variant = relationship("ProductVariant", back_populates="listings")
    price_observations = relationship("PriceObservation", back_populates="listing", cascade="all, delete-orphan")
    reviews = relationship("Review", back_populates="listing")


class PriceObservation(Base):
    __tablename__ = "price_observations"
    __table_args__ = (
        Index("ix_price_listing_observed", "listing_id", "observed_at"),
    )

    id = Column(Integer, primary_key=True, index=True)
    listing_id = Column(Integer, ForeignKey("marketplace_listings.id", ondelete="CASCADE"), nullable=False, index=True)
    listed_price = Column(Float, nullable=False)
    selling_price = Column(Float, nullable=False)
    shipping_price = Column(Float, nullable=False, default=0.0)
    coupon_discount = Column(Float, nullable=False, default=0.0)
    offer_conditions = Column(JSON, nullable=False, default=dict)
    currency = Column(String(16), nullable=False, default="INR")
    availability = Column(String(64), nullable=False, default="in_stock")
    observed_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    source_reference = Column(String(255), nullable=False)

    listing = relationship("MarketplaceListing", back_populates="price_observations")


class Reviewer(Base):
    __tablename__ = "reviewers"
    __table_args__ = (
        UniqueConstraint("marketplace_id", "external_reviewer_id", name="uq_marketplace_reviewer"),
    )

    id = Column(Integer, primary_key=True, index=True)
    marketplace_id = Column(Integer, ForeignKey("marketplaces.id", ondelete="CASCADE"), nullable=False, index=True)
    external_reviewer_id = Column(String(160), nullable=False, index=True)
    observed_account_metadata = Column(JSON, nullable=False, default=dict)
    first_seen_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    reviews = relationship("Review", back_populates="reviewer")


class Review(Base):
    __tablename__ = "reviews"
    __table_args__ = (
        UniqueConstraint("marketplace_id", "external_review_id", name="uq_marketplace_review_id"),
        Index("ix_review_product_date", "product_id", "review_date"),
    )

    id = Column(Integer, primary_key=True, index=True)
    marketplace_id = Column(Integer, ForeignKey("marketplaces.id", ondelete="CASCADE"), nullable=False, index=True)
    product_id = Column(Integer, ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True)
    listing_id = Column(Integer, ForeignKey("marketplace_listings.id", ondelete="SET NULL"), nullable=True, index=True)
    reviewer_id = Column(Integer, ForeignKey("reviewers.id", ondelete="SET NULL"), nullable=True, index=True)
    external_review_id = Column(String(160), nullable=False)
    review_text = Column(Text, nullable=False)
    rating = Column(Float, nullable=True)
    verified_purchase = Column(Boolean, nullable=True)
    helpful_votes = Column(Integer, nullable=True, default=0)
    language = Column(String(32), nullable=False, default="en")
    sentiment = Column(String(32), nullable=False, default="neutral")
    sentiment_score = Column(Float, nullable=False, default=0.0)
    review_date = Column(DateTime(timezone=True), nullable=True, index=True)
    source_reference = Column(String(255), nullable=False)
    retrieved_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    marketplace = relationship("Marketplace", back_populates="reviews")
    product = relationship("Product", back_populates="reviews")
    listing = relationship("MarketplaceListing", back_populates="reviews")
    reviewer = relationship("Reviewer", back_populates="reviews")
    prediction = relationship("Prediction", back_populates="review", uselist=False, cascade="all, delete-orphan")
    features = relationship("ReviewFeature", back_populates="review", uselist=False, cascade="all, delete-orphan")


class Prediction(Base):
    __tablename__ = "predictions"

    id = Column(Integer, primary_key=True, index=True)
    review_id = Column(Integer, ForeignKey("reviews.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    risk_score = Column(Float, nullable=False, index=True)
    risk_category = Column(String(40), nullable=False, index=True)
    confidence = Column(Float, nullable=False)
    model_version = Column(String(80), nullable=False)
    evidence = Column(JSON, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    review = relationship("Review", back_populates="prediction")


class ReviewFeature(Base):
    __tablename__ = "review_features"

    id = Column(Integer, primary_key=True, index=True)
    review_id = Column(Integer, ForeignKey("reviews.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    text_features = Column(JSON, nullable=False, default=dict)
    behavioural_features = Column(JSON, nullable=False, default=dict)
    temporal_features = Column(JSON, nullable=False, default=dict)

    review = relationship("Review", back_populates="features")


class Investigation(Base):
    __tablename__ = "investigations"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    status = Column(String(40), nullable=False, default="Open", index=True)
    assigned_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    evidence_items = relationship("InvestigationEvidence", back_populates="investigation", cascade="all, delete-orphan")
    audit_logs = relationship("InvestigationAudit", back_populates="investigation", cascade="all, delete-orphan")


class InvestigationEvidence(Base):
    __tablename__ = "investigation_evidence"

    id = Column(Integer, primary_key=True, index=True)
    investigation_id = Column(Integer, ForeignKey("investigations.id", ondelete="CASCADE"), nullable=False, index=True)
    evidence_type = Column(String(40), nullable=False)  # review, product, listing, reviewer
    reference_id = Column(Integer, nullable=False)
    notes = Column(Text, nullable=True)
    source_reference = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    investigation = relationship("Investigation", back_populates="evidence_items")


class InvestigationAudit(Base):
    __tablename__ = "investigation_audit"

    id = Column(Integer, primary_key=True, index=True)
    investigation_id = Column(Integer, ForeignKey("investigations.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    action = Column(String(80), nullable=False)
    previous_value = Column(Text, nullable=True)
    new_value = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    investigation = relationship("Investigation", back_populates="audit_logs")


class TrackedProduct(Base):
    __tablename__ = "tracked_products"
    __table_args__ = (
        UniqueConstraint("user_id", "product_id", name="uq_user_tracked_product"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    product_id = Column(Integer, ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True)
    target_price = Column(Float, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    type = Column(String(60), nullable=False)
    message = Column(Text, nullable=False)
    read_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class ModelVersion(Base):
    __tablename__ = "model_versions"

    id = Column(Integer, primary_key=True, index=True)
    model_name = Column(String(120), nullable=False)
    version = Column(String(60), nullable=False)
    evaluation_metrics = Column(JSON, nullable=False, default=dict)
    training_dataset_reference = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
