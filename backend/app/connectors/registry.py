from typing import Dict, List
import httpx

from app.core.config import settings
from app.connectors.base import (
    ConnectorCapabilities,
    ConnectorStatusResult,
    MarketplaceConnector,
)


class CredentialedAPIConnector(MarketplaceConnector):
    def __init__(
        self,
        code: str,
        name: str,
        country: str,
        currency: str,
        integration_type: str,
        rate_limit_info: str,
        required_env_vars: List[str],
        capabilities: ConnectorCapabilities,
        health_url: str = "",
    ):
        self.code = code
        self.name = name
        self.country = country
        self.currency = currency
        self.integration_type = integration_type
        self.rate_limit_info = rate_limit_info
        self.required_env_vars = required_env_vars
        self.capabilities = capabilities
        self.health_url = health_url

    def is_configured(self) -> bool:
        if not self.required_env_vars:
            return False
        return all(bool(getattr(settings, var, "").strip()) for var in self.required_env_vars)

    def test_connection(self) -> ConnectorStatusResult:
        if not self.is_configured():
            missing = [v for v in self.required_env_vars if not getattr(settings, v, "").strip()]
            return ConnectorStatusResult(
                connected=False,
                status="requires_credentials",
                message=f"Missing required official API credentials: {', '.join(missing)}.",
            )
        if not self.health_url:
            return ConnectorStatusResult(
                connected=False,
                status="requires_credentials",
                message="Credentials present; live endpoint verification requires signed API request parameters.",
            )
        try:
            with httpx.Client(timeout=5.0) as client:
                resp = client.get(self.health_url)
                if resp.status_code < 400:
                    return ConnectorStatusResult(
                        connected=True,
                        status="connected",
                        message=f"Endpoint reachable (HTTP {resp.status_code}).",
                    )
                return ConnectorStatusResult(
                    connected=False,
                    status="error",
                    message=f"API endpoint returned HTTP {resp.status_code}.",
                )
        except Exception as exc:
            return ConnectorStatusResult(
                connected=False,
                status="error",
                message=f"Connection check failed: {exc}",
            )


class PartnerFeedOnlyConnector(MarketplaceConnector):
    """
    Represents marketplaces that do not expose a public self-serve REST API for
    pricing/reviews. Supports authorized CSV/JSON feed imports only.
    """

    def __init__(
        self,
        code: str,
        name: str,
        country: str,
        currency: str,
        notes: str,
        capabilities: ConnectorCapabilities,
    ):
        self.code = code
        self.name = name
        self.country = country
        self.currency = currency
        self.integration_type = "Authorized Partner Feed / User Export"
        self.rate_limit_info = notes
        self.required_env_vars = []
        self.capabilities = capabilities

    def is_configured(self) -> bool:
        return False

    def test_connection(self) -> ConnectorStatusResult:
        return ConnectorStatusResult(
            connected=False,
            status="unavailable",
            message=(
                f"{self.name} does not provide an open public API for automated retrieval. "
                "Use authorized partner feeds or CSV/XLSX import in Review Analyzer / Data Sources."
            ),
        )


class AuthorizedCSVFeedConnector(MarketplaceConnector):
    """Always-available local authorized import pipeline for user-supplied CSV/XLSX exports."""

    def __init__(self):
        self.code = "authorized_csv_import"
        self.name = "Authorized CSV / XLSX Import"
        self.country = "Global"
        self.currency = "INR"
        self.integration_type = "User-Authorized File Import"
        self.rate_limit_info = "Max 10 MB per upload"
        self.required_env_vars = []
        self.capabilities = ConnectorCapabilities(
            product_catalog=True,
            marketplace_pricing=True,
            seller_info=True,
            product_ratings=True,
            customer_reviews=True,
            review_metadata=True,
            historical_prices=False,
        )

    def is_configured(self) -> bool:
        return True

    def test_connection(self) -> ConnectorStatusResult:
        return ConnectorStatusResult(
            connected=True,
            status="connected",
            message="Local authorized CSV/XLSX ingestion pipeline is active.",
        )


def build_connector_registry() -> Dict[str, MarketplaceConnector]:
    connectors: List[MarketplaceConnector] = [
        AuthorizedCSVFeedConnector(),
        # India Marketplaces
        CredentialedAPIConnector(
            code="amazon_in",
            name="Amazon India",
            country="India",
            currency="INR",
            integration_type="Amazon PA-API 5.0 (Official)",
            rate_limit_info="1 req/sec default (account tier dependent)",
            required_env_vars=["AMAZON_PAAPI_ACCESS_KEY", "AMAZON_PAAPI_SECRET_KEY", "AMAZON_PAAPI_PARTNER_TAG"],
            capabilities=ConnectorCapabilities(
                product_catalog=True, marketplace_pricing=True, seller_info=True,
                product_ratings=True, customer_reviews=False, review_metadata=False, historical_prices=False,
            ),
        ),
        CredentialedAPIConnector(
            code="flipkart",
            name="Flipkart",
            country="India",
            currency="INR",
            integration_type="Flipkart Affiliate Product Feed API",
            rate_limit_info="20 req/min per affiliate token",
            required_env_vars=["FLIPKART_AFFILIATE_ID", "FLIPKART_AFFILIATE_TOKEN"],
            capabilities=ConnectorCapabilities(
                product_catalog=True, marketplace_pricing=True, seller_info=True,
                product_ratings=False, customer_reviews=False, review_metadata=False, historical_prices=False,
            ),
        ),
        PartnerFeedOnlyConnector("myntra", "Myntra", "India", "INR", "No public self-serve API; partner feed only", ConnectorCapabilities(product_catalog=True, marketplace_pricing=True)),
        PartnerFeedOnlyConnector("meesho", "Meesho", "India", "INR", "No public self-serve API; seller export only", ConnectorCapabilities(product_catalog=True, marketplace_pricing=True)),
        PartnerFeedOnlyConnector("ajio", "AJIO", "India", "INR", "No public self-serve API; partner feed only", ConnectorCapabilities(product_catalog=True, marketplace_pricing=True)),
        PartnerFeedOnlyConnector("tata_cliq", "Tata CLiQ", "India", "INR", "No public self-serve API; partner feed only", ConnectorCapabilities(product_catalog=True, marketplace_pricing=True)),
        PartnerFeedOnlyConnector("croma", "Croma", "India", "INR", "No public self-serve API; partner feed only", ConnectorCapabilities(product_catalog=True, marketplace_pricing=True)),
        PartnerFeedOnlyConnector("reliance_digital", "Reliance Digital", "India", "INR", "No public self-serve API; partner feed only", ConnectorCapabilities(product_catalog=True, marketplace_pricing=True)),
        PartnerFeedOnlyConnector("vijay_sales", "Vijay Sales", "India", "INR", "No public self-serve API; partner feed only", ConnectorCapabilities(product_catalog=True, marketplace_pricing=True)),
        PartnerFeedOnlyConnector("nykaa", "Nykaa", "India", "INR", "No public self-serve API; partner feed only", ConnectorCapabilities(product_catalog=True, marketplace_pricing=True)),
        # International Marketplaces
        CredentialedAPIConnector(
            code="amazon_us",
            name="Amazon US",
            country="United States",
            currency="USD",
            integration_type="Amazon PA-API 5.0 (Official)",
            rate_limit_info="1 req/sec default",
            required_env_vars=["AMAZON_PAAPI_ACCESS_KEY", "AMAZON_PAAPI_SECRET_KEY", "AMAZON_PAAPI_PARTNER_TAG"],
            capabilities=ConnectorCapabilities(
                product_catalog=True, marketplace_pricing=True, seller_info=True,
                product_ratings=True, customer_reviews=False, review_metadata=False, historical_prices=False,
            ),
        ),
        CredentialedAPIConnector(
            code="ebay",
            name="eBay",
            country="United States",
            currency="USD",
            integration_type="eBay Browse & Item API (OAuth 2.0)",
            rate_limit_info="5,000 calls/day standard tier",
            required_env_vars=["EBAY_APP_ID", "EBAY_CERT_ID"],
            capabilities=ConnectorCapabilities(
                product_catalog=True, marketplace_pricing=True, seller_info=True,
                product_ratings=True, customer_reviews=False, review_metadata=False, historical_prices=False,
            ),
        ),
        CredentialedAPIConnector(
            code="walmart",
            name="Walmart",
            country="United States",
            currency="USD",
            integration_type="Walmart Affiliate / Marketplace API",
            rate_limit_info="5 req/sec",
            required_env_vars=["WALMART_API_KEY"],
            capabilities=ConnectorCapabilities(
                product_catalog=True, marketplace_pricing=True, seller_info=True,
                product_ratings=True, customer_reviews=True, review_metadata=False, historical_prices=False,
            ),
        ),
        PartnerFeedOnlyConnector("aliexpress", "AliExpress", "Global", "USD", "Requires Dropshipping/Affiliate Partner approval", ConnectorCapabilities(product_catalog=True, marketplace_pricing=True)),
        CredentialedAPIConnector(
            code="best_buy",
            name="Best Buy",
            country="United States",
            currency="USD",
            integration_type="Best Buy Products & Reviews API",
            rate_limit_info="5 req/sec, 50,000/day",
            required_env_vars=["BESTBUY_API_KEY"],
            capabilities=ConnectorCapabilities(
                product_catalog=True, marketplace_pricing=True, seller_info=False,
                product_ratings=True, customer_reviews=True, review_metadata=True, historical_prices=False,
            ),
        ),
    ]
    return {c.code: c for c in connectors}


CONNECTOR_REGISTRY = build_connector_registry()
