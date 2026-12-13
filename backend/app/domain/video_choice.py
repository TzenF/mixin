"""Choisir, parmi les vidéos trouvées, celle du bon morceau, d'après leurs titres seulement.

Mesuré le 13/12/2026 sur 20 titres connus : le premier résultat de YouTube est le bon 18 fois ; les deux
erreurs étaient un set de festival entier et un remix. D'où cette règle, et pas plus.
Sans le bon titre, YouTube renvoie n'importe quoi : mieux vaut alors demander un lien.
"""

from __future__ import annotations

import re
import unicodedata
from collections.abc import Sequence

# Mots d'une autre version : ils écartent une vidéo, sauf si le titre cherché les contient aussi.
_OTHER_VERSION = frozenset(
    {
        *("remix", "bootleg", "mashup", "cover", "live", "acoustic", "instrumental", "karaoke"),
        *("slowed", "sped", "nightcore", "tutorial", "reaction"),
    }
)


def _words(text: str) -> set[str]:
    """Mots d'un titre, sans majuscules ni accents."""
    plain = unicodedata.normalize("NFKD", text.casefold())
    return set(re.findall(r"\w+", "".join(c for c in plain if not unicodedata.combining(c))))


def _main_title(title: str) -> str:
    """Titre sans ses précisions : « Deceiver (feat. X) - Extended Mix » → « Deceiver »."""
    main = re.sub(r"\([^)]*\)|\[[^\]]*\]", " ", title).split(" - ")[0]
    return main if _words(main) else title


def choose_video(title: str, candidates: Sequence[str]) -> int | None:
    """Rang de la première vidéo qui porte ce titre, de préférence pas une autre version ; None si aucune."""
    wanted = _words(_main_title(title))
    unwanted = _OTHER_VERSION - _words(title)
    same_title = [rank for rank, candidate in enumerate(candidates) if wanted <= _words(candidate)]
    same_version = [rank for rank in same_title if not _words(candidates[rank]) & unwanted]
    return next(iter(same_version or same_title), None)
