"""Vitrine : contenu construit depuis la base, puis écrit dans une transaction annulée."""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass, field

import pytest

from app.adapters.db import Database
from app.adapters.track_repository import TrackRepository
from app.domain.showcase import ShowcaseContent, ShowcaseError, ShowcaseTrack
from app.services.showcase import MODEL_EMAIL, RESERVE_NAME, build_showcase, load_showcase, write_showcase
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


async def test_load_refuses_a_base_that_has_tracks(db: Database, tracks: dict[str, uuid.UUID]) -> None:
    track = ShowcaseTrack("Titre", ("Artiste",), 128, "5A", None, SHINE)
    with pytest.raises(ShowcaseError, match="base vide"):
        await load_showcase(db, ShowcaseContent("Mon set", (track,), ()))


class _Rollback(Exception):
    """Annule la transaction du test une fois les vérifications faites."""


async def test_write_creates_tracks_values_videos_and_the_model_account(db: Database) -> None:
    first = ShowcaseTrack("Premier", ("A", "B"), 128, "9A", 200_000, SHINE)
    second = ShowcaseTrack("Second", ("C",), 130, "10A", None, SKY_HIGH)
    spare = ShowcaseTrack("Réserve 1", ("A",), 126, "8A", None, SHINE)
    with pytest.raises(_Rollback):
        async with db.transaction() as tx:
            loaded = await write_showcase(tx, ShowcaseContent("Mon set", (first, second), (spare,)))
            assert loaded.tracks == 3
            user = await tx.fetch_one("SELECT email FROM app_user WHERE id = %(id)s", {"id": loaded.model_id})
            assert user == {"email": MODEL_EMAIL}
            rows = await tx.fetch_all(
                """SELECT p.name, i.position, t.title, t.duration_ms, f.bpm, f.bpm_source,
                          f.camelot_num || f.camelot_letter AS key, v.video_id, v.origin,
                          (SELECT string_agg(a.name, ', ' ORDER BY ta.position) FROM track_artist ta
                           JOIN artist a ON a.id = ta.artist_id WHERE ta.track_id = t.id) AS artists
                   FROM playlist p JOIN playlist_item i ON i.playlist_id = p.id
                   JOIN track t ON t.id = i.track_id
                   JOIN effective_features(%(user)s) f ON f.track_id = t.id
                   JOIN track_video v ON v.track_id = t.id
                   WHERE p.owner_id = %(user)s ORDER BY p.name, i.position""",
                {"user": loaded.model_id},
            )
            summary = [
                (r["name"], r["position"], r["title"], r["artists"], int(r["bpm"]), r["key"]) for r in rows
            ]
            assert summary == [
                ("Mon set", 0, "Premier", "A, B", 128, "9A"),
                ("Mon set", 1, "Second", "C", 130, "10A"),
                (RESERVE_NAME, 0, "Réserve 1", "A", 126, "8A"),
            ]
            assert {(r["bpm_source"], r["origin"]) for r in rows} == {("manual", "manual")}
            assert rows[0]["duration_ms"] == 200_000 and rows[0]["video_id"] == SHINE
            raise _Rollback
