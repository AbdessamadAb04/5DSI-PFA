from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.modules.data_engineering.data_normalization.service import CANONICAL_STATUSES, DEFAULT_CONFIG


class WorkspaceCreate(BaseModel):
    name: str


class WorkspaceResponse(BaseModel):
    id: str
    name: str


class PreparationSettings(BaseModel):
    """Workspace normalization settings used when an import is prepared.

    Date formats are not configurable here: validation and quality checks use the same
    fixed list (YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY).
    """

    model_config = ConfigDict(extra="forbid")

    # Extra status spellings mapped to a canonical status, added to the built-in synonyms.
    status_synonyms: dict[str, str] = Field(default_factory=dict)
    min_phone_digits: int = Field(default=DEFAULT_CONFIG.min_phone_digits, ge=3, le=15)
    title_case_mixed_case_names: bool = DEFAULT_CONFIG.title_case_mixed_case_names
    # Country calling code without "+", e.g. "212" (Morocco) or "33" (France). None: keep national form.
    phone_country_code: str | None = Field(default=None, pattern=r"^[1-9]\d{0,2}$")

    @field_validator("status_synonyms")
    @classmethod
    def _known_statuses(cls, value: dict[str, str]) -> dict[str, str]:
        cleaned: dict[str, str] = {}
        for source, status in value.items():
            if not source.strip():
                raise ValueError("Status synonyms cannot have an empty source value")
            if status not in CANONICAL_STATUSES:
                raise ValueError(f"Unknown status '{status}'; expected one of {', '.join(CANONICAL_STATUSES)}")
            cleaned[source.strip()] = status
        return cleaned
