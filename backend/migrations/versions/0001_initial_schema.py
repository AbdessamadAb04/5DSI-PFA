from alembic import op
import sqlalchemy as sa

from app.core.database import Base
import app.modules

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = [
        table
        for table in Base.metadata.sorted_tables
        if table.name != "etl_executions" and not inspector.has_table(table.name)
    ]
    if tables:
        Base.metadata.create_all(bind=bind, tables=tables)


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = [
        table
        for table in reversed(Base.metadata.sorted_tables)
        if table.name != "etl_executions" and inspector.has_table(table.name)
    ]
    if tables:
        Base.metadata.drop_all(bind=bind, tables=tables)
