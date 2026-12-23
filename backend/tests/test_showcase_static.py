import uuid

import psycopg
import pytest

from app.adapters.db import Database
from app.adapters.track_repository import TrackRepository
from app.adapters.transition_table import TransitionTable
from app.config import get_settings
from app.domain.set_path import find_paths
from app.domain.showcase import ShowcaseContent, ShowcaseTrack
from app.services.showcase_static import MAX_BRIDGES, build_static_demo, track_id
from tests.conftest import requires_services


def _track(title: str, bpm: int, key: str) -> ShowcaseTrack:
    """Morceau de vitrine minimal pour les tests."""
    return ShowcaseTrack(title, ("Artiste",), bpm, key, 200_000, "n4tK7LYFxI0")


pytestmark = [requires_services, pytest.mark.anyio]

CONTENT = ShowcaseContent(
    "Mon set",
    (_track("Un", 120, "8A"), _track("Deux", 122, "9A")),
    (_track("Trois", 140, "3B"),),
)


async def test_the_static_demo_lists_tracks_and_every_pair(db: Database) -> None:
    demo = await build_static_demo(CONTENT, TransitionTable(db), 0.06)

    assert [t["id"] for t in demo["tracks"]] == ["demo-01", "demo-02", "demo-03"]
    assert demo["set"] == ["demo-01", "demo-02"]
    assert demo["reserve"] == ["demo-03"]
    assert len(demo["pairs"]) == 6  # 3 morceaux, dans les deux sens, jamais vers soi
    assert demo["tracks"][1]["camelot"] == "9A"


async def test_a_pair_is_what_the_sql_rule_says(db: Database) -> None:
    demo = await build_static_demo(CONTENT, TransitionTable(db), 0.06)
    pairs = {(p[0], p[1]): dict(zip(demo["pair_fields"], p, strict=True)) for p in demo["pairs"]}

    expected = await db.fetch_one(
        """SELECT tr.key_move, tr.compatible,
                  transition_score(tr.key_move, tr.half_double, tr.bpm_diff, 1.0, 0.06)::float AS score
           FROM transition(120, 8::smallint, 'A', 122, 9::smallint, 'A', 0.06) tr"""
    )
    one_two = pairs[("demo-01", "demo-02")]
    assert expected is not None
    assert (one_two["key_move"], one_two["compatible"], one_two["score"]) == (
        expected["key_move"],
        expected["compatible"],
        expected["score"],
    )
    assert one_two["key_move"] == "adjacent"
    far = pairs[("demo-01", "demo-03")]
    assert (far["compatible"], far["score"]) == (False, None)


async def test_suggestions_are_listed_for_each_tolerance(db: Database) -> None:
    demo = await build_static_demo(CONTENT, TransitionTable(db), 0.06, (0.01, 0.06))

    assert set(demo["suggestions"]) == {"0.01", "0.06"}
    at_6 = {(s[0], s[1]): s for s in demo["suggestions"]["0.06"]}
    compatible = {(p[0], p[1]): p for p in demo["pairs"] if p[7]}
    assert set(at_6) == set(compatible)  # mêmes paires que la table complète au même écart
    assert at_6[("demo-01", "demo-02")][5] == compatible[("demo-01", "demo-02")][8]
    # 120 → 122 : 1,7 % d'écart, trop pour 1 %
    assert ("demo-01", "demo-02") not in {(s[0], s[1]) for s in demo["suggestions"]["0.01"]}


# Un set qui saute de 6A à 8B : deux ponts, un cul-de-sac, et 2B qu'on n'atteint qu'en plusieurs morceaux.
LINKED = ShowcaseContent(
    "Mon set",
    (_track("A", 124, "6A"), _track("B", 124, "8B")),
    (
        _track("P1", 125, "7A"),
        _track("P2", 124, "6B"),
        _track("Loin", 140, "7A"),
        _track("C", 126, "10B"),
        _track("D", 127, "12B"),
        _track("E", 128, "2B"),
    ),
)


def _saved(content: ShowcaseContent, user_id: uuid.UUID, prefix: str) -> list[uuid.UUID]:
    """Enregistre ces morceaux en base, valeurs saisies à la main, et les met en favoris."""
    ids: list[uuid.UUID] = []
    with psycopg.connect(get_settings().database_url, autocommit=True) as conn:
        for t in content.all_tracks():
            row = {
                "id": uuid.uuid4(),
                "user": user_id,
                "title": f"{prefix} {t.title}",
                "bpm": t.bpm,
                "num": int(t.key[:-1]),
                "letter": t.key[-1],
            }
            conn.execute("INSERT INTO track (id, title) VALUES (%(id)s, %(title)s)", row)
            conn.execute(
                """INSERT INTO track_analysis
                       (track_id, source, user_id, created_by, bpm, camelot_num, camelot_letter)
                   VALUES (%(id)s, 'manual', %(user)s, %(user)s, %(bpm)s, %(num)s, %(letter)s)""",
                row,
            )
            conn.execute("INSERT INTO favorite (user_id, track_id) VALUES (%(user)s, %(id)s)", row)
            ids.append(row["id"])
    return ids


async def test_bridges_and_paths_are_those_of_the_server(
    db: Database, user_id: uuid.UUID, test_prefix: str
) -> None:
    demo = await build_static_demo(LINKED, TransitionTable(db), 0.06)
    bridges = {(a, b): between for a, b, between in demo["bridges"]}
    paths = {(a, b): between for a, b, between in demo["paths"]}
    scores = {(p[0], p[1]): p[8] for p in demo["pairs"]}

    ids = _saved(LINKED, user_id, test_prefix)
    tracks = TrackRepository(db)
    graph = await tracks.transition_graph(user_id, [], 0.06)
    for a, start in enumerate(ids):
        for b, end in enumerate(ids):
            if a == b:
                continue
            rows = await tracks.bridges(start, end, user_id, 0.06, MAX_BRIDGES)
            expected = {ids.index(r.track_id): round(r.score, 3) for r in rows}
            found = bridges.get((a, b), [])
            names = [track_id(i) for i in (a, b, *found)]
            weakest = [round(min(scores[(names[0], c)], scores[(c, names[1])]), 3) for c in names[2:]]
            assert dict(zip(found, weakest, strict=True)) == expected
            assert weakest == sorted(weakest, reverse=True)  # du meilleur au moins bon
            if (a, b) in paths:
                assert not expected
                assert paths[(a, b)] == [
                    [ids.index(t) for t in path.track_ids[1:-1]] for path in find_paths(graph, start, end)
                ]

    names = [t["title"] for t in demo["tracks"]]
    assert [names[i] for i in bridges[(0, 1)]] == ["P1", "P2"]  # A -> B, refusé
    assert paths  # au moins un couple sans pont a un chemin
