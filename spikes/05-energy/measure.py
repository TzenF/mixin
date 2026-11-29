"""Spike 05 : mesures d'énergie sur l'extrait Deezer des morceaux de la playlist « vib ».

Lancé dans le conteneur `worker` (Essentia), extrait téléchargé dans un dossier temporaire puis supprimé (règle n° 5) :
    docker compose exec -T worker python - < spikes/05-energy/measure.py > spikes/05-energy/mesures.csv

Écrit sur la sortie standard un CSV : une ligne par morceau, uniquement des chiffres. Les mesures sont fixées
avant de connaître les notes (voir spikes/README.md, section 05).
"""

from __future__ import annotations

import asyncio
import csv
import os
import sys
import tempfile
from pathlib import Path

import essentia
import essentia.standard as es
import httpx
import numpy as np
import psycopg

from app.adapters.deezer_client import DeezerClient

essentia.log.infoActive = False
essentia.log.warningActive = False

PLAYLIST = "b758d34f-70bf-47ec-845e-ff8966f46dce"  # « vib »
SAMPLE_RATE = 44100
SQL = """
SELECT DISTINCT t.id, t.isrc, COALESCE(m.bpm, e.bpm) AS bpm
  FROM playlist_item i
  JOIN track t ON t.id = i.track_id
  LEFT JOIN track_analysis e ON e.track_id = t.id AND e.source = 'essentia'
  LEFT JOIN track_analysis m ON m.track_id = t.id AND m.source = 'manual' AND m.user_id IS NOT NULL
 WHERE i.playlist_id = %(p)s
"""
FIELDS = ["track_id", "bpm", "loudness_lufs", "rms", "danceability", "onset_rate", "centroid_hz", "dyn_complexity"]


def measure(path: Path) -> dict[str, float]:
    """Calcule les mesures d'énergie d'un extrait (bloquant, gourmand en CPU)."""
    stereo, sr, *_ = es.AudioLoader(filename=str(path))()
    mono = es.MonoLoader(filename=str(path), sampleRate=SAMPLE_RATE)()
    _, _, integrated, _ = es.LoudnessEBUR128(sampleRate=sr)(stereo)
    danceability, _ = es.Danceability(sampleRate=SAMPLE_RATE)(mono)
    _, onset_rate = es.OnsetRate()(mono)
    complexity, _ = es.DynamicComplexity(sampleRate=SAMPLE_RATE)(mono)
    window, spectrum = es.Windowing(type="hann"), es.Spectrum()
    centroid = es.Centroid(range=SAMPLE_RATE / 2)
    centroids = [centroid(spectrum(window(f))) for f in es.FrameGenerator(mono, frameSize=2048, hopSize=1024)]
    return {
        "loudness_lufs": round(float(integrated), 2),
        "rms": round(float(es.RMS()(mono)), 4),
        "danceability": round(float(danceability), 3),
        "onset_rate": round(float(onset_rate), 3),
        "centroid_hz": round(float(np.mean(centroids)), 1),
        "dyn_complexity": round(float(complexity), 3),
    }


async def main() -> None:
    """Mesure chaque morceau de la playlist et écrit le CSV ; l'audio ne quitte jamais le dossier temporaire."""
    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        conn.read_only = True
        rows = conn.execute(SQL, {"p": PLAYLIST}).fetchall()
    out = csv.DictWriter(sys.stdout, fieldnames=FIELDS)
    out.writeheader()
    async with httpx.AsyncClient(timeout=30) as client:
        deezer = DeezerClient(client)
        for track_id, isrc, bpm in rows:
            found = await deezer.find_by_isrc(isrc)
            if not found or not found.preview_url:
                print(f"sans extrait : {track_id}", file=sys.stderr)
                continue
            with tempfile.TemporaryDirectory() as tmp:
                path = Path(tmp) / "extrait.mp3"
                await deezer.download(found.preview_url, path)
                values = await asyncio.to_thread(measure, path)
            # Le dossier temporaire et l'extrait sont supprimés ici.
            out.writerow({"track_id": track_id, "bpm": float(bpm), **values})
            print(".", end="", file=sys.stderr, flush=True)
    print(file=sys.stderr)


asyncio.run(main())
