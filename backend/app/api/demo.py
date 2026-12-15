"""Démo : un visiteur reçoit sa copie du set de la vitrine et une session ; il peut la remettre à neuf."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status

from app.adapters.db import Database
from app.adapters.rate_limit import RateLimiter
from app.api.auth import Me, current_me
from app.api.deps import SESSION_COOKIE, get_current_user_id, get_db, get_settings
from app.config import Settings
from app.services.demo import VISITOR_DAYS, DemoService, DemoUnavailableError, NotAVisitorError
from app.services.sessions import SessionService

router = APIRouter(prefix="/demo", tags=["demo"])

# Copies créées par adresse IP et par heure, au plus.
VISITORS_PER_HOUR = 10


def get_rate_limiter(request: Request) -> RateLimiter:
    """Fournit la limite d'appels (Redis)."""
    return request.app.state.rate_limiter


@router.post("", status_code=status.HTTP_201_CREATED)
async def start_demo(
    request: Request,
    response: Response,
    db: Annotated[Database, Depends(get_db)],
    limiter: Annotated[RateLimiter, Depends(get_rate_limiter)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> Me:
    """Crée un visiteur avec sa copie et ouvre sa session ; 429 si trop de copies, 503 sans vitrine."""
    address = request.client.host if request.client else "inconnue"
    if not await limiter.allow(f"demo:{address}", VISITORS_PER_HOUR, 3600):
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS, "Trop de démos ouvertes : réessaie dans une heure"
        )
    try:
        visitor_id = await DemoService(db).start()
    except DemoUnavailableError as e:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "La démo n'est pas installée ici") from e
    sessions = SessionService(db, VISITOR_DAYS)
    response.set_cookie(
        SESSION_COOKIE,
        await sessions.open(visitor_id),
        max_age=sessions.max_age_seconds,
        httponly=True,
        samesite="lax",
        secure=settings.session_cookie_secure,
    )
    return await current_me(visitor_id, db)


@router.post("/reset", status_code=status.HTTP_204_NO_CONTENT)
async def reset_demo(
    user_id: Annotated[UUID, Depends(get_current_user_id)],
    db: Annotated[Database, Depends(get_db)],
) -> Response:
    """Remet la copie du visiteur dans son état d'origine ; 403 si ce n'est pas un visiteur."""
    try:
        await DemoService(db).reset(user_id)
    except NotAVisitorError as e:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Seule une copie de démo se réinitialise") from e
    except DemoUnavailableError as e:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "La démo n'est pas installée ici") from e
    return Response(status_code=status.HTTP_204_NO_CONTENT)
