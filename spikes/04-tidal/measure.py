"""Spike 04 : les BPM et tonalités de Tidal valent-ils un second avis sur Essentia ?

Lancé dans le conteneur `api` (lecture seule de la base, aucun audio) :
    set -a; . ./.env; set +a
    docker compose exec -T -e TIDAL_CLIENT_ID -e TIDAL_CLIENT_SECRET api python - < spikes/04-tidal/measure.py

Mesure, sur les morceaux analysés par Essentia qui ont un ISRC : couverture par ISRC, remplissage de bpm / key /
keyScale, accord avec Essentia, et accord avec mes corrections manuelles (seule vérité terrain).
"""

from __future__ import annotations

import asyncio
import os
from collections import Counter
from dataclasses import dataclass

import httpx
import psycopg

from app.adapters.http_retry import request_with_retry
from app.domain.camelot import CamelotKey

TOKEN_URL = "https://auth.tidal.com/v1/oauth2/token"
TRACKS_URL = "https://openapi.tidal.com/v2/tracks"
COUNTRY = "FR"
BATCH = 20  # maximum de filter[isrc] par appel (spécification OpenAPI v1.10.277)
PITCH = {"C": 0, "CSharp": 1, "D": 2, "Eb": 3, "E": 4, "F": 5, "FSharp": 6, "G": 7, "Ab": 8, "A": 9, "Bb": 10, "B": 11}
TOLERANCE = 0.02  # même seuil que le calage sur le tempo

SQL = """
SELECT t.id, t.isrc, t.title, e.bpm AS e_bpm, e.camelot_num AS e_num, e.camelot_letter AS e_letter,
       m.bpm AS m_bpm, m.camelot_num AS m_num, m.camelot_letter AS m_letter
  FROM track t
  JOIN track_analysis e ON e.track_id = t.id AND e.source = 'essentia'
  LEFT JOIN track_analysis m ON m.track_id = t.id AND m.source = 'manual' AND m.user_id IS NOT NULL
 WHERE t.isrc IS NOT NULL
"""


@dataclass
class Row:
    """Un morceau de la base, avec sa valeur Essentia et ma correction éventuelle."""

    isrc: str
    title: str
    e_bpm: float
    e_key: CamelotKey
    m_bpm: float | None
    m_key: CamelotKey | None


def load_rows() -> list[Row]:
    """Lit les morceaux analysés qui ont un ISRC (lecture seule)."""
    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        conn.read_only = True
        rows = conn.execute(SQL).fetchall()
    return [
        Row(
            isrc=r[1].upper(),
            title=r[2],
            e_bpm=float(r[3]),
            e_key=CamelotKey(r[4], r[5]),
            m_bpm=float(r[6]) if r[6] is not None else None,
            m_key=CamelotKey(r[7], r[8]) if r[7] is not None else None,
        )
        for r in rows
    ]


async def token(client: httpx.AsyncClient) -> str:
    """Obtient un jeton de catalogue (client credentials, sans utilisateur)."""
    auth = (os.environ["TIDAL_CLIENT_ID"], os.environ["TIDAL_CLIENT_SECRET"])
    resp = await client.post(TOKEN_URL, data={"grant_type": "client_credentials"}, auth=auth)
    resp.raise_for_status()
    return resp.json()["access_token"]


async def fetch(client: httpx.AsyncClient, isrcs: list[str]) -> tuple[dict[str, dict], Counter[int]]:
    """Récupère les attributs Tidal par ISRC, 20 par appel ; renvoie aussi les statuts HTTP vus."""
    found: dict[str, dict] = {}
    statuses: Counter[int] = Counter()
    for i in range(0, len(isrcs), BATCH):
        chunk = isrcs[i : i + BATCH]
        params = [("countryCode", COUNTRY)] + [("filter[isrc]", x) for x in chunk]
        resp = await request_with_retry(client, "GET", TRACKS_URL, params=params)
        statuses[resp.status_code] += 1
        if resp.status_code != 200:
            if statuses[resp.status_code] == 1:
                print(f"HTTP {resp.status_code} : {resp.text[:300]}")
            continue
        for item in resp.json().get("data", []):
            attrs = item.get("attributes", {})
            isrc = (attrs.get("isrc") or "").upper()
            if isrc in chunk and isrc not in found:
                found[isrc] = attrs
    return found, statuses


def tidal_key(attrs: dict) -> CamelotKey | None:
    """Convertit key + keyScale de Tidal en Camelot ; None si inconnu ou mode autre que majeur / mineur."""
    key, scale = attrs.get("key"), attrs.get("keyScale")
    if key not in PITCH or scale not in ("MAJOR", "MINOR"):
        return None
    return CamelotKey.from_pitch(PITCH[key], minor=scale == "MINOR")


def bpm_verdict(ref: float, other: float) -> str:
    """Classe l'écart de BPM : accord (≤ 2 %), double, moitié, ou désaccord."""
    for label, factor in (("accord", 1.0), ("double", 2.0), ("moitié", 0.5)):
        if abs(other - ref * factor) <= ref * factor * TOLERANCE:
            return label
    return "désaccord"


def key_verdict(ref: CamelotKey, other: CamelotKey) -> str:
    """Classe l'écart de tonalité sur la roue de Camelot."""
    if other == ref:
        return "identique"
    if other == ref.parallel():
        return "majeur/mineur inversé"
    if other.number == ref.number:
        return "relative"
    if other.letter == ref.letter and (other.number - ref.number) % 12 in (1, 11):
        return "voisine (±1)"
    return "autre"


def pct(n: int, total: int) -> str:
    """Pourcentage lisible."""
    return f"{n}/{total} ({100 * n / total:.0f} %)" if total else "0/0"


async def main() -> None:
    """Mesure et affiche les résultats."""
    rows = load_rows()
    async with httpx.AsyncClient(timeout=30) as client:
        client.headers["Authorization"] = f"Bearer {await token(client)}"
        client.headers["Accept"] = "application/vnd.api+json"
        found, statuses = await fetch(client, [r.isrc for r in rows])

    print(f"Statuts HTTP : {dict(statuses)}")
    total = len(rows)
    matched = [r for r in rows if r.isrc in found]
    with_bpm = [r for r in matched if (found[r.isrc].get("bpm") or 0) > 0]
    with_key = [r for r in matched if tidal_key(found[r.isrc])]
    scales = Counter(found[r.isrc].get("keyScale") for r in matched)

    print(f"\nMorceaux analysés avec ISRC : {total}")
    print(f"Retrouvés par ISRC          : {pct(len(matched), total)}")
    print(f"  avec un BPM               : {pct(len(with_bpm), len(matched))}")
    print(f"  avec majeur / mineur      : {pct(len(with_key), len(matched))}")
    print(f"  keyScale vus              : {dict(scales.most_common())}")

    bpm_e = Counter(bpm_verdict(r.e_bpm, found[r.isrc]["bpm"]) for r in with_bpm)
    key_e = Counter(key_verdict(r.e_key, tidal_key(found[r.isrc])) for r in with_key)
    print(f"\nBPM Tidal / Essentia ({len(with_bpm)}) : {dict(bpm_e.most_common())}")
    print(f"Tonalité Tidal / Essentia ({len(with_key)}) : {dict(key_e.most_common())}")

    print("\nMes corrections (vérité terrain) :")
    for r in matched:
        if r.m_bpm is None and r.m_key is None:
            continue
        attrs = found[r.isrc]
        parts = [f"« {r.title[:40]} »"]
        if r.m_bpm is not None:
            t_bpm = attrs.get("bpm")
            who = "Tidal" if t_bpm and bpm_verdict(r.m_bpm, t_bpm) == "accord" else "—"
            parts.append(f"BPM moi {r.m_bpm:g} / Essentia {r.e_bpm:g} / Tidal {t_bpm} → {who}")
        if r.m_key is not None:
            t_key = tidal_key(attrs)
            who = "Tidal" if t_key == r.m_key else "—"
            parts.append(f"tonalité moi {r.m_key} / Essentia {r.e_key} / Tidal {t_key} → {who}")
        print("  " + " ; ".join(parts))
    corrected = sum(1 for r in rows if r.m_bpm is not None or r.m_key is not None)
    print(f"  ({corrected} morceaux corrigés en base, dont {sum(1 for r in matched if r.m_bpm or r.m_key)} retrouvés)")


asyncio.run(main())
