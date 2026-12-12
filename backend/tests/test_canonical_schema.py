"""Catalog integrity, versioned projection and scoped suggestion contracts."""

import pytest

from app.etl.canonical import compile_projection, projection_from_prepared
from app.etl.canonical_schema import (
    ATTRIBUTES,
    BY_ID,
    LEGACY_SCHEMA_VERSION,
    MAPPABLE_TARGETS,
    PREPARED_COLUMNS,
    REQUIRED_TARGETS,
    SCHEMA_VERSION,
    catalog_payload,
)
from app.modules.data_ingestion.column_mapping.service import (
    allowed_targets,
    mapping_fingerprint,
    suggest_targets,
    validate_mapping,
)

DERIVED_TARGETS = (
    "order_item.order_external_id",
    "order_item.product_external_id",
    "order_item.line_total",
)


def test_catalog_ids_are_unique_and_references_resolve() -> None:
    ids = [attribute.id for attribute in ATTRIBUTES]
    assert len(ids) == len(set(ids))
    for attribute in ATTRIBUTES:
        assert attribute.prepared_column in PREPARED_COLUMNS
        for reference in attribute.derived_from:
            assert reference in BY_ID, f"{attribute.id} references unknown {reference}"
        assert attribute.id.split(".", 1)[0] in {
            "customer",
            "order",
            "product",
            "order_item",
        }


def test_catalog_represents_required_targets_and_marks_derived_fields() -> None:
    assert set(REQUIRED_TARGETS) == {
        "customer.external_id",
        "order.external_id",
        "order.order_date",
    }
    assert set(REQUIRED_TARGETS) <= set(MAPPABLE_TARGETS)
    for target in DERIVED_TARGETS:
        assert BY_ID[target].mappable is False
        assert target not in MAPPABLE_TARGETS


def test_payload_is_versioned_and_entity_scoped() -> None:
    payload = catalog_payload()
    assert payload["version"] == SCHEMA_VERSION == 1
    assert set(payload["entities"]) == {"customer", "order", "product", "order_item"}
    ids = {
        attribute["id"]
        for attributes in payload["entities"].values()
        for attribute in attributes
    }
    assert {
        "customer.registration_date",
        "order.order_date",
        "product.name",
        "product.unit_price",
        "order_item.unit_price",
    } <= ids
    assert payload["relationship_rules"]


def test_legacy_projection_keeps_prepared_columns_and_flags_unit_price() -> None:
    projection = compile_projection(
        {
            "cid": "customer_external_id",
            "oid": "order_external_id",
            "d": "order_date",
            "q": "quantity",
            "p": "unit_price",
        }
    )

    assert projection.schema_version == LEGACY_SCHEMA_VERSION
    assert projection.scoped == {
        "cid": "customer.external_id",
        "oid": "order.external_id",
        "d": "order.order_date",
        "q": "order_item.quantity",
    }
    # The historical single unit_price column is preserved for version-0 execution.
    assert projection.prepared["p"] == "unit_price"
    assert projection.requires_review is True
    assert projection.ambiguous[0].target == "unit_price"
    assert projection.ambiguous[0].candidates == (
        "product.unit_price",
        "order_item.unit_price",
    )
    assert projection.compatibility_payload()["legacy"] is True


def test_legacy_aliases_are_translated_deterministically() -> None:
    projection = compile_projection(
        {"cid": "customer_id", "oid": "order_id", "pid": "product_id", "n": "name"}
    )

    assert projection.scoped == {
        "cid": "customer.external_id",
        "oid": "order.external_id",
        "pid": "product.external_id",
        "n": "customer.name",
    }
    assert projection.prepared == {
        "cid": "customer_external_id",
        "oid": "order_external_id",
        "pid": "product_external_id",
        "n": "name",
    }
    assert projection.requires_review is False


def test_scoped_projection_separates_product_and_item_prices() -> None:
    projection = compile_projection(
        {
            "cp": "product.unit_price",
            "ip": "order_item.unit_price",
            "nm": "product.name",
            "rd": "customer.registration_date",
            "ock": "order.customer_external_id",
        },
        schema_version=SCHEMA_VERSION,
    )

    assert projection.prepared == {
        "cp": "product_unit_price",
        "ip": "unit_price",
        "nm": "product_name",
        "rd": "registration_date",
        "ock": "order_customer_external_id",
    }
    assert projection.requires_review is False
    assert projection.compatibility_payload()["legacy"] is False


def test_per_sheet_scoped_projection_is_kept_separate() -> None:
    projection = compile_projection(
        {},
        {
            "Customers": {"id": "customer.external_id", "joined": "customer.registration_date"},
            "Orders": {
                "order": "order.external_id",
                "customer": "order.customer_external_id",
                "date": "order.order_date",
            },
        },
        SCHEMA_VERSION,
    )

    assert projection.sheet_prepared["Customers"]["joined"] == "registration_date"
    assert projection.sheet_prepared["Orders"]["customer"] == "order_customer_external_id"
    assert projection.prepared_targets == {
        "customer_external_id",
        "registration_date",
        "order_external_id",
        "order_customer_external_id",
        "order_date",
    }


def test_scoped_projection_rejects_unknown_and_derived_targets() -> None:
    with pytest.raises(ValueError, match="not a mappable"):
        compile_projection({"x": "order_item.line_total"}, schema_version=SCHEMA_VERSION)
    with pytest.raises(ValueError, match="not a mappable"):
        compile_projection({"x": "does.not_exist"}, schema_version=SCHEMA_VERSION)


def test_mapping_validation_respects_the_requested_schema_version() -> None:
    columns = {"cid", "oid", "date"}
    validate_mapping({"cid": "customer_external_id"}, columns, allowed_targets(0))
    with pytest.raises(ValueError, match="unknown canonical field"):
        validate_mapping(
            {"cid": "customer_external_id"}, columns, allowed_targets(SCHEMA_VERSION)
        )
    validate_mapping(
        {"cid": "customer.external_id"}, columns, allowed_targets(SCHEMA_VERSION)
    )
    with pytest.raises(ValueError, match="does not exist"):
        validate_mapping({"missing": "customer.external_id"}, columns)


def test_fingerprint_includes_the_schema_version() -> None:
    columns = {"cid", "oid"}
    legacy = mapping_fingerprint({"cid": "customer_external_id"}, columns, None, 0)
    scoped = mapping_fingerprint({"cid": "customer.external_id"}, columns, None, 1)
    repeated = mapping_fingerprint({"cid": "customer.external_id"}, columns, None, 1)

    assert legacy != scoped
    assert repeated == scoped


def test_projection_from_prepared_is_identity() -> None:
    projection = projection_from_prepared(
        {},
        {"Sheet1": {"customer_external_id": "customer_external_id", "quantity": "quantity"}},
    )

    assert projection.prepared_targets == {"customer_external_id", "quantity"}


def test_suggestions_rank_exact_names_and_legacy_aliases() -> None:
    order_date = suggest_targets("order_date", "date")
    assert order_date["target"] == "order.order_date"
    assert order_date["basis"] in {"exact_name", "legacy_alias"}

    customer = suggest_targets("customer_external_id", "string")
    assert customer["target"] == "customer.external_id"


def test_ambiguous_suggestions_are_not_auto_selected() -> None:
    price = suggest_targets("unit_price", "number")
    assert price["target"] is None
    assert price["basis"] == "ambiguous"
    assert {alternative["target"] for alternative in price["alternatives"]} >= {
        "product.unit_price",
        "order_item.unit_price",
    }

    # The established legacy behaviour wins deterministically for a bare "name" column.
    name = suggest_targets("name", "string")
    assert name["target"] == "customer.name"
    assert name["basis"] == "legacy_alias"
    assert "product.name" in {
        alternative["target"] for alternative in name["alternatives"]
    }


def test_suggestions_use_semantic_type_and_sample_evidence() -> None:
    email = suggest_targets("mail", "string", ["ada@example.com"])
    assert email["target"] == "customer.email"
    assert email["basis"] == "semantic_alias"
    assert email["confidence"] > 0.75

    fallback = suggest_targets("mystery", "number")
    assert fallback["target"] == "order.total_amount"
    assert fallback["basis"] == "fallback"

    empty = suggest_targets("mystery", "string")
    assert empty["target"] is None
    assert empty["alternatives"] == []
