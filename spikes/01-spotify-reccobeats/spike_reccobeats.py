"""Test de faisabilité n°2 : couverture de ReccoBeats sur TES morceaux.

Entrée  : data/tracks.json (produit par spike_spotify.py)
Sortie  : data/reccobeats.csv + bilan dans le terminal

Mesure : combien de tes morceaux ReccoBeats connaît.
"""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

import httpx

from http_utils import request
from keys import camelot_from_pitch

API = "https://api.reccobeats.com/v1"
BATCH = 40


def lookup_ids(client: httpx.Client, spotify_ids: list[str]) -> dict[str, str]:
    """Spotify ID -> UUID ReccoBeats."""
    mapping: dict[str, str] = {}
    for i in range(0, len(spotify_ids), BATCH):
        chunk = spotify_ids[i:i + BATCH]
        resp = request(client, "GET", f"{API}/track", params={"ids": ",".join(chunk)})
        if resp.status_code != 200:
            print(f"   lot {i // BATCH + 1} : HTTP {resp.status_code}")
            continue
        for item in resp.json().get("content", []):
            spotify_id = (item.get("href") or "").rsplit("/", 1)[-1]
            if spotify_id:
                mapping[spotify_id] = item["id"]
    return mapping


def audio_features(client: httpx.Client, uuid: str) -> dict | None:
    resp = request(client, "GET", f"{API}/track/{uuid}/audio-features")
    return resp.json() if resp.status_code == 200 else None


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--tracks", default="data/tracks.json")
    parser.add_argument("--out", default="data/reccobeats.csv")
    args = parser.parse_args()

    tracks = json.loads(Path(args.tracks).read_text())
    if not tracks:
        raise SystemExit("Aucun morceau dans data/tracks.json : lance d'abord spike_spotify.py.")

    client = httpx.Client(timeout=30)
    print(f"Recherche de {len(tracks)} morceaux sur ReccoBeats...")
    mapping = lookup_ids(client, [t["spotify_id"] for t in tracks])

    rows = []
    with_features = 0
    for t in tracks:
        uuid = mapping.get(t["spotify_id"])
        feats = audio_features(client, uuid) if uuid else None
        if feats:
            with_features += 1
        rc_bpm = round(feats["tempo"], 1) if feats and feats.get("tempo") else None
        rc_key = camelot_from_pitch(feats.get("key"), feats.get("mode")) if feats else None

        rows.append({
            "titre": t["title"],
            "artistes": ", ".join(t["artists"]),
            "spotify_id": t["spotify_id"],
            "isrc": t.get("isrc") or "",
            "reccobeats_trouve": "oui" if uuid else "non",
            "bpm_reccobeats": rc_bpm or "",
            "camelot_reccobeats": rc_key or "",
            "energie": round(feats["energy"], 2) if feats and feats.get("energy") is not None else "",
        })

    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    with open(args.out, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)

    n = len(tracks)
    print("\n=== Bilan ReccoBeats ===")
    print(f"Couverture       : {len(mapping)}/{n} morceaux connus ({len(mapping) / n:.0%})")
    print(f"Avec BPM/tonalité : {with_features}/{n} ({with_features / n:.0%})")
    print(f"\nDétail morceau par morceau : {args.out}")


if __name__ == "__main__":
    main()
