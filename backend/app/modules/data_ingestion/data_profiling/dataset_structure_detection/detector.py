from typing import Any

import pandas as pd

from app.etl.transform import detect_dataset_structure as detect_structure


def detect_dataset_structure(frame: pd.DataFrame) -> dict[str, Any]:
    return detect_structure(
        [str(column) for column in frame.columns],
        int(frame.duplicated().sum()),
    ).model_dump()
