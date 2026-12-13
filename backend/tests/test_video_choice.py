"""Choix de la vidéo d'un morceau d'après les titres (résultats réels de YouTube, relevés le 13/12/2026)."""

import pytest

from app.domain.video_choice import choose_video


@pytest.mark.parametrize(
    ("title", "candidates", "expected"),
    [
        ("Losing It", ["FISHER - Losing It (Official Audio)", "FISHER - Losing It - Live at Coachella"], 0),
        ("Drugs From Amsterdam", ["Mau P | Awakenings Festival 2026", "Mau P - Drugs From Amsterdam"], 1),
        ("BREAK MY SOUL", ["BREAK MY SOUL (THE QUEENS REMIX)", "Beyoncé - BREAK MY SOUL (Lyrics)"], 1),
        # Les précisions du titre ne sont pas exigées, ni les accents, ni les majuscules.
        ("Deceiver (feat. X) - Extended Mix", ["Autre chose", "Green Velvet - DECEIVER"], 1),
        ("(It Goes Like) Nanana", ["Peggy Gou - (It Goes Like) Nanana - Official Video"], 0),
        ("Dernière danse", ["Indila - Derniere Danse (Clip Officiel)"], 0),
        # Un remix demandé reste un remix.
        ("Miracle - Hardwell Remix", ["Miracle (Lyrics) karaoke", "Miracle (Hardwell Remix)"], 1),
        # Rien que d'autres versions : la première, qu'on peut changer à la main.
        ("Glue", ["Autre chose", "Bicep - Glue (Live)", "Glue Remix"], 1),
        ("Titre introuvable", ["Autre chose", "Encore autre chose"], None),
        ("[Untitled]", ["Autre", "Untitled"], 1),
        ("Losing It", [], None),
    ],
)
def test_choice(title: str, candidates: list[str], expected: int | None) -> None:
    assert choose_video(title, candidates) == expected
