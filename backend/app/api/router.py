from fastapi import APIRouter
from app.api.v1.auth import router as auth_router
from app.api.v1.workspaces import router as workspaces_router
from app.api.v1.imports import router as imports_router
from app.api.v1.analytics import router as analytics_router
from app.api.v1.recommendations import router as recommendations_router

api_router = APIRouter()
api_router.include_router(auth_router)
api_router.include_router(workspaces_router)
api_router.include_router(imports_router)
api_router.include_router(analytics_router)
api_router.include_router(recommendations_router)
