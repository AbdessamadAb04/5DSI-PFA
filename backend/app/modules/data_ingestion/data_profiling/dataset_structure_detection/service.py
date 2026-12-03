from typing import Sequence

from app.etl.schemas import StructureDetection
from app.etl.transform import detect_dataset_structure


def detect(columns: Sequence[str], duplicate_rows: int) -> StructureDetection:
    return detect_dataset_structure(list(columns), duplicate_rows)
