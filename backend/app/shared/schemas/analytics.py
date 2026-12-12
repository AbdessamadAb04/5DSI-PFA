from pydantic import BaseModel, Field


class AnalysisCreate(BaseModel):
    reference_date: str | None = None
    inactivity_days: int = Field(default=90, ge=1)
    segment_count: int | None = Field(default=None, ge=2)
    import_id: str | None = None


class AnalysisResponse(BaseModel):
    id: str
    status: str
    message: str | None = None
    experimental: bool = True
    evaluation_status: str = "experimental_unvalidated"
    model_name: str | None = None
    model_version: str | None = None
    data_fingerprint: str | None = None
