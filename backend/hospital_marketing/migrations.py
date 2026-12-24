"""
Non-destructive schema migration for the hospital marketing module.

- Creates any NEW tables defined in models.py (never drops or alters existing tables' data).
- Adds the new nullable hospital/attribution columns to the existing `leads` table.
- Adds indexes and (on PostgreSQL) foreign-key constraints for those columns.

Safe to run repeatedly. Run manually with:
    python -m hospital_marketing.migrations
"""
import logging
from datetime import datetime, timezone

from sqlalchemy import inspect, text

logger = logging.getLogger("hospital_marketing.migrations")

MIGRATION_KEY = "schema_migration:hospital_marketing_v1"

LEAD_COLUMNS = [
    ("lead_code", "VARCHAR(50)"),
    ("hospital_id", "VARCHAR(50)"),
    ("contact_id", "INTEGER"),
    ("campaign_id", "INTEGER"),
    ("utm_source", "VARCHAR(100)"),
    ("utm_medium", "VARCHAR(100)"),
    ("utm_campaign", "VARCHAR(150)"),
    ("last_interaction_at", "TIMESTAMP"),
    ("follow_up_date", "DATE"),
    ("appointment_reference", "VARCHAR(100)"),
]

LEAD_INDEXES = [
    ("ix_leads_lead_code", "lead_code", True),
    ("ix_leads_hospital_id", "hospital_id", False),
    ("ix_leads_contact_id", "contact_id", False),
    ("ix_leads_campaign_id", "campaign_id", False),
    ("ix_leads_last_interaction_at", "last_interaction_at", False),
    ("ix_leads_follow_up_date", "follow_up_date", False),
]

LEAD_FOREIGN_KEYS = [
    ("fk_leads_hospital_code", "hospital_id", "hospitals", "hospital_code"),
    ("fk_leads_contact_id", "contact_id", "contacts", "id"),
    ("fk_leads_marketing_campaign_id", "campaign_id", "marketing_campaigns", "id"),
]


def run_migrations(engine) -> list:
    import models  # noqa: F401  (registers all tables on Base.metadata)
    from database import Base

    # 1. Create new tables only (create_all never drops or alters existing tables).
    Base.metadata.create_all(bind=engine)

    applied = []
    insp = inspect(engine)
    existing_cols = {c["name"] for c in insp.get_columns("leads")}
    dialect = engine.dialect.name

    with engine.begin() as conn:
        for name, ddl in LEAD_COLUMNS:
            if name not in existing_cols:
                conn.execute(text(f"ALTER TABLE leads ADD COLUMN {name} {ddl}"))
                applied.append(f"leads.{name}")

        for idx_name, col, unique in LEAD_INDEXES:
            conn.execute(
                text(f"CREATE {'UNIQUE ' if unique else ''}INDEX IF NOT EXISTS {idx_name} ON leads ({col})")
            )

        if dialect == "postgresql":
            fks = inspect(conn).get_foreign_keys("leads")
            constrained = {tuple(fk.get("constrained_columns") or []) for fk in fks}
            for fk_name, col, ref_table, ref_col in LEAD_FOREIGN_KEYS:
                if (col,) not in constrained:
                    conn.execute(
                        text(
                            f"ALTER TABLE leads ADD CONSTRAINT {fk_name} FOREIGN KEY ({col}) "
                            f"REFERENCES {ref_table} ({ref_col})"
                        )
                    )
                    applied.append(f"fk:{fk_name}")

    # 2. Record migration marker (informational).
    from database import SessionLocal
    db = SessionLocal()
    try:
        cfg = db.query(models.CRMConfig).filter(models.CRMConfig.key == MIGRATION_KEY).first()
        stamp = datetime.now(timezone.utc).isoformat()
        if not cfg:
            db.add(models.CRMConfig(
                key=MIGRATION_KEY,
                value=stamp,
                category="schema",
                description="Hospital marketing analytics & lead pipeline schema (additive, non-destructive)",
            ))
            db.commit()
    finally:
        db.close()

    if applied:
        logger.info("Hospital marketing migration applied: %s", ", ".join(applied))
    return applied


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    from database import engine
    changes = run_migrations(engine)
    print("Applied changes:", changes or "none (schema already up to date)")
