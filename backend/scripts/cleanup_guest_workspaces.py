"""Manually clean up legacy guest users and isolated workspaces.

Guest sessions provisioned before mandatory authentication used the
``guest+<uuid>@nextlytics.local`` email domain. Existing data is not deleted
automatically. Run this script manually only when cleanup is explicitly approved;
it is never wired into the request path.

Run from the backend directory:

    python scripts/cleanup_guest_workspaces.py --dry-run
    python scripts/cleanup_guest_workspaces.py
"""

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import delete, select

from app.core.database import SessionLocal
from app.modules import User, Workspace, WorkspaceMember

GUEST_EMAIL_DOMAIN = "@nextlytics.local"


def cleanup_guest_workspaces(dry_run: bool = False) -> tuple[int, int]:
    with SessionLocal() as db:
        guest_user_ids = [
            row[0]
            for row in db.execute(
                select(User.id).where(User.email.like(f"%{GUEST_EMAIL_DOMAIN}"))
            ).all()
        ]
        if not guest_user_ids:
            print("No guest users found.")
            return 0, 0

        workspace_ids = [
            row[0]
            for row in db.execute(
                select(WorkspaceMember.workspace_id)
                .where(WorkspaceMember.user_id.in_(guest_user_ids))
                .distinct()
            ).all()
        ]

        shared_workspace_ids = {
            row[0]
            for row in db.execute(
                select(WorkspaceMember.workspace_id).where(
                    WorkspaceMember.workspace_id.in_(workspace_ids),
                    WorkspaceMember.user_id.notin_(guest_user_ids),
                )
            ).all()
        }
        workspace_ids = [wid for wid in workspace_ids if wid not in shared_workspace_ids]

        print(f"Found {len(guest_user_ids)} guest user(s) and {len(workspace_ids)} guest-only workspace(s).")
        if shared_workspace_ids:
            print(
                f"Skipping {len(shared_workspace_ids)} workspace(s) that include non-guest members."
            )

        if dry_run:
            print("Dry run: no rows deleted.")
            return len(guest_user_ids), len(workspace_ids)

        if workspace_ids:
            db.execute(delete(Workspace).where(Workspace.id.in_(workspace_ids)))
        db.execute(delete(User).where(User.id.in_(guest_user_ids)))
        db.commit()

        print(
            f"Deleted {len(guest_user_ids)} guest user(s) and {len(workspace_ids)} workspace(s)."
        )
        return len(guest_user_ids), len(workspace_ids)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Report what would be deleted without changing the database.",
    )
    args = parser.parse_args()
    cleanup_guest_workspaces(dry_run=args.dry_run)


if __name__ == "__main__":
    main()
