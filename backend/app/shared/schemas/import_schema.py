from pydantic import BaseModel


class ImportResponse(BaseModel):
    id: str
    name: str
    status: str
    message: str | None = None


class MappingConfigRequest(BaseModel):
    mappings: dict[str, str]
    sheet_mappings: dict[str, dict[str, str]] | None = None


class QualityIssue(BaseModel):
    dimension: str
    severity: str
    count: int
    description: str
    suggested_correction: str | None = None


class QualityResponse(BaseModel):
    import_id: str
    score: float
    completeness: float
    uniqueness: float
    validity: float
    consistency: float
    issues: list[QualityIssue]
    not_available: bool = False
