from pathlib import Path
from uuid import uuid4

import pytest
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.etl.pipeline import mapping_fingerprint
from app.modules import Customer, ETLExecution, ImportBatch, MappingConfig, Order, OrderItem, Product, SourceFile, Workspace
from app.modules.canonical_data.services.persistence_service import persist_canonical

MAPPING = {
    "customer_id": "customer_external_id",
    "order_id": "order_external_id",
    "order_date": "order_date",
    "total_amount": "total_amount",
    "sku": "product_external_id",
    "quantity": "quantity",
    "unit_price": "unit_price",
}

CLEAN_CSV = """customer_id,order_id,order_date,total_amount,sku,quantity,unit_price
C1,O1,2024-01-05,100.50,SKU1,2,50.25
C1,O2,2024-02-06,80.25,SKU2,1,80.25
"""

BROKEN_CSV = """customer_id,order_id,order_date,total_amount,sku,quantity,unit_price
C3,O3,not-a-date,10.00,SKU3,1,10.00
"""


@pytest.fixture
def db() -> Session:
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


def _workspace(db: Session) -> Workspace:
    workspace = Workspace(id=str(uuid4()), name="Load test")
    db.add(workspace)
    db.commit()
    return workspace


def _batch(db: Session, workspace: Workspace, tmp_path: Path, content: str) -> ImportBatch:
    import_id = str(uuid4())
    path = tmp_path / f"{import_id}.csv"
    path.write_text(content, encoding="utf-8")
    batch = ImportBatch(id=import_id, workspace_id=workspace.id, name=path.name)
    db.add(batch)
    db.flush()
    db.add(
        SourceFile(
            import_batch_id=import_id,
            original_name=path.name,
            stored_path=str(path),
            mime_type="text/csv",
            size_bytes=path.stat().st_size,
        )
    )
    db.add(MappingConfig(import_batch_id=import_id, mapping=MAPPING, confirmed=True))
    db.flush()
    columns = content.splitlines()[0].split(",")
    fingerprint = mapping_fingerprint(MAPPING, columns)
    db.add(
        ETLExecution(
            import_batch_id=import_id,
            workspace_id=workspace.id,
            state="VALIDATING",
            stages={},
            artifacts={},
            reports={
                "validation": {
                    "valid": True,
                    "issues": [],
                    "mapping_fingerprint": fingerprint,
                    "attempt": 0,
                },
                "quality": {
                    "score": 100,
                    "completeness": 100,
                    "uniqueness": 100,
                    "validity": 100,
                    "consistency": 100,
                    "issues": [],
                    "mapping_fingerprint": fingerprint,
                    "attempt": 0,
                },
            },
        )
    )
    db.commit()
    return batch


@pytest.fixture
def storage(tmp_path: Path, monkeypatch):
    settings = type("Settings", (), {"storage_root": str(tmp_path)})
    monkeypatch.setattr("app.etl.extract.get_settings", lambda: settings)
    monkeypatch.setattr("app.etl.transform.get_settings", lambda: settings)


def test_load_is_idempotent_and_isolated(db: Session, tmp_path: Path, storage) -> None:
    workspace = _workspace(db)
    batch = _batch(db, workspace, tmp_path, CLEAN_CSV)

    first = persist_canonical(db, batch, workspace.id)
    second = persist_canonical(db, batch, workspace.id)

    assert first == {"customers": 1, "orders": 2, "order_items": 2, "products": 2}
    assert second == first
    assert db.query(OrderItem).join(Order).filter(Order.workspace_id == workspace.id).count() == 2
    assert db.query(Customer).filter(Customer.workspace_id == workspace.id).count() == 1

    other = _workspace(db)
    with pytest.raises(ValueError, match="does not belong to the workspace"):
        persist_canonical(db, batch, other.id)


def test_failed_load_rolls_back_canonical_rows(db: Session, tmp_path: Path, storage) -> None:
    workspace = _workspace(db)
    batch = _batch(db, workspace, tmp_path, BROKEN_CSV)

    with pytest.raises(ValueError, match="Order date"):
        persist_canonical(db, batch, workspace.id)

    assert db.query(Customer).filter(Customer.workspace_id == workspace.id).count() == 0
    assert db.query(Order).filter(Order.workspace_id == workspace.id).count() == 0
    assert db.query(Product).filter(Product.workspace_id == workspace.id).count() == 0
    assert db.query(OrderItem).filter(OrderItem.workspace_id == workspace.id).count() == 0
