"""Vitrine : contenu construit depuis la base, puis écrit dans une transaction annulée."""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass, field

import pytest

from app.adapters.db import Database
from app.adapters.track_repository import TrackRepository
from app.domain.showcase import ShowcaseError
from app.services.showcase import build_showcase
from tests.conftest import requires_services

pytestmark = [requires_services, pytest.mark.anyio]

SHINE, SKY_HIGH = "n4tK7LYFxI0", "TW9d8vYrVFQ"


@dataclass
class FakeStatus:
    """Fausse vérification YouTube : seules ces vidéos se lisent ; note ce qui est demandé."""

    alive: set[str]
    asked: list[str] = field(default_factory=list)

    async def playable(self, video_ids: Sequence[str]) -> set[str]:
        """Garde les vidéos lisibles."""
        self.asked += video_ids
        return self.alive & set(video_ids)


def _row(track_id: uuid.UUID, role: str, place: str, video: str) -> dict[str, str]:
    """Ligne complète de la liste pour ce morceau de test."""
    return {
        "Rôle": role,
        "N° dans le set": place,
        "À garder (oui/non)": "oui",
        "Titre": "Titre relu",
        "Artistes": "Artiste",
        "BPM Rekordbox": "128",
        "Tonalité Rekordbox": "5A",
        "Lien YouTube": f"https://youtu.be/{video}",
        "Identifiant (ne pas toucher)": str(track_id),
    }


async def test_build_keeps_the_order_and_reads_durations(db: Database, tracks: dict[str, uuid.UUID]) -> None:
    rows = [
        _row(tracks["Von dutch"], "réserve", "", SKY_HIGH),
        _row(tracks["Where Have You Been"], "set", "1", SHINE),
    ]
    youtube = FakeStatus({SHINE, SKY_HIGH})
    content = await build_showcase(rows, "Mon set", TrackRepository(db), youtube)
    assert [t.video_id for t in content.tracks] == [SHINE]
    assert [t.video_id for t in content.reserve] == [SKY_HIGH]
    assert content.tracks[0].duration_ms is None  # les morceaux de test n'ont pas de durée
    assert sorted(youtube.asked) == sorted([SHINE, SKY_HIGH])


async def test_build_refuses_an_unplayable_video_or_an_unknown_track(
    db: Database, tracks: dict[str, uuid.UUID]
) -> None:
    rows = [
        _row(tracks["Von dutch"], "set", "1", SHINE),
        _row(uuid.uuid4(), "set", "2", SKY_HIGH),
    ]
    with pytest.raises(ShowcaseError) as exc:
        await build_showcase(rows, "Mon set", TrackRepository(db), FakeStatus({SKY_HIGH}))
    text = "\n".join(exc.value.problems)
    assert "ne se lit plus" in text and "introuvable" in text
