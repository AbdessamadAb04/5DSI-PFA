"""Schema-versioned mapping/validation contract through the API and the load boundary."""

import json
from datetime import date
from decimal import Decimal
from io import BytesIO
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from openpyxl import Workbook
from sqlalchemy import text

from app.core.database import Base, SessionLocal, engine
from app.main import app
from app.modules import Customer, MappingConfig, Order, OrderItem, Product

SCHEMA_V1 = 1

CSV = """customer_id,joined,name,email,order_id,order_date,total_amount,sku,product_name,category,unit_price,item_price,quantity
C1,2024-01-01,Ada Lovelace,ada@example.com,O1,2024-02-01,100.50,SKU1,Widget,Hardware,50.25,45.00,2
C1,2024-01-01,Ada Lovelace,ada@example.com,O2,2024-02-02,80.25,SKU2,Gadget,Hardware,80.25,70.00,1
"""

SCOPED_MAPPING = {
    "customer_id": "customer.external_id",
    "joined": "customer.registration_date",
    "name": "customer.name",
    "email": "customer.email",
    "order_id": "order.external_id",
    "order_date": "order.order_date",
    "total_amount": "order.total_amount",
    "sku": "product.external_id",
    "product_name": "product.name",
    "category": "product.category",
    "unit_price": "product.unit_price",
    "item_price": "order_item.unit_price",
    "quantity": "order_item.quantity",
}

LEGACY_MAPPING = {
    "customer_id": "customer_external_id",
    "order_id": "order_external_id",
    "order_date": "order_date",
    "total_amount": "total_amount",
    "sku": "product_external_id",
    "quantity": "quantity",
    "unit_price": "unit_price",
}


@pytest.fixture
def storage(tmp_path, monkeypatch):
    settings = SimpleNamespace(
        storage_root=str(tmp_path),
        max_upload_bytes=25 * 1024 * 1024,
        allowed_upload_extensions=".csv,.xlsx",
        allowed_upload_mime_types=(
            "text/csv,application/vnd.openxmlformats-officedocument."
            "spreadsheetml.sheet,application/octet-stream"
        ),
        etl_run_lock_ttl_seconds=3600,
    )
    monkeypatch.setattr("app.core.config.get_settings", lambda: settings)
    monkeypatch.setattr("app.etl.extract.get_settings", lambda: settings)
    monkeypatch.setattr("app.etl.transform.get_settings", lambda: settings)
    monkeypatch.setattr(
        "app.modules.data_ingestion.file_management.service.get_settings", lambda: settings
    )
    return settings


@pytest.fixture
def client(storage):
    # Drop pooled connections first so no leftover transaction holds table locks.
    engine.dispose()
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    return TestClient(app)


def _auth(client: TestClient):
    email = "scoped@example.com"
    client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "secure-password", "name": "Scoped"},
    )
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "secure-password"},
    )
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    workspace_id = client.get("/api/v1/workspaces", headers=headers).json()[0]["id"]
    return headers, workspace_id


def _upload(client, headers, workspace_id, content=CSV, filename="sales.csv"):
    return client.post(
        "/api/v1/imports",
        params={"workspace_id": workspace_id},
        headers=headers,
        files={"file": (filename, content, "text/csv")},
    )


def _await_mapping(client, headers, workspace_id, import_id):
    response = client.post(
        f"/api/v1/imports/{import_id}/run",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert response.status_code == 200
    assert response.json()["state"] == "AWAITING_MAPPING"


def _confirm(client, headers, workspace_id, import_id, mapping, *, version, sheets=None):
    payload = {"mappings": mapping}
    if sheets is not None:
        payload["sheet_mappings"] = sheets
    if version is not None:
        payload["schema_version"] = version
    return client.put(
        f"/api/v1/imports/{import_id}/mapping",
        params={"workspace_id": workspace_id},
        headers=headers,
        json=payload,
    )


def _validate(client, headers, workspace_id, import_id):
    return client.post(
        f"/api/v1/imports/{import_id}/validate",
        params={"workspace_id": workspace_id},
        headers=headers,
    )


def _canonical(workspace_id):
    with SessionLocal() as db:
        return {
            "customers": db.query(Customer).filter(Customer.workspace_id == workspace_id).count(),
            "orders": db.query(Order).filter(Order.workspace_id == workspace_id).count(),
            "products": db.query(Product).filter(Product.workspace_id == workspace_id).count(),
            "order_items": db.query(OrderItem)
            .filter(OrderItem.workspace_id == workspace_id)
            .count(),
        }


def test_canonical_schema_endpoint_returns_the_versioned_catalog(client: TestClient) -> None:
    unauthenticated = client.get("/api/v1/canonical-schema")
    assert unauthenticated.status_code in (401, 403)

    headers, workspace_id = _auth(client)
    response = client.get("/api/v1/canonical-schema", headers=headers)

    assert response.status_code == 200
    body = response.json()
    assert body["version"] == SCHEMA_V1
    assert set(body["entities"]) == {"customer", "order", "product", "order_item"}
    assert body["legacy_ambiguous_targets"]["unit_price"] == [
        "product.unit_price",
        "order_item.unit_price",
    ]


def test_scoped_mapping_is_stored_with_its_version(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    import_id = _upload(client, headers, workspace_id).json()["id"]
    _await_mapping(client, headers, workspace_id, import_id)

    confirmed = _confirm(
        client, headers, workspace_id, import_id, SCOPED_MAPPING, version=SCHEMA_V1
    )
    assert confirmed.status_code == 200
    body = confirmed.json()
    assert body["schema_version"] == SCHEMA_V1
    assert body["requires_review"] is False
    assert body["mapping_fingerprint"]
    assert body["scoped_mapping"] == SCOPED_MAPPING

    mapping = client.get(
        f"/api/v1/imports/{import_id}/mapping",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).json()
    assert mapping["schema_version"] == SCHEMA_V1
    assert mapping["compatibility"]["legacy"] is False
    assert mapping["scoped_suggestions"]["order_id"]["target"] == "order.external_id"

    with SessionLocal() as db:
        config = (
            db.query(MappingConfig)
            .filter(MappingConfig.import_batch_id == import_id, MappingConfig.confirmed.is_(True))
            .one()
        )
        assert config.schema_version == SCHEMA_V1
        assert config.mapping == SCOPED_MAPPING


def test_unsupported_schema_version_is_rejected_with_409(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    import_id = _upload(client, headers, workspace_id).json()["id"]
    _await_mapping(client, headers, workspace_id, import_id)

    response = _confirm(client, headers, workspace_id, import_id, SCOPED_MAPPING, version=99)

    assert response.status_code == 409
    detail = response.json()["detail"]
    assert detail["schema_version"] == SCHEMA_V1
    assert detail["requested_schema_version"] == 99


def test_invalid_scoped_targets_are_rejected_with_422(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    import_id = _upload(client, headers, workspace_id).json()["id"]
    _await_mapping(client, headers, workspace_id, import_id)

    legacy_target = _confirm(
        client, headers, workspace_id, import_id, {"customer_id": "customer_external_id"}, version=1
    )
    assert legacy_target.status_code == 422
    assert "unknown canonical field" in legacy_target.json()["detail"]

    derived_target = _confirm(
        client, headers, workspace_id, import_id, {"quantity": "order_item.line_total"}, version=1
    )
    assert derived_target.status_code == 422
    assert "order_item.line_total" in derived_target.json()["detail"]


def test_scoped_mapping_persists_scoped_fields(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    import_id = _upload(client, headers, workspace_id).json()["id"]
    _await_mapping(client, headers, workspace_id, import_id)

    assert _confirm(
        client, headers, workspace_id, import_id, SCOPED_MAPPING, version=SCHEMA_V1
    ).status_code == 200
    validation = _validate(client, headers, workspace_id, import_id)
    assert validation.status_code == 200, validation.json()
    assert validation.json()["schema_version"] == SCHEMA_V1
    assert validation.json()["mapping_fingerprint"]
    assert client.post(
        f"/api/v1/imports/{import_id}/quality",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 200

    persisted = client.post(
        f"/api/v1/imports/{import_id}/clean",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert persisted.status_code == 200, persisted.json()
    assert persisted.json()["persisted"] == {
        "customers": 1,
        "orders": 2,
        "products": 2,
        "order_items": 2,
    }

    with SessionLocal() as db:
        customer = db.query(Customer).filter(Customer.workspace_id == workspace_id).one()
        assert customer.name == "Ada Lovelace"
        assert customer.registration_date == date(2024, 1, 1)
        products = {
            product.external_id: product
            for product in db.query(Product).filter(Product.workspace_id == workspace_id)
        }
        assert products["SKU1"].name == "Widget"
        assert products["SKU1"].unit_price == Decimal("50.25")
        assert products["SKU2"].name == "Gadget"
        items = {
            (item.order_id, item.product_id): item
            for item in db.query(OrderItem).filter(OrderItem.workspace_id == workspace_id)
        }
        # product.unit_price and order_item.unit_price stay distinct.
        widget = next(item for item in items.values() if item.product_id == products["SKU1"].id)
        assert widget.unit_price == Decimal("45.00")
        assert widget.line_total == Decimal("90.00")


def test_conditional_product_identity_is_required(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    import_id = _upload(client, headers, workspace_id).json()["id"]
    _await_mapping(client, headers, workspace_id, import_id)

    mapping = {
        "customer_id": "customer.external_id",
        "order_id": "order.external_id",
        "order_date": "order.order_date",
        "quantity": "order_item.quantity",
    }
    assert _confirm(
        client, headers, workspace_id, import_id, mapping, version=SCHEMA_V1
    ).status_code == 200

    validation = _validate(client, headers, workspace_id, import_id)
    assert validation.status_code == 422
    issues = validation.json()["detail"]
    assert any(
        issue["code"] == "CONDITIONAL_TARGET_MISSING"
        and issue["field"] == "product.external_id"
        and issue["severity"] == "BLOCKER"
        for issue in issues
    )


def test_fractional_quantity_is_blocked_for_the_scoped_contract(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    content = (
        "customer_id,order_id,order_date,total_amount,sku,quantity\n"
        "C1,O1,2024-02-01,10,SKU1,1.5\n"
    )
    import_id = _upload(client, headers, workspace_id, content=content).json()["id"]
    _await_mapping(client, headers, workspace_id, import_id)

    mapping = {
        "customer_id": "customer.external_id",
        "order_id": "order.external_id",
        "order_date": "order.order_date",
        "total_amount": "order.total_amount",
        "sku": "product.external_id",
        "quantity": "order_item.quantity",
    }
    assert _confirm(
        client, headers, workspace_id, import_id, mapping, version=SCHEMA_V1
    ).status_code == 200

    validation = _validate(client, headers, workspace_id, import_id)
    assert validation.status_code == 422
    assert any(
        issue["code"] == "INVALID_INTEGER_VALUE" and issue["field"] == "order_item.quantity"
        for issue in validation.json()["detail"]
    )


def _multi_sheet_workbook(order_customer_column: str | None) -> bytes:
    workbook = Workbook()
    customers = workbook.active
    customers.title = "Customers"
    customers.append(["cid", "name"])
    customers.append(["C1", "Ada"])
    customers.append(["C2", "Grace"])

    orders = workbook.create_sheet("Orders")
    header = ["oid", "date", "amount"]
    row_one = ["O1", "2024-02-01", 10]
    row_two = ["O2", "2024-02-02", 20]
    if order_customer_column:
        header.insert(1, order_customer_column)
        row_one.insert(1, "C1")
        row_two.insert(1, "C2")
    orders.append(header)
    orders.append(row_one)
    orders.append(row_two)

    buffer = BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def _upload_workbook(client, headers, workspace_id, content):
    return client.post(
        "/api/v1/imports",
        params={"workspace_id": workspace_id},
        headers=headers,
        files={
            "file": (
                "workbook.xlsx",
                content,
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
    )


MULTI_SHEET_CUSTOMERS = {
    "cid": "customer.external_id",
    "name": "customer.name",
}


def test_multi_sheet_orders_must_map_their_own_customer_key(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    import_id = _upload_workbook(
        client, headers, workspace_id, _multi_sheet_workbook(None)
    ).json()["id"]
    _await_mapping(client, headers, workspace_id, import_id)

    sheets = {
        "Customers": MULTI_SHEET_CUSTOMERS,
        "Orders": {
            "oid": "order.external_id",
            "date": "order.order_date",
            "amount": "order.total_amount",
        },
    }
    assert _confirm(
        client, headers, workspace_id, import_id, {}, version=SCHEMA_V1, sheets=sheets
    ).status_code == 200

    missing_key = _validate(client, headers, workspace_id, import_id)
    assert missing_key.status_code == 422
    assert any(
        issue["code"] == "ORPHAN_ORDER_CUSTOMER" for issue in missing_key.json()["detail"]
    )

    import_id = _upload_workbook(
        client, headers, workspace_id, _multi_sheet_workbook("customer_ref")
    ).json()["id"]
    _await_mapping(client, headers, workspace_id, import_id)
    sheets["Orders"]["customer_ref"] = "order.customer_external_id"
    assert _confirm(
        client, headers, workspace_id, import_id, {}, version=SCHEMA_V1, sheets=sheets
    ).status_code == 200
    assert _validate(client, headers, workspace_id, import_id).status_code == 200
    assert client.post(
        f"/api/v1/imports/{import_id}/quality",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 200

    persisted = client.post(
        f"/api/v1/imports/{import_id}/clean",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert persisted.status_code == 200, persisted.json()
    assert persisted.json()["persisted"]["customers"] == 2
    assert persisted.json()["persisted"]["orders"] == 2
    assert _canonical(workspace_id)["order_items"] == 0


def test_legacy_mapping_still_confirms_as_version_zero(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    import_id = _upload(client, headers, workspace_id).json()["id"]
    _await_mapping(client, headers, workspace_id, import_id)

    confirmed = _confirm(client, headers, workspace_id, import_id, LEGACY_MAPPING, version=None)
    assert confirmed.status_code == 200
    body = confirmed.json()
    assert body["schema_version"] == 0
    # unit_price historically fed both prices: it must be flagged, never guessed.
    assert body["requires_review"] is True
    assert {item["target"] for item in body["ambiguous_targets"]} == {"unit_price"}

    assert _validate(client, headers, workspace_id, import_id).status_code == 200


def test_existing_mapping_rows_keep_their_json_at_version_zero(client: TestClient) -> None:
    """A pre-0007 row (no schema_version supplied) is read as legacy, never rewritten."""
    headers, workspace_id = _auth(client)
    import_id = _upload(client, headers, workspace_id).json()["id"]
    _await_mapping(client, headers, workspace_id, import_id)
    legacy = {"customer_id": "customer_external_id", "unit_price": "unit_price"}

    with SessionLocal() as db:
        db.execute(
            text(
                "INSERT INTO mapping_configs (id, import_batch_id, mapping, confirmed, created_at) "
                "VALUES (:id, :batch, CAST(:mapping AS JSON), true, now())"
            ),
            {
                "id": "legacy-row",
                "batch": import_id,
                "mapping": json.dumps(legacy),
            },
        )
        db.commit()
        stored = db.execute(
            text(
                "SELECT mapping, schema_version FROM mapping_configs "
                "WHERE import_batch_id = :batch"
            ),
            {"batch": import_id},
        ).one()

    assert dict(stored[0]) == legacy
    assert stored[1] == 0

    mapping = client.get(
        f"/api/v1/imports/{import_id}/mapping",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).json()
    assert mapping["schema_version"] == 0
    assert mapping["scoped_mapping"]["customer_id"] == "customer.external_id"
    assert mapping["requires_review"] is True


def test_mapping_change_invalidates_scoped_validation_evidence(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    import_id = _upload(client, headers, workspace_id).json()["id"]
    _await_mapping(client, headers, workspace_id, import_id)

    assert _confirm(
        client, headers, workspace_id, import_id, SCOPED_MAPPING, version=SCHEMA_V1
    ).status_code == 200
    assert _validate(client, headers, workspace_id, import_id).status_code == 200

    changed = dict(SCOPED_MAPPING)
    changed["name"] = "customer.email"
    assert _confirm(
        client, headers, workspace_id, import_id, changed, version=SCHEMA_V1
    ).status_code == 200

    stale = client.post(
        f"/api/v1/imports/{import_id}/clean",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert stale.status_code == 409
    assert _canonical(workspace_id) == {
        "customers": 0,
        "orders": 0,
        "products": 0,
        "order_items": 0,
    }



def test_order_total_amount_missing_warns_while_invalid_blocks(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    base_mapping = {
        "customer_id": "customer.external_id",
        "order_id": "order.external_id",
        "order_date": "order.order_date",
        "total_amount": "order.total_amount",
    }

    missing_csv = "customer_id,order_id,order_date,total_amount\nC1,O1,2024-02-01,\n"
    missing_id = _upload(client, headers, workspace_id, content=missing_csv, filename="missing.csv").json()["id"]
    _await_mapping(client, headers, workspace_id, missing_id)
    assert _confirm(client, headers, workspace_id, missing_id, base_mapping, version=SCHEMA_V1).status_code == 200
    missing_val = _validate(client, headers, workspace_id, missing_id)
    assert missing_val.status_code == 200
    assert missing_val.json()["valid"] is True
    assert any(
        issue["code"] == "NULL_VALUES"
        and issue["field"] == "order.total_amount"
        and issue["severity"] == "WARNING"
        for issue in missing_val.json()["issues"]
    )

    invalid_csv = "customer_id,order_id,order_date,total_amount\nC1,O2,2024-02-02,not-a-number\n"
    invalid_id = _upload(client, headers, workspace_id, content=invalid_csv, filename="invalid.csv").json()["id"]
    _await_mapping(client, headers, workspace_id, invalid_id)
    assert _confirm(client, headers, workspace_id, invalid_id, base_mapping, version=SCHEMA_V1).status_code == 200
    invalid_val = _validate(client, headers, workspace_id, invalid_id)
    assert invalid_val.status_code == 422
    assert any(
        issue["code"] == "INVALID_TYPE_VALUE"
        and issue["field"] == "order.total_amount"
        and issue["severity"] == "BLOCKER"
        for issue in invalid_val.json()["detail"]
    )


def test_product_sku_satisfies_conditional_product_identity_and_loads_items(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    csv = (
        "customer_id,order_id,order_date,total_amount,sku,quantity,item_price\n"
        "C1,O1,2024-02-01,90.00,SKU-ONLY-1,2,45.00\n"
    )
    import_id = _upload(client, headers, workspace_id, content=csv, filename="sku.csv").json()["id"]
    _await_mapping(client, headers, workspace_id, import_id)
    mapping = {
        "customer_id": "customer.external_id",
        "order_id": "order.external_id",
        "order_date": "order.order_date",
        "total_amount": "order.total_amount",
        "sku": "product.sku",
        "quantity": "order_item.quantity",
        "item_price": "order_item.unit_price",
    }
    assert _confirm(client, headers, workspace_id, import_id, mapping, version=SCHEMA_V1).status_code == 200
    assert _validate(client, headers, workspace_id, import_id).status_code == 200
    assert client.post(
        f"/api/v1/imports/{import_id}/quality",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 200
    clean = client.post(
        f"/api/v1/imports/{import_id}/clean",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert clean.status_code == 200, clean.json()
    assert clean.json()["persisted"] == {
        "customers": 1,
        "orders": 1,
        "products": 1,
        "order_items": 1,
    }


def test_orders_first_multisheet_preserves_customer_attributes_and_warns_missing_ref(client: TestClient) -> None:
    workbook = Workbook()
    orders = workbook.active
    orders.title = "Orders"
    orders.append(["oid", "customer_ref", "date", "amount"])
    orders.append(["O1", "C1", "2024-02-01", 10])
    orders.append(["O2", "C_MISSING", "2024-02-02", 20])

    customers = workbook.create_sheet("Customers")
    customers.append(["cid", "name", "joined"])
    customers.append(["C1", "Ada Lovelace", "2024-01-01"])

    buffer = BytesIO()
    workbook.save(buffer)

    headers, workspace_id = _auth(client)
    import_id = _upload_workbook(client, headers, workspace_id, buffer.getvalue()).json()["id"]
    _await_mapping(client, headers, workspace_id, import_id)
    sheets = {
        "Orders": {
            "oid": "order.external_id",
            "customer_ref": "order.customer_external_id",
            "date": "order.order_date",
            "amount": "order.total_amount",
        },
        "Customers": {
            "cid": "customer.external_id",
            "name": "customer.name",
            "joined": "customer.registration_date",
        },
    }
    assert _confirm(client, headers, workspace_id, import_id, {}, version=SCHEMA_V1, sheets=sheets).status_code == 200
    validation = _validate(client, headers, workspace_id, import_id)
    assert validation.status_code == 200, validation.json()
    assert any(
        issue["code"] == "CUSTOMER_REFERENCE_NOT_FOUND"
        and issue["category"] == "consistency"
        and issue["severity"] == "WARNING"
        and issue["count"] == 1
        for issue in validation.json()["issues"]
    )

    assert client.post(
        f"/api/v1/imports/{import_id}/quality",
        params={"workspace_id": workspace_id},
        headers=headers,
    ).status_code == 200
    clean = client.post(
        f"/api/v1/imports/{import_id}/clean",
        params={"workspace_id": workspace_id},
        headers=headers,
    )
    assert clean.status_code == 200, clean.json()

    with SessionLocal() as db:
        ada = db.query(Customer).filter(
            Customer.workspace_id == workspace_id,
            Customer.external_id == "C1",
        ).one()
        assert ada.name == "Ada Lovelace"
        assert ada.registration_date == date(2024, 1, 1)


def test_scoped_mapping_and_validation_enforce_workspace_authorization(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    import_id = _upload(client, headers, workspace_id).json()["id"]
    _await_mapping(client, headers, workspace_id, import_id)

    other_email = "other-scoped@example.com"
    client.post(
        "/api/v1/auth/register",
        json={"email": other_email, "password": "secure-password", "name": "Other"},
    )
    other_login = client.post(
        "/api/v1/auth/login",
        json={"email": other_email, "password": "secure-password"},
    )
    other_headers = {"Authorization": f"Bearer {other_login.json()['access_token']}"}
    other_workspace = client.get("/api/v1/workspaces", headers=other_headers).json()[0]["id"]

    assert client.get(
        f"/api/v1/workspaces/{workspace_id}/imports/{import_id}/mapping",
        headers=other_headers,
    ).status_code in (403, 404)
    assert client.put(
        f"/api/v1/workspaces/{other_workspace}/imports/{import_id}/mapping",
        headers=other_headers,
        json={"mappings": SCOPED_MAPPING, "schema_version": SCHEMA_V1},
    ).status_code == 404
    assert client.post(
        f"/api/v1/workspaces/{workspace_id}/imports/{import_id}/validate",
        headers=other_headers,
    ).status_code in (403, 404)

def test_duplicate_target_mapping_is_rejected(client: TestClient) -> None:
    headers, workspace_id = _auth(client)
    import_id = _upload(client, headers, workspace_id).json()["id"]
    _await_mapping(client, headers, workspace_id, import_id)

    response = _confirm(
        client,
        headers,
        workspace_id,
        import_id,
        {"customer_id": "customer.external_id", "name": "customer.external_id"},
        version=SCHEMA_V1,
    )

    assert response.status_code == 422
    assert "mapped more than once" in response.json()["detail"]
