from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Nextlytics"
    database_url: str = "postgresql://nextlytics:nextlytics@localhost:5432/nextlytics"
    jwt_secret: str = "change-me-in-production"
    jwt_algorithm: str = "HS256"
    jwt_access_minutes: int = 60
    cors_origins: str = "http://localhost:5173,http://localhost:3000"
    storage_root: str = "./storage"
    max_upload_bytes: int = 25 * 1024 * 1024
    allowed_upload_extensions: str = ".csv,.xlsx"
    allowed_upload_mime_types: str = "text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/octet-stream"
    etl_run_lock_ttl_seconds: int = 3600
    create_tables_on_startup: bool = False

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


@lru_cache
def get_settings() -> Settings:
    return Settings()
