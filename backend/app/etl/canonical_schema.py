"""Versioned logical ingestion schema (the mapping/validation contract).

The SQLAlchemy models remain authoritative for physical persistence. This module is the
authoritative *logical* contract used by the mapping API, suggestions, validation and the
preparation/load boundary: which source attributes a user may map, what type they carry,
whether they are required, and how a mapped target is projected into the prepared dataset.

Target IDs are stable and scoped: ``entity.attribute`` (for example ``order.order_date``).
``mappable=False`` marks a derived/system-filled target that the mapping UI must not offer.

Leaf module: it imports nothing from the application so ``app.etl.canonical``,
``app.etl.transform`` and ``app.modules.*`` can all depend on it without import cycles.
"""

from dataclasses import dataclass
from typing import Any, Literal

SCHEMA_VERSION = 1
LEGACY_SCHEMA_VERSION = 0

AttributeType = Literal["text", "date", "decimal", "integer"]

# Accepted source date formats, canonical (ISO) first. Day-first only: no MM/DD/YYYY.
DATE_FORMATS = ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y")

# ---------------------------------------------------------------------------
# Version-0 (legacy) flat contract. Kept verbatim for existing imports.
# ---------------------------------------------------------------------------

LEGACY_FIELDS: dict[str, list[str]] = {
    "customer": [
        "customer_id",
        "customer_external_id",
        "name",
        "email",
        "phone",
        "registration_date",
    ],
    "order": [
        "order_id",
        "order_external_id",
        "customer_external_id",
        "order_date",
        "total_amount",
        "status",
    ],
    "product": ["product_id", "product_external_id", "sku", "name", "category", "unit_price"],
    "order_item": ["quantity"],
}

LEGACY_ALLOWED_TARGETS: frozenset[str] = frozenset(
    target for targets in LEGACY_FIELDS.values() for target in targets
)
LEGACY_REQUIRED_TARGETS: frozenset[str] = frozenset(
    {"customer_external_id", "order_external_id", "order_date"}
)
LEGACY_DATE_TARGETS: frozenset[str] = frozenset({"order_date", "registration_date"})
LEGACY_NUMERIC_TARGETS: frozenset[str] = frozenset({"total_amount", "quantity", "unit_price"})

# ---------------------------------------------------------------------------
# Version-1 catalog
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class Attribute:
    """One mappable (or derived) logical attribute of the ingestion schema."""

    id: str
    type: AttributeType
    required: bool
    role: str
    mappable: bool
    prepared_column: str
    default: Any = None
    required_when: str | None = None
    derived_from: tuple[str, ...] = ()
    description: str = ""

    @property
    def entity(self) -> str:
        return self.id.split(".", 1)[0]

    @property
    def attribute(self) -> str:
        return self.id.split(".", 1)[1]

    def to_payload(self) -> dict[str, Any]:
        """Public shape returned by ``GET /canonical-schema`` (static metadata only)."""
        payload: dict[str, Any] = {
            "id": self.id,
            "entity": self.entity,
            "attribute": self.attribute,
            "type": self.type,
            "required": self.required,
            "role": self.role,
            "mappable": self.mappable,
            "default": self.default,
        }
        if self.required_when:
            payload["required_when"] = self.required_when
        if self.derived_from:
            payload["derived_from"] = list(self.derived_from)
        if self.description:
            payload["description"] = self.description
        return payload


CUSTOMER_KEY = "customer_external_id"
ORDER_KEY = "order_external_id"
ORDER_CUSTOMER_KEY = "order_customer_external_id"
ORDER_DATE = "order_date"
TOTAL_AMOUNT = "total_amount"
QUANTITY = "quantity"
UNIT_PRICE = "unit_price"
PRODUCT_UNIT_PRICE = "product_unit_price"
PRODUCT_NAME = "product_name"
LINE_TOTAL = "line_total"

ATTRIBUTES: tuple[Attribute, ...] = (
    Attribute(
        "customer.external_id",
        "text",
        required=True,
        role="customer_identity",
        mappable=True,
        prepared_column=CUSTOMER_KEY,
        derived_from=(),
        description="Customer identity used as the canonical upsert key.",
    ),
    Attribute(
        "customer.name",
        "text",
        required=False,
        role="customer_descriptor",
        mappable=True,
        prepared_column="name",
    ),
    Attribute(
        "customer.email",
        "text",
        required=False,
        role="customer_descriptor",
        mappable=True,
        prepared_column="email",
    ),
    Attribute(
        "customer.phone",
        "text",
        required=False,
        role="customer_descriptor",
        mappable=True,
        prepared_column="phone",
    ),
    Attribute(
        "customer.registration_date",
        "date",
        required=False,
        role="customer_descriptor",
        mappable=True,
        prepared_column="registration_date",
        description="Persisted to Customer.registration_date.",
    ),
    Attribute(
        "order.external_id",
        "text",
        required=True,
        role="order_identity",
        mappable=True,
        prepared_column=ORDER_KEY,
    ),
    Attribute(
        "order.customer_external_id",
        "text",
        required=False,
        role="order_customer_key",
        mappable=True,
        prepared_column=ORDER_CUSTOMER_KEY,
        required_when=(
            "An order identifier is mapped and no customer identity source exists in the "
            "same sheet; single-sheet files derive it from customer.external_id."
        ),
        description="Order-to-customer relationship key.",
    ),
    Attribute(
        "order.order_date",
        "date",
        required=True,
        role="order_date",
        mappable=True,
        prepared_column=ORDER_DATE,
    ),
    Attribute(
        "order.total_amount",
        "decimal",
        required=False,
        role="order_amount",
        mappable=True,
        prepared_column=TOTAL_AMOUNT,
    ),
    Attribute(
        "order.status",
        "text",
        required=False,
        role="order_descriptor",
        mappable=True,
        prepared_column="status",
    ),
    Attribute(
        "product.external_id",
        "text",
        required=False,
        role="product_identity",
        mappable=True,
        prepared_column="product_external_id",
        required_when=(
            "Any product or order-item attribute is mapped, unless product.sku is "
            "explicitly used as the product identity."
        ),
    ),
    Attribute(
        "product.sku",
        "text",
        required=False,
        role="product_sku",
        mappable=True,
        prepared_column="sku",
    ),
    Attribute(
        "product.name",
        "text",
        required=False,
        role="product_descriptor",
        mappable=True,
        prepared_column=PRODUCT_NAME,
        description="Persisted to Product.name.",
    ),
    Attribute(
        "product.category",
        "text",
        required=False,
        role="product_descriptor",
        mappable=True,
        prepared_column="category",
    ),
    Attribute(
        "product.unit_price",
        "decimal",
        required=False,
        role="product_price",
        mappable=True,
        prepared_column=PRODUCT_UNIT_PRICE,
        description="Product-level price; distinct from order_item.unit_price.",
    ),
    Attribute(
        "order_item.order_external_id",
        "text",
        required=False,
        role="order_item_order_key",
        mappable=False,
        prepared_column=ORDER_KEY,
        derived_from=("order.external_id",),
        description="Filled from the order key on the same source row.",
    ),
    Attribute(
        "order_item.product_external_id",
        "text",
        required=False,
        role="order_item_product_key",
        mappable=False,
        prepared_column="product_external_id",
        derived_from=("product.external_id", "product.sku"),
        description="Filled from the selected product identity on the same source row.",
    ),
    Attribute(
        "order_item.quantity",
        "integer",
        required=False,
        role="order_item_quantity",
        mappable=True,
        prepared_column=QUANTITY,
        default=1,
        description="Item quantity; fractional values are rejected.",
    ),
    Attribute(
        "order_item.unit_price",
        "decimal",
        required=False,
        role="order_item_price",
        mappable=True,
        prepared_column=UNIT_PRICE,
        description="Item-level price; distinct from product.unit_price.",
    ),
    Attribute(
        "order_item.line_total",
        "decimal",
        required=False,
        role="order_item_total",
        mappable=False,
        prepared_column=LINE_TOTAL,
        derived_from=("order_item.quantity", "order_item.unit_price"),
        description="Computed as quantity x item unit price.",
    ),
)

BY_ID: dict[str, Attribute] = {attribute.id: attribute for attribute in ATTRIBUTES}

ENTITIES: tuple[str, ...] = ("customer", "order", "product", "order_item")

# Completeness requirements. ``order.customer_external_id`` is deliberately absent: an
# order's customer key is satisfied by ``customer.external_id`` on the same sheet and is
# enforced by the orphan-order rule instead of a separate "not mapped" blocker.
REQUIRED_TARGETS: tuple[str, ...] = (
    "customer.external_id",
    "order.external_id",
    "order.order_date",
)
MAPPABLE_TARGETS: tuple[str, ...] = tuple(
    attribute.id for attribute in ATTRIBUTES if attribute.mappable
)
DERIVED_TARGETS: tuple[str, ...] = tuple(
    attribute.id for attribute in ATTRIBUTES if not attribute.mappable
)

PRODUCT_IDENTITY_TARGETS: tuple[str, ...] = ("product.external_id", "product.sku")
# Mapping any of these without a product identity makes the product key unusable.
PRODUCT_DEPENDENT_TARGETS: tuple[str, ...] = (
    "product.name",
    "product.category",
    "product.unit_price",
    "product.sku",
    "order_item.quantity",
    "order_item.unit_price",
)

# Legacy (version-0) flat target -> scoped target. Ambiguity is declared separately.
LEGACY_TARGET_ALIASES: dict[str, str] = {
    "customer_id": "customer.external_id",
    "customer_external_id": "customer.external_id",
    "name": "customer.name",
    "email": "customer.email",
    "phone": "customer.phone",
    "registration_date": "customer.registration_date",
    "order_id": "order.external_id",
    "order_external_id": "order.external_id",
    "order_date": "order.order_date",
    "total_amount": "order.total_amount",
    "status": "order.status",
    "product_id": "product.external_id",
    "product_external_id": "product.external_id",
    "sku": "product.sku",
    "category": "product.category",
    "quantity": "order_item.quantity",
}

# Legacy targets that cannot be translated deterministically. Version-0 execution keeps
# its historical dual projection; a version-1 mapping must choose one target explicitly.
LEGACY_AMBIGUOUS_TARGETS: dict[str, tuple[str, ...]] = {
    "unit_price": ("product.unit_price", "order_item.unit_price"),
}

# Version-0 prepared column for each legacy target (alias translation only).
# ``unit_price`` keeps its historical prepared name and is expanded at the load boundary.
LEGACY_PREPARED_COLUMNS: dict[str, str] = {
    target: BY_ID[scoped].prepared_column
    for target, scoped in LEGACY_TARGET_ALIASES.items()
}
LEGACY_PREPARED_COLUMNS["unit_price"] = UNIT_PRICE

# Prepared columns produced by the version-1 projection.
PREPARED_COLUMNS: frozenset[str] = frozenset(
    attribute.prepared_column for attribute in ATTRIBUTES
) | frozenset(LEGACY_PREPARED_COLUMNS.values())

PREPARED_TYPES: dict[str, AttributeType] = {}
for _attribute in ATTRIBUTES:
    PREPARED_TYPES[_attribute.prepared_column] = _attribute.type
PREPARED_TYPES.setdefault(UNIT_PRICE, "decimal")

PREPARED_NUMERIC_COLUMNS: frozenset[str] = frozenset(
    column for column, column_type in PREPARED_TYPES.items() if column_type == "decimal"
) | frozenset({QUANTITY, LINE_TOTAL})
PREPARED_DATE_COLUMNS: frozenset[str] = frozenset(
    column for column, column_type in PREPARED_TYPES.items() if column_type == "date"
)
PREPARED_REQUIRED_COLUMNS: frozenset[str] = frozenset(
    {CUSTOMER_KEY, ORDER_KEY, ORDER_DATE}
)

# Business-key columns in the prepared dataset (unchanged from the legacy contract).
LINE_KEY_CANDIDATES: tuple[str, ...] = ("product_external_id", "sku")


def attribute(target: str) -> Attribute:
    try:
        return BY_ID[target]
    except KeyError as exc:  # pragma: no cover - defensive
        raise ValueError(f"Unknown canonical target '{target}'") from exc


def is_mappable(target: str) -> bool:
    return target in BY_ID and BY_ID[target].mappable


def prepared_column_for(target: str) -> str:
    return attribute(target).prepared_column


def prepared_type(column: str) -> AttributeType:
    return PREPARED_TYPES.get(column, "text")


def catalog_payload() -> dict[str, Any]:
    """Versioned catalog served by ``GET /api/v1/canonical-schema`` (no customer data)."""
    return {
        "version": SCHEMA_VERSION,
        "entities": {
            entity: [
                attribute.to_payload()
                for attribute in ATTRIBUTES
                if attribute.entity == entity
            ]
            for entity in ENTITIES
        },
        "relationship_rules": [
            "A source column maps to at most one explicit target.",
            (
                "In a single sheet containing customer and order rows, the customer "
                "identity also supplies the order-to-customer key."
            ),
            (
                "In a multi-sheet workbook the order sheet must map its own "
                "order.customer_external_id; customer identities are not copied into "
                "order rows."
            ),
            (
                "order_item.order_external_id derives from the order key on the same "
                "source row."
            ),
            (
                "product.unit_price and order_item.unit_price are distinct targets; a "
                "version-1 mapping never fills both implicitly."
            ),
        ],
        "legacy_aliases": dict(LEGACY_TARGET_ALIASES),
        "legacy_ambiguous_targets": dict(LEGACY_AMBIGUOUS_TARGETS),
    }
