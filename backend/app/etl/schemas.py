from pydantic import BaseModel


class SheetExtraction(BaseModel):
    name: str
    parquet_path: str
    rows: int
    columns: list[str]
    inferred_types: dict[str, str]


class ExtractionResult(BaseModel):
    import_id: str
    raw_path: str
    sheets: list[SheetExtraction]
    workspace_id: str | None = None


class ProfileColumn(BaseModel):
    original_name: str
    inferred_type: str
    null_percentage: float
    unique_count: int
    sample_values: list[str]
    suggested_field: str | None
    suggestions: list[str]
    suggestion_confidences: dict[str, float] = {}


class StructureDetection(BaseModel):
    grain: str
    confidence: str
    signals: list[str]
    potential_duplicate_rows: int


class ProfileResult(BaseModel):
    import_id: str
    rows: int
    columns: list[ProfileColumn]
    sheets: list[str]
    dataset_structure: StructureDetection


class ValidationIssue(BaseModel):
    code: str
    category: str
    field: str
    severity: str
    count: int
    description: str
    suggested_correction: str


class ValidationResult(BaseModel):
    valid: bool
    issues: list[ValidationIssue]


class QualityIssue(BaseModel):
    dimension: str
    severity: str
    count: int
    description: str
    suggested_correction: str | None = None


class QualityResult(BaseModel):
    import_id: str
    score: float
    completeness: float
    uniqueness: float
    validity: float
    consistency: float
    issues: list[QualityIssue]
