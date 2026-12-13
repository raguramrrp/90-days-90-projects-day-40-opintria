from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, EmailStr, Field


class UserCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    role: str = "analyst"


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: int
    name: str
    email: EmailStr
    role: str
    created_at: datetime

    model_config = {"from_attributes": True}


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ReviewAnalyzeRequest(BaseModel):
    review_text: str = Field(..., min_length=1, max_length=15000)
    rating: Optional[float] = Field(None, ge=1.0, le=5.0)
    reviewer_external_id: Optional[str] = Field(None, max_length=160)
    product_id: Optional[int] = None
    product_name: Optional[str] = Field(None, max_length=255)
    marketplace_code: str = Field("authorized_csv_import", max_length=64)
    review_date: Optional[datetime] = None
    verified_purchase: Optional[bool] = None
    helpful_votes: Optional[int] = Field(0, ge=0)
    source_reference: str = Field("manual_analyzer_submission", max_length=255)
    save_to_db: bool = True


class ProductMatchCandidate(BaseModel):
    title: str
    brand: Optional[str] = None
    model: Optional[str] = None
    gtin: Optional[str] = None
    upc: Optional[str] = None
    ean: Optional[str] = None
    isbn: Optional[str] = None
    manufacturer_part_number: Optional[str] = None
    variant_attributes: Optional[Dict[str, Any]] = None


class ProductMatchRequest(BaseModel):
    candidate: ProductMatchCandidate
    product_id: Optional[int] = None


class TrackProductRequest(BaseModel):
    product_id: int
    target_price: Optional[float] = Field(None, gt=0)


class InvestigationCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=255)
    description: Optional[str] = None
    evidence_type: Optional[str] = None
    reference_id: Optional[int] = None
    notes: Optional[str] = None


class InvestigationUpdate(BaseModel):
    status: Optional[str] = None
    description: Optional[str] = None


class InvestigationEvidenceCreate(BaseModel):
    evidence_type: str = Field(..., pattern="^(review|product|listing|reviewer)$")
    reference_id: int
    notes: Optional[str] = None
    source_reference: Optional[str] = None


class PriceObservationCreate(BaseModel):
    listing_id: int
    listed_price: float = Field(..., gt=0)
    selling_price: float = Field(..., gt=0)
    shipping_price: float = Field(0.0, ge=0)
    coupon_discount: float = Field(0.0, ge=0)
    offer_conditions: Dict[str, Any] = Field(default_factory=dict)
    currency: str = "INR"
    availability: str = "in_stock"
    source_reference: str = Field(..., min_length=2, max_length=255)
