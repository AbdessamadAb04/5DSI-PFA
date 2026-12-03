from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.core.config import get_settings
from app.api.router import api_router
import app.modules


settings = get_settings()
app = FastAPI(title=settings.app_name, version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in settings.cors_origins.split(",")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup() -> None:
    if getattr(settings, "create_tables_on_startup", False):
        from app.core.database import Base, engine

        Base.metadata.create_all(bind=engine)


@app.exception_handler(ValueError)
async def value_error_handler(request: Request, exc: ValueError):
    return JSONResponse(
        status_code=400,
        content={
            "error": "The request could not be processed.",
            "code": "VALUE_ERROR",
            "status": 400,
        },
    )


@app.get("/health")
def health():
    return {"status": "ok", "service": settings.app_name}


app.include_router(api_router, prefix="/api/v1")
