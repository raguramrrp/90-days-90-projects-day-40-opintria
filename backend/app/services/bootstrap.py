from sqlalchemy.orm import Session

from app.connectors.registry import CONNECTOR_REGISTRY
from app.core.database import Base, engine
from app.core.security import hash_password
from app.models.entities import Marketplace, User


def initialize_database(db: Session) -> None:
    Base.metadata.create_all(bind=engine)

    # Synchronize marketplace connector metadata honestly (no fabricated connections)
    for code, connector in CONNECTOR_REGISTRY.items():
        status_res = connector.test_connection()
        existing = db.query(Marketplace).filter(Marketplace.code == code).first()
        if not existing:
            db.add(
                Marketplace(
                    code=connector.code,
                    name=connector.name,
                    country=connector.country,
                    currency=connector.currency,
                    integration_type=connector.integration_type,
                    connection_status=status_res.status,
                    last_error=None if status_res.connected else status_res.message,
                    capabilities=connector.capabilities.to_dict(),
                    rate_limit_info=connector.rate_limit_info,
                )
            )
        else:
            existing.integration_type = connector.integration_type
            existing.capabilities = connector.capabilities.to_dict()
            existing.rate_limit_info = connector.rate_limit_info
            if not connector.is_configured():
                existing.connection_status = status_res.status
                existing.last_error = status_res.message

    # Create initial local admin/analyst user only if users table is empty
    if db.query(User).count() == 0:
        db.add(
            User(
                name="OPINTRIA Analyst",
                email="analyst@opintria.com",
                password_hash=hash_password("Opintria!2026"),
                role="admin",
            )
        )

    db.commit()
