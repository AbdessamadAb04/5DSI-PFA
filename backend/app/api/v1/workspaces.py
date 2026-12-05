from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.dependencies import get_current_user, get_workspace, require_workspace_role
from app.modules import User, Workspace, WorkspaceMember
from app.shared.schemas.workspace import PreparationSettings, WorkspaceCreate, WorkspaceResponse

router = APIRouter(prefix="/workspaces", tags=["workspaces"])


@router.get("", response_model=list[WorkspaceResponse])
def list_workspaces(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    memberships = db.query(WorkspaceMember).filter(WorkspaceMember.user_id == user.id).all()
    ids = [membership.workspace_id for membership in memberships]
    return db.query(Workspace).filter(Workspace.id.in_(ids)).all() if ids else []


@router.post("", response_model=WorkspaceResponse, status_code=201)
def create_workspace(payload: WorkspaceCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    workspace = Workspace(name=payload.name)
    db.add(workspace)
    db.flush()
    db.add(WorkspaceMember(workspace_id=workspace.id, user_id=user.id, role="OWNER"))
    db.commit()
    db.refresh(workspace)
    return workspace


@router.get("/{workspace_id}/preparation-settings", response_model=PreparationSettings)
def get_preparation_settings(workspace_id: str, workspace: Workspace = Depends(get_workspace)):
    return PreparationSettings.model_validate(workspace.preparation_settings or {})


@router.put("/{workspace_id}/preparation-settings", response_model=PreparationSettings)
def update_preparation_settings(
    workspace_id: str,
    payload: PreparationSettings,
    db: Session = Depends(get_db),
    workspace: Workspace = Depends(require_workspace_role("ADMIN")),
):
    workspace.preparation_settings = payload.model_dump()
    db.commit()
    return payload
