# Development Notes

## Key Design Decisions
- **SQLite + PostgreSQL Dual Support**: SQLAlchemy models and Alembic migrations work cleanly on both PostgreSQL 16+ (production/Docker) and local SQLite (zero-config Windows MVP).
- **Timezone Normalization**: SQLite strips `tzinfo` on `DateTime` retrieval, so `features.py` normalizes all datetimes via `_to_utc_aware` before temporal subtraction.
- **Honest Connector States**: Marketplaces without public APIs or configured keys report `requires_credentials` or `unavailable` rather than returning fabricated responses.
- **PBKDF2 Password Hashing**: Uses stdlib `hashlib.pbkdf2_hmac` (120,000 iterations) to avoid C-extension wheel incompatibilities on Python 3.14.
