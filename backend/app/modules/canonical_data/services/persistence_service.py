from sqlalchemy.orm import Session

from app.etl.pipeline import load_stage
from app.modules import ImportBatch


def persist_canonical(db: Session, batch: ImportBatch, workspace_id: str) -> dict:
    return load_stage(db, batch, workspace_id)
