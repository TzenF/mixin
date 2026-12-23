"""Connexion sans mot de passe au compte d'essai local (`make seed-dev`), et à lui seul.

`create_app` n'ajoute cette route que si `Settings.dev_login_enabled` : en développement **et** avec
`DEV_LOGIN=true`. En production, ce réglage empêche l'application de démarrer.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status

from app.adapters.db import Database
from app.adapters.user_repository import UserRepository
from app.api.deps import get_db, get_session_service, get_settings, set_session_cookie
from app.config import Settings
from app.services.dev_seed import SEED_EMAIL
from app.services.sessions import SessionService

# Hors du schéma : la description de l'API ne dépend pas des réglages de celui qui la lit.
router = APIRouter(prefix="/auth", tags=["auth"], include_in_schema=False)


@router.post("/dev-login", status_code=status.HTTP_204_NO_CONTENT)
async def dev_login(
    db: Annotated[Database, Depends(get_db)],
    sessions: Annotated[SessionService, Depends(get_session_service)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> Response:
    """Ouvre une session pour le compte d'essai ; HTTP 409 s'il n'est pas encore chargé."""
    user_id = await UserRepository(db).find_by_email(SEED_EMAIL)
    if user_id is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Compte d'essai absent : lancer « make seed-dev »")
    resp = Response(status_code=status.HTTP_204_NO_CONTENT)
    set_session_cookie(resp, await sessions.open(user_id), sessions, settings)
    return resp
