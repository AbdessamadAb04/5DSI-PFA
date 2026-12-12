"""Version the confirmed mapping contract.

Mapping configs written before the versioned catalog are flat and keep their stored JSON
untouched; they are marked version 0 and read through the compatibility adapter. New
confirmations store ``entity.attribute`` targets under version 1.

Revision ID: 0007_mapping_schema_version
Revises: 0006_import_workflow_state
"""

from alembic import op
import sqlalchemy as sa

revision = "0007_mapping_schema_version"
down_revision = "0006_import_workflow_state"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table("mapping_configs"):
        return
    existing = {column["name"] for column in inspector.get_columns("mapping_configs")}
    if "schema_version" not in existing:
        op.add_column(
            "mapping_configs",
            sa.Column(
                "schema_version",
                sa.Integer(),
                nullable=False,
                server_default="0",
            ),
        )
    # Existing rows are legacy by definition; the server default already backfills them.
    op.execute("UPDATE mapping_configs SET schema_version = 0 WHERE schema_version IS NULL")


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table("mapping_configs"):
        return
    existing = {column["name"] for column in inspector.get_columns("mapping_configs")}
    if "schema_version" in existing:
        op.drop_column("mapping_configs", "schema_version")
