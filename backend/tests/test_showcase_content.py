"""Contenu de la vitrine : lecture de la liste de l'auteur et passage en JSON (logique pure, sans base)."""

import uuid

import pytest

from app.domain.showcase import (
    ShowcaseContent,
    ShowcaseError,
    ShowcaseTrack,
    from_json,
    read_list,
    to_json,
)

VIDEO = "n4tK7LYFxI0"


def _row(role: str = "set", place: str = "1", keep: str = "", **changes: str) -> dict[str, str]:
    """Ligne de la liste, complète par défaut."""
    row = {
        "Rôle": role,
        "N° dans le set": place,
        "À garder (oui/non)": keep,
        "Titre": "Von dutch",
        "Artistes": "Charli xcx, Addison Rae",
        "BPM Rekordbox": "130",
        "Tonalité Rekordbox": "4A",
        "Lien YouTube": f"https://www.youtube.com/watch?v={VIDEO}",
        "Identifiant (ne pas toucher)": str(uuid.uuid4()),
    }
    row.update(changes)
    return row


def test_reads_the_set_in_order_then_the_kept_reserve() -> None:
    rows = [
        _row(place="2", **{"Titre": "Deuxième"}),
        _row(role="réserve", keep="oui", **{"Titre": "Gardé"}),
        _row(role="réserve", keep="non", **{"Titre": "Écarté", "BPM Rekordbox": ""}),
        _row(place="1", **{"Titre": "Premier", "Tonalité Rekordbox": "Fm"}),
    ]
    listed = read_list(rows)
    assert [(t.place, t.title) for t in listed] == [(1, "Premier"), (2, "Deuxième"), (None, "Gardé")]
    assert listed[0].key == "4A" and listed[0].artists == ("Charli xcx", "Addison Rae")
    assert listed[0].video_id == VIDEO and listed[0].bpm == 130


def test_every_problem_is_listed() -> None:
    rows = [
        _row(place="1", **{"BPM Rekordbox": "128,5"}),
        _row(place="2", **{"Tonalité Rekordbox": ""}),
        _row(place="3", **{"Lien YouTube": "https://vimeo.com/123"}),
        _row(place="5"),
        _row(role="réserve", keep="oui", **{"Identifiant (ne pas toucher)": "abîmé"}),
    ]
    with pytest.raises(ShowcaseError) as exc:
        read_list(rows)
    text = "\n".join(exc.value.problems)
    for expected in ("BPM 128,5", "tonalité absente", "lien YouTube", "identifiant modifié", "places du set"):
        assert expected in text


def test_a_track_listed_twice_is_refused() -> None:
    twice = _row(place="1")
    with pytest.raises(ShowcaseError, match="deux fois"):
        read_list([twice, {**twice, "N° dans le set": "2"}])


def test_json_round_trip() -> None:
    track = ShowcaseTrack("Von dutch", ("Charli xcx",), 130, "4A", 168_000, VIDEO)
    content = ShowcaseContent("Mon set", (track,), (track,))
    assert from_json(to_json(content)) == content


@pytest.mark.parametrize(
    ("change", "expected"),
    [
        ({"version": 2}, "version"),
        ({"set": []}, "aucun morceau"),
        ({"set_name": " "}, "nom du set"),
    ],
)
def test_a_broken_file_is_refused(change: dict[str, object], expected: str) -> None:
    track = ShowcaseTrack("Von dutch", ("Charli xcx",), 130, "4A", None, VIDEO)
    data = {**to_json(ShowcaseContent("Mon set", (track,), ())), **change}
    with pytest.raises(ShowcaseError, match=expected):
        from_json(data)


@pytest.mark.parametrize(
    "broken", [{"bpm": 128.5}, {"bpm": 300}, {"key": "H"}, {"video_id": "court"}, {"artists": []}]
)
def test_a_wrong_track_in_the_file_is_refused(broken: dict[str, object]) -> None:
    track = ShowcaseTrack("Von dutch", ("Charli xcx",), 130, "4A", None, VIDEO)
    data = to_json(ShowcaseContent("Mon set", (track,), ()))
    data["set"][0].update(broken)
    with pytest.raises(ShowcaseError, match="set, morceau 1"):
        from_json(data)
