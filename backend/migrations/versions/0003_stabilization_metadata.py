from alembic import op
import sqlalchemy as sa

revision = "0003_stabilization_metadata"
down_revision = "0002_etl_executions"
branch_labels = None
depends_on = None


def _columns(table: str) -> set[str]:
    return {column["name"] for column in sa.inspect(op.get_bind()).get_columns(table)}


def upgrade() -> None:
    execution_columns = _columns("etl_executions")
    if "run_owner" not in execution_columns:
        op.add_column("etl_executions", sa.Column("run_owner", sa.String(length=255), nullable=True))
    if "run_token" not in execution_columns:
        op.add_column("etl_executions", sa.Column("run_token", sa.String(length=36), nullable=True))
    if "run_claimed_at" not in execution_columns:
        op.add_column("etl_executions", sa.Column("run_claimed_at", sa.DateTime(timezone=True), nullable=True))
    if "run_heartbeat_at" not in execution_columns:
        op.add_column("etl_executions", sa.Column("run_heartbeat_at", sa.DateTime(timezone=True), nullable=True))
    indexes = {index["name"] for index in sa.inspect(op.get_bind()).get_indexes("etl_executions")}
    if "ix_etl_executions_run_token" not in indexes:
        op.create_index("ix_etl_executions_run_token", "etl_executions", ["run_token"])

    analysis_columns = _columns("analysis_runs")
    if "source_import_ids" not in analysis_columns:
        op.add_column("analysis_runs", sa.Column("source_import_ids", sa.JSON(), nullable=True))
    if "data_fingerprint" not in analysis_columns:
        op.add_column("analysis_runs", sa.Column("data_fingerprint", sa.String(length=64), nullable=True))
    if "feature_definition_version" not in analysis_columns:
        op.add_column(
            "analysis_runs",
            sa.Column(
                "feature_definition_version",
                sa.String(length=50),
                nullable=False,
                server_default="rfm-v1",
            ),
        )
    if "model_name" not in analysis_columns:
        op.add_column("analysis_runs", sa.Column("model_name", sa.String(length=255), nullable=True))
    if "model_version" not in analysis_columns:
        op.add_column("analysis_runs", sa.Column("model_version", sa.String(length=100), nullable=True))
    if "model_artifact_path" not in analysis_columns:
        op.add_column("analysis_runs", sa.Column("model_artifact_path", sa.String(length=1000), nullable=True))
    if "evaluation_status" not in analysis_columns:
        op.add_column(
            "analysis_runs",
            sa.Column(
                "evaluation_status",
                sa.String(length=80),
                nullable=False,
                server_default="experimental_unvalidated",
            ),
        )
    if "experimental" not in analysis_columns:
        op.add_column(
            "analysis_runs",
            sa.Column("experimental", sa.Boolean(), nullable=False, server_default=sa.true()),
        )

    op.execute(
        "UPDATE import_batches SET status = 'MAPPING_REQUIRED' "
        "WHERE status = 'READY_FOR_PERSISTENCE'"
    )


def downgrade() -> None:
    indexes = {index["name"] for index in sa.inspect(op.get_bind()).get_indexes("etl_executions")}
    if "ix_etl_executions_run_token" in indexes:
        op.drop_index("ix_etl_executions_run_token", table_name="etl_executions")
    for column in ("run_heartbeat_at", "run_claimed_at", "run_token", "run_owner"):
        if column in _columns("etl_executions"):
            op.drop_column("etl_executions", column)
    for column in (
        "experimental",
        "evaluation_status",
        "model_artifact_path",
        "model_version",
        "model_name",
        "feature_definition_version",
        "data_fingerprint",
        "source_import_ids",
    ):
        if column in _columns("analysis_runs"):
            op.drop_column("analysis_runs", column)
