"""Lire l'identifiant d'une vidéo YouTube dans le lien que colle l'utilisateur, sans aucune requête.

Formes acceptées : `watch?v=<id>` (site, mobile, YouTube Music), `youtu.be/<id>`, `/shorts/<id>`,
`/embed/<id>`, `/live/<id>`. Un identifiant fait 11 caractères et distingue majuscules et minuscules.
"""

from __future__ import annotations

import re
from urllib.parse import parse_qs, urlsplit

_SHORT_LINK_HOSTS = frozenset({"youtu.be", "www.youtu.be"})
_HOSTS = frozenset(
    {"youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "www.youtube-nocookie.com"}
)
_ID = re.compile(r"[A-Za-z0-9_-]{11}")
_VIDEO_PATH = re.compile(r"/(?:shorts|embed|live)/([^/]+)/?")


def _candidate(host: str | None, path: str, query: str) -> str | None:
    """Ce qui tient la place de l'identifiant dans un lien YouTube ; None si ce n'est pas une vidéo."""
    if host in _SHORT_LINK_HOSTS:
        return path.strip("/")
    if host not in _HOSTS:
        return None
    if path.rstrip("/") == "/watch":
        return parse_qs(query).get("v", [None])[0]
    match = _VIDEO_PATH.fullmatch(path)
    return match.group(1) if match else None


def video_id_from_link(text: str) -> str | None:
    """Identifiant de la vidéo d'un lien YouTube ; None si le lien n'en désigne pas une."""
    text = text.strip()
    try:
        parts = urlsplit(text if "://" in text else f"https://{text}")
        host = parts.hostname
    except ValueError:  # adresse mal formée, par exemple « https://[ »
        return None
    if parts.scheme not in ("http", "https"):
        return None
    candidate = _candidate(host, parts.path, parts.query)
    return candidate if candidate and _ID.fullmatch(candidate) else None
