from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional


@dataclass
class ConnectorCapabilities:
    product_catalog: bool = False
    marketplace_pricing: bool = False
    seller_info: bool = False
    product_ratings: bool = False
    customer_reviews: bool = False
    review_metadata: bool = False
    historical_prices: bool = False

    def to_dict(self) -> Dict[str, bool]:
        return {
            "product_catalog": self.product_catalog,
            "marketplace_pricing": self.marketplace_pricing,
            "seller_info": self.seller_info,
            "product_ratings": self.product_ratings,
            "customer_reviews": self.customer_reviews,
            "review_metadata": self.review_metadata,
            "historical_prices": self.historical_prices,
        }


@dataclass
class ConnectorStatusResult:
    connected: bool
    status: str  # connected | requires_credentials | unavailable | error
    message: str
    checked_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))


class MarketplaceConnector(ABC):
    code: str
    name: str
    country: str
    currency: str
    integration_type: str
    rate_limit_info: str
    required_env_vars: List[str]
    capabilities: ConnectorCapabilities

    @abstractmethod
    def is_configured(self) -> bool:
        """Return True only when required official credentials or feed paths are configured."""

    @abstractmethod
    def test_connection(self) -> ConnectorStatusResult:
        """Perform an honest connectivity/credential check without fabricating success."""

    def get_metadata(self) -> Dict[str, Any]:
        return {
            "code": self.code,
            "name": self.name,
            "country": self.country,
            "currency": self.currency,
            "integration_type": self.integration_type,
            "rate_limit_info": self.rate_limit_info,
            "required_env_vars": self.required_env_vars,
            "capabilities": self.capabilities.to_dict(),
            "is_configured": self.is_configured(),
        }
