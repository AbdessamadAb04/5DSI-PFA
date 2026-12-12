from alembic import op
import sqlalchemy as sa

revision = "0006_import_workflow_state"
down_revision = "0005_preparation_settings"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table("import_workflow_states"):
        op.create_table(
            "import_workflow_states",
            sa.Column("import_batch_id", sa.String(length=36), nullable=False),
            sa.Column("workspace_id", sa.String(length=36), nullable=False),
            sa.Column(
                "workflow_status",
                sa.String(length=20),
                nullable=False,
                server_default="IN_PROGRESS",
            ),
            sa.Column("analysis_run_id", sa.String(length=36), nullable=True),
            sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("completed_etl_execution_id", sa.String(length=36), nullable=True),
            sa.Column("completed_mapping_fingerprint", sa.String(length=64), nullable=True),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.text("CURRENT_TIMESTAMP"),
            ),
            sa.Column(
                "updated_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.text("CURRENT_TIMESTAMP"),
            ),
            sa.ForeignKeyConstraint(
                ["import_batch_id"],
                ["import_batches.id"],
                ondelete="CASCADE",
            ),
            sa.ForeignKeyConstraint(
                ["workspace_id"],
                ["workspaces.id"],
                ondelete="CASCADE",
            ),
            sa.ForeignKeyConstraint(
                ["analysis_run_id"],
                ["analysis_runs.id"],
                ondelete="SET NULL",
            ),
            sa.PrimaryKeyConstraint("import_batch_id"),
        )
        op.create_index(
            "ix_import_workflow_states_workspace_id",
            "import_workflow_states",
            ["workspace_id"],
        )
        op.create_index(
            "ix_import_workflow_states_analysis_run_id",
            "import_workflow_states",
            ["analysis_run_id"],
        )

    op.execute(
        """
        INSERT INTO import_workflow_states
            (import_batch_id, workspace_id, workflow_status, created_at, updated_at)
        SELECT id, workspace_id, 'IN_PROGRESS', created_at, updated_at
        FROM import_batches
        ON CONFLICT (import_batch_id) DO NOTHING
        """
    )


def downgrade() -> None:
    if sa.inspect(op.get_bind()).has_table("import_workflow_states"):
        op.drop_table("import_workflow_states")
