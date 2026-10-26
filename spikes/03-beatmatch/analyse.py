"""Spike 03 : temps de chaque extrait (Essentia) et choix des paires à écouter.

À lancer dans le conteneur du worker (Essentia n'est installé que là), depuis la racine du projet :

    sh spikes/03-beatmatch/ecouter.sh   (copie ce script dans le worker, écrit data.json, sert la page)

Les extraits sont téléchargés dans un dossier temporaire, analysés puis supprimés (règle n°5) : le JSON ne
contient que des chiffres et les URL signées des extraits (valables 15 min, à régénérer avant chaque écoute).
Le bilan des vérifications s'écrit sur la sortie d'erreur.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import sys
import tempfile
from pathlib import Path
from typing import Any

import essentia
import essentia.standard as es
import httpx
import psycopg
from psycopg.rows import dict_row

from app.adapters.deezer_client import DeezerClient, DeezerTrack, DeezerUnavailableError
from app.config import get_settings

essentia.log.infoActive = False
essentia.log.warningActive = False

SAMPLE_RATE = 44100
USER_ID = "6958a800-472b-4e47-b9fe-b171ca5d15c6"
QUOTAS = {"1-proche": 2, "2-ecart": 2, "3-diagonale": 1, "4-refuse": 1}
# Vérification n°2 (extrait écouté = extrait analysé ?) : sur combien de morceaux à identifiant Deezer gardé.
ID_CHECK_LIMIT = 80
DOWNLOAD_CHECK_LIMIT = 15

PAIRS_SQL = """
WITH mine AS (
    SELECT f.track_id, f.bpm, f.camelot_num, f.camelot_letter::text AS letter
    FROM effective_features(%(user)s::uuid) f
    JOIN track t ON t.id = f.track_id
    WHERE t.analysis_status = 'done' AND t.isrc IS NOT NULL AND f.bpm IS NOT NULL
      AND COALESCE(f.key_confidence, 0) >= 0.6
      AND (EXISTS (SELECT 1 FROM favorite fa WHERE fa.track_id = t.id AND fa.user_id = %(user)s::uuid)
           OR EXISTS (SELECT 1 FROM playlist_item pi JOIN playlist p ON p.id = pi.playlist_id
                      WHERE pi.track_id = t.id AND p.owner_id = %(user)s::uuid))
),
pairs AS (
    SELECT a.track_id AS a, b.track_id AS b, tr.key_move, tr.bpm_change,
           CASE
               WHEN tr.compatible AND NOT tr.half_double AND abs(tr.bpm_change) < 1
                    AND tr.key_move IN ('same', 'adjacent') THEN '1-proche'
               WHEN tr.compatible AND NOT tr.half_double AND abs(tr.bpm_change) BETWEEN 2 AND 5
                    AND tr.key_move IN ('same', 'adjacent', 'relative') THEN '2-ecart'
               WHEN tr.compatible AND NOT tr.half_double AND abs(tr.bpm_change) < 3
                    AND tr.key_move = 'diagonal' THEN '3-diagonale'
               WHEN NOT tr.compatible AND tr.key_move IS NULL AND NOT tr.half_double
                    AND abs(tr.bpm_change) < 2 THEN '4-refuse'
           END AS category
    FROM mine a
    JOIN mine b ON a.track_id <> b.track_id
    CROSS JOIN LATERAL transition(a.bpm, a.camelot_num, a.letter, b.bpm, b.camelot_num, b.letter) tr
)
SELECT category, a, b, key_move, bpm_change::float AS bpm_change
FROM pairs
WHERE category IS NOT NULL
ORDER BY category, md5(a::text || b::text)
"""

TRACK_SQL = """
SELECT t.id, t.title, t.isrc,
       (SELECT string_agg(ar.name, ', ' ORDER BY ta.position) FROM track_artist ta
        JOIN artist ar ON ar.id = ta.artist_id WHERE ta.track_id = t.id) AS artists,
       f.bpm::float AS bpm, f.camelot_num || f.camelot_letter AS camelot,
       (SELECT external_id FROM track_external_id e
        WHERE e.track_id = t.id AND e.provider = 'deezer') AS deezer_id
FROM track t
LEFT JOIN effective_features(%(user)s::uuid) f ON f.track_id = t.id
WHERE t.id = %(id)s
"""

ID_CHECK_SQL = """
SELECT t.id, t.isrc, e.external_id AS deezer_id
FROM track t JOIN track_external_id e ON e.track_id = t.id AND e.provider = 'deezer'
WHERE t.isrc IS NOT NULL
ORDER BY md5(t.id::text)
LIMIT %(limit)s
"""


def log(message: str) -> None:
    """Écrit une ligne du bilan sur la sortie d'erreur (la sortie standard est le JSON)."""
    print(message, file=sys.stderr, flush=True)


def rhythm(path: Path) -> dict[str, Any]:
    """BPM, position de chaque temps (s), confiance et durée de l'extrait, selon Essentia."""
    audio = es.MonoLoader(filename=str(path), sampleRate=SAMPLE_RATE)()
    bpm, ticks, confidence, *_ = es.RhythmExtractor2013(method="multifeature")(audio)
    return {
        "bpm": round(float(bpm), 2),
        "ticks": [round(float(t), 4) for t in ticks],
        "confidence": round(float(confidence), 2),  # 0 à 5,32 : < 1 très faible, 1,5–3,5 bonne, > 3,5 excellente
        "duration": round(len(audio) / SAMPLE_RATE, 3),
    }


async def fingerprint(deezer: DeezerClient, url: str, tmp: Path) -> tuple[str, Path]:
    """Télécharge l'extrait dans le dossier temporaire ; renvoie son empreinte md5 et son chemin."""
    path = tmp / hashlib.md5(url.encode()).hexdigest()
    await deezer.download(url, path)
    return hashlib.md5(path.read_bytes()).hexdigest(), path


async def played_and_analysed(
    deezer: DeezerClient, isrc: str, deezer_id: str | None
) -> tuple[DeezerTrack | None, DeezerTrack | None]:
    """Extrait lu par la page (identifiant gardé, sinon ISRC) et extrait analysé par le worker (ISRC)."""
    for attempt in range(5):
        try:
            await asyncio.sleep(0.25)  # quota Deezer : 50 requêtes par 5 s
            analysed = await deezer.find_by_isrc(isrc)
            played = await deezer.get_track(deezer_id) if deezer_id else analysed
            return played, analysed
        except DeezerUnavailableError:
            await asyncio.sleep(6 * (attempt + 1))
    raise RuntimeError("Deezer refuse toujours : relancer plus tard")


async def check_ids(conn: psycopg.AsyncConnection[dict[str, Any]], deezer: DeezerClient, tmp: Path) -> None:
    """Vérification n°2 : l'extrait écouté est-il celui que le worker a analysé ?"""
    rows = await (await conn.execute(ID_CHECK_SQL, {"limit": ID_CHECK_LIMIT})).fetchall()
    different: list[tuple[DeezerTrack, DeezerTrack]] = []
    for row in rows:
        played, analysed = await played_and_analysed(deezer, row["isrc"], row["deezer_id"])
        if played and analysed and played.deezer_id != analysed.deezer_id:
            different.append((played, analysed))
    log(f"Identifiants Deezer différents (lu ≠ analysé) : {len(different)} sur {len(rows)} morceaux")
    same_audio = 0
    checked = different[:DOWNLOAD_CHECK_LIMIT]
    for played, analysed in checked:
        if played.preview_url and analysed.preview_url:
            md5_played, path_played = await fingerprint(deezer, played.preview_url, tmp)
            md5_analysed, path_analysed = await fingerprint(deezer, analysed.preview_url, tmp)
            if md5_played == md5_analysed:
                same_audio += 1
            else:
                r_played, r_analysed = rhythm(path_played), rhythm(path_analysed)
                log(
                    f"  {played.deezer_id} / {analysed.deezer_id} : fichiers différents, "
                    f"BPM {r_played['bpm']} / {r_analysed['bpm']}, durée {r_played['duration']} / "
                    f"{r_analysed['duration']}, 1er temps {r_played['ticks'][:1]} / {r_analysed['ticks'][:1]}"
                )
            path_played.unlink(missing_ok=True)
            path_analysed.unlink(missing_ok=True)
    log(f"  dont fichier identique au bit près : {same_audio} sur {len(checked)} téléchargés")


async def main() -> None:
    """Choisit les paires, mesure les temps des extraits, écrit le JSON pour la page d'écoute."""
    settings = get_settings()
    async with (
        await psycopg.AsyncConnection.connect(settings.database_url, row_factory=dict_row) as conn,
        httpx.AsyncClient(timeout=30) as http,
    ):
        deezer = DeezerClient(http)
        with tempfile.TemporaryDirectory(prefix="spike03-") as tmp_dir:
            tmp = Path(tmp_dir)
            await check_ids(conn, deezer, tmp)

            candidates = await (await conn.execute(PAIRS_SQL, {"user": USER_ID})).fetchall()
            used: set[str] = set()
            taken = dict.fromkeys(QUOTAS, 0)
            tracks: dict[str, dict[str, Any]] = {}
            pairs: list[dict[str, Any]] = []
            for row in candidates:
                category, a, b = row["category"], str(row["a"]), str(row["b"])
                if taken[category] >= QUOTAS[category] or a in used or b in used:
                    continue
                measured = [await measure(conn, deezer, tmp, tid, tracks) for tid in (a, b)]
                if not all(measured):
                    continue
                used.update((a, b))
                taken[category] += 1
                pairs.append({**row, "a": a, "b": b})
                log(f"Paire {category} : {tracks[a]['title']} → {tracks[b]['title']} ({row['bpm_change']:+.2f} %)")
                if taken == QUOTAS:
                    break

    for track in tracks.values():
        r = track["rhythm"]
        log(
            f"  {track['title'][:40]:40} BPM base {track['bpm']} / extrait lu {r['bpm']} · "
            f"confiance {r['confidence']} · {len(r['ticks'])} temps · lu = analysé : {track['same_as_analysed']}"
        )
    print(json.dumps({"pairs": pairs, "tracks": tracks}, ensure_ascii=False, indent=1))


async def measure(
    conn: psycopg.AsyncConnection[dict[str, Any]],
    deezer: DeezerClient,
    tmp: Path,
    track_id: str,
    tracks: dict[str, dict[str, Any]],
) -> bool:
    """Mesure les temps de l'extrait que la page lira ; False si pas d'extrait."""
    if track_id in tracks:
        return True
    row = await (await conn.execute(TRACK_SQL, {"user": USER_ID, "id": track_id})).fetchone()
    assert row is not None
    played, analysed = await played_and_analysed(deezer, row["isrc"], row["deezer_id"])
    if played is None or played.preview_url is None:
        return False
    md5_played, path = await fingerprint(deezer, played.preview_url, tmp)
    same = played.deezer_id == (analysed.deezer_id if analysed else None)
    if not same and analysed and analysed.preview_url:
        md5_analysed, other = await fingerprint(deezer, analysed.preview_url, tmp)
        same = md5_played == md5_analysed
        other.unlink(missing_ok=True)
    measured = rhythm(path)
    path.unlink(missing_ok=True)
    tracks[track_id] = {
        "title": row["title"],
        "artists": row["artists"],
        "bpm": row["bpm"],
        "camelot": row["camelot"],
        "deezer_id": played.deezer_id,
        "preview_url": played.preview_url,
        "same_as_analysed": same,
        "rhythm": measured,
    }
    return True


asyncio.run(main())
