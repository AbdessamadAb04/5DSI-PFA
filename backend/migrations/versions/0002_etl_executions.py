from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0002_etl_executions"
down_revision = "0001_initial_schema"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table("etl_executions"):
        op.create_table(
            "etl_executions",
            sa.Column("id", sa.String(length=36), nullable=False),
            sa.Column("import_batch_id", sa.String(length=36), nullable=False),
            sa.Column("workspace_id", sa.String(length=36), nullable=False),
            sa.Column("state", sa.String(length=40), nullable=False),
            sa.Column("current_stage", sa.String(length=40), nullable=True),
            sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("error_text", sa.Text(), nullable=True),
            sa.Column("stages", postgresql.JSONB(), nullable=False),
            sa.Column("artifacts", postgresql.JSONB(), nullable=False),
            sa.Column("reports", postgresql.JSONB(), nullable=False),
            sa.ForeignKeyConstraint(["import_batch_id"], ["import_batches.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["workspace_id"], ["workspaces.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_etl_executions_import_batch_id", "etl_executions", ["import_batch_id"])
        op.create_index("ix_etl_executions_workspace_id", "etl_executions", ["workspace_id"])
        op.create_index("ix_etl_executions_state", "etl_executions", ["state"])
    constraints = inspector.get_unique_constraints("order_items")
    if not any(item.get("name") == "uq_order_item_order_product" for item in constraints):
        op.create_unique_constraint(
            "uq_order_item_order_product",
            "order_items",
            ["order_id", "product_id"],
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if any(
        item.get("name") == "uq_order_item_order_product"
        for item in inspector.get_unique_constraints("order_items")
    ):
        op.drop_constraint("uq_order_item_order_product", "order_items", type_="unique")
    if inspector.has_table("etl_executions"):
        op.drop_table("etl_executions")
