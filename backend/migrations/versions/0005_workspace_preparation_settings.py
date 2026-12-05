from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0005_workspace_preparation_settings"
down_revision = "0004_ingestion_regulation"
branch_labels = None
depends_on = None


def _columns(table: str) -> set[str]:
    return {column["name"] for column in sa.inspect(op.get_bind()).get_columns(table)}


def upgrade() -> None:
    if "preparation_settings" not in _columns("workspaces"):
        op.add_column(
            "workspaces",
            sa.Column(
                "preparation_settings",
                postgresql.JSONB(),
                nullable=True,
                server_default=sa.text("'{}'::jsonb"),
            ),
        )


def downgrade() -> None:
    if "preparation_settings" in _columns("workspaces"):
        op.drop_column("workspaces", "preparation_settings")
