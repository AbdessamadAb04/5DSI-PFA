from pydantic import BaseModel


class AnalysisCreate(BaseModel):
    reference_date: str | None = None
    inactivity_days: int = 90
    segment_count: int | None = None


class AnalysisResponse(BaseModel):
    id: str
    status: str
    message: str | None = None
