"""Classement des vidéos d'après leurs titres (résultats réels de YouTube, relevés le 13/12/2026)."""

import pytest

from app.domain.video_choice import rank_videos


@pytest.mark.parametrize(
    ("title", "candidates", "expected"),
    [
        (
            "Losing It",
            ["FISHER - Losing It (Official Audio)", "FISHER - Losing It - Live at Coachella"],
            [0, 1],
        ),
        ("Drugs From Amsterdam", ["Mau P | Awakenings Festival 2026", "Mau P - Drugs From Amsterdam"], [1]),
        ("BREAK MY SOUL", ["BREAK MY SOUL (THE QUEENS REMIX)", "Beyoncé - BREAK MY SOUL (Lyrics)"], [1, 0]),
        # Les précisions du titre ne sont pas exigées, ni les accents, ni les majuscules.
        ("Deceiver (feat. X) - Extended Mix", ["Autre chose", "Green Velvet - DECEIVER"], [1]),
        ("(It Goes Like) Nanana", ["Peggy Gou - (It Goes Like) Nanana - Official Video"], [0]),
        ("Dernière danse", ["Indila - Derniere Danse (Clip Officiel)"], [0]),
        # Un remix demandé reste un remix.
        ("Miracle - Hardwell Remix", ["Miracle (Lyrics) karaoke", "Miracle (Hardwell Remix)"], [1, 0]),
        # Rien que d'autres versions : dans l'ordre de YouTube.
        ("Glue", ["Autre chose", "Bicep - Glue (Live)", "Glue Remix"], [1, 2]),
        ("Titre introuvable", ["Autre chose", "Encore autre chose"], []),
        ("[Untitled]", ["Autre", "Untitled"], [1]),
        ("Losing It", [], []),
    ],
)
def test_choice(title: str, candidates: list[str], expected: list[int]) -> None:
    assert rank_videos(title, candidates) == expected
