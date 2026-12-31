from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel


WorkflowPhase = Literal[
    "data_ingestion",
    "data_engineering",
    "data_intelligence",
    "complete",
]
WorkflowStatus = Literal["IN_PROGRESS", "COMPLETED"]


class ImportResponse(BaseModel):
    id: str
    name: str
    status: str
    message: str | None = None
    workflow_phase: WorkflowPhase | None = None
    workflow_status: WorkflowStatus | None = None
    current_step: str | None = None
    analysis_run_id: str | None = None
    workflow_completed_at: datetime | None = None
    source_mime_type: str | None = None
    source_size_bytes: int | None = None

class WorkflowCompleteRequest(BaseModel):
    analysis_run_id: str


class ImportListItem(ImportResponse):
    created_at: datetime
    workflow_phase: WorkflowPhase
    workflow_status: WorkflowStatus
    current_step: str
    analysis_run_id: str | None = None
    workflow_completed_at: datetime | None = None
    source_mime_type: str | None = None
    source_size_bytes: int | None = None


class MappingConfigRequest(BaseModel):
    mappings: dict[str, str]
    sheet_mappings: dict[str, dict[str, str]] | None = None
    schema_version: int | None = None


class CanonicalAttribute(BaseModel):
    id: str
    entity: str
    attribute: str
    type: str
    required: bool
    role: str
    mappable: bool
    default: Any = None
    required_when: str | None = None
    derived_from: list[str] | None = None
    description: str | None = None


class CanonicalSchemaResponse(BaseModel):
    version: int
    entities: dict[str, list[CanonicalAttribute]]
    relationship_rules: list[str] = []
    legacy_aliases: dict[str, str] = {}
    legacy_ambiguous_targets: dict[str, list[str]] = {}


class MappingAlternative(BaseModel):
    target: str
    confidence: float
    basis: str


class MappingSuggestionResponse(BaseModel):
    target: str | None = None
    confidence: float = 0.0
    basis: str = "ambiguous"
    alternatives: list[MappingAlternative] = []


class AmbiguousMappingResponse(BaseModel):
    source: str
    target: str
    reason: str
    candidates: list[str] = []


class MappingResponse(BaseModel):
    import_id: str
    mapping: dict[str, str]
    sheet_mappings: dict[str, dict[str, str]] = {}
    schema_version: int
    mapping_fingerprint: str | None = None
    scoped_mapping: dict[str, str] = {}
    requires_review: bool = False
    ambiguous_targets: list[AmbiguousMappingResponse] = []


class ValidationIssueResponse(BaseModel):
    code: str
    category: str
    field: str
    severity: str
    count: int
    description: str
    suggested_correction: str


class ValidationResponse(BaseModel):
    import_id: str
    valid: bool
    schema_version: int
    mapping_fingerprint: str | None = None
    attempt: int = 0
    issues: list[ValidationIssueResponse] = []


class QualityRowRef(BaseModel):
    sheet: str | None = None
    row_number: int | None = None
    external_id: str | None = None


class QualityClassification(BaseModel):
    total_rows: int = 0
    valid: int = 0
    warning: int = 0
    rejected: int = 0
    duplicate_already_processed: int = 0


class QualityGate(BaseModel):
    can_proceed: bool = False
    blocking_codes: list[str] = []


class QualityIssue(BaseModel):
    dimension: str
    severity: str
    count: int
    description: str
    suggested_correction: str | None = None
    code: str | None = None
    entity: str | None = None
    field: str | None = None
    row_refs: list[QualityRowRef] = []


class QualityResponse(BaseModel):
    import_id: str
    score: float
    completeness: float
    uniqueness: float
    validity: float
    consistency: float
    issues: list[QualityIssue]
    not_available: bool = False
    error: str | None = None
    rule_set_version: str | None = None
    scope: str | None = None
    dataset_version: str | None = None
    mapping_fingerprint: str | None = None
    attempt: int | None = None
    classification: QualityClassification = QualityClassification()
    rejection_artifact: str | None = None
    gate: QualityGate = QualityGate()
