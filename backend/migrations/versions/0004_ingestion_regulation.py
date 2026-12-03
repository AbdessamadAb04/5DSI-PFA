from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0004_ingestion_regulation"
down_revision = "0003_stabilization_metadata"
branch_labels = None
depends_on = None


def _columns(table: str) -> dict[str, dict]:
    return {column["name"]: column for column in sa.inspect(op.get_bind()).get_columns(table)}


def upgrade() -> None:
    mapping_columns = _columns("mapping_configs")
    if "sheet_mappings" not in mapping_columns:
        op.add_column(
            "mapping_configs",
            sa.Column(
                "sheet_mappings",
                postgresql.JSONB(),
                nullable=True,
                server_default=sa.text("'{}'::jsonb"),
            ),
        )
    op.execute(
        "ALTER TABLE mapping_configs ALTER COLUMN sheet_mappings SET DEFAULT '{}'::jsonb"
    )
    op.execute(
        "UPDATE mapping_configs SET sheet_mappings = '{}'::jsonb WHERE sheet_mappings IS NULL"
    )

    execution_columns = _columns("etl_executions")
    id_column = execution_columns.get("id")
    if id_column is not None and not isinstance(id_column["type"], postgresql.UUID):
        op.execute("ALTER TABLE etl_executions ALTER COLUMN id TYPE UUID USING id::uuid")


def downgrade() -> None:
    execution_columns = _columns("etl_executions")
    id_column = execution_columns.get("id")
    if id_column is not None and isinstance(id_column["type"], postgresql.UUID):
        op.execute("ALTER TABLE etl_executions ALTER COLUMN id TYPE VARCHAR(36) USING id::text")

    if "sheet_mappings" in _columns("mapping_configs"):
        op.drop_column("mapping_configs", "sheet_mappings")
