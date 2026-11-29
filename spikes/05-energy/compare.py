"""Spike 05 : compare mes notes d'énergie (notes.csv) aux mesures (mesures.csv), corrélation de Spearman.

    python3 spikes/05-energy/compare.py

Sans dépendance (pas de scipy) : rangs moyens en cas d'égalité, p-valeur par permutations (10 000 tirages).
"""

from __future__ import annotations

import csv
import random
import statistics
from pathlib import Path

HERE = Path(__file__).parent
MEASURES = ["bpm", "loudness_lufs", "rms", "danceability", "onset_rate", "centroid_hz", "dyn_complexity"]
COMPOSITE = ["loudness_lufs", "onset_rate", "centroid_hz"]  # fixé avant de voir les notes
PERMUTATIONS = 10_000


def ranks(values: list[float]) -> list[float]:
    """Rangs (1 = plus petit), rang moyen pour les égalités."""
    order = sorted(range(len(values)), key=lambda i: values[i])
    result = [0.0] * len(values)
    i = 0
    while i < len(order):
        j = i
        while j + 1 < len(order) and values[order[j + 1]] == values[order[i]]:
            j += 1
        for k in range(i, j + 1):
            result[order[k]] = (i + j) / 2 + 1
        i = j + 1
    return result


def pearson(x: list[float], y: list[float]) -> float:
    """Corrélation de Pearson."""
    mx, my = statistics.fmean(x), statistics.fmean(y)
    num = sum((a - mx) * (b - my) for a, b in zip(x, y, strict=True))
    den = (sum((a - mx) ** 2 for a in x) * sum((b - my) ** 2 for b in y)) ** 0.5
    return num / den if den else 0.0


def spearman(x: list[float], y: list[float]) -> tuple[float, float]:
    """Rho de Spearman et p-valeur bilatérale par permutations."""
    rx, ry = ranks(x), ranks(y)
    rho = pearson(rx, ry)
    rng = random.Random(5)
    shuffled = ry[:]
    extreme = 0
    for _ in range(PERMUTATIONS):
        rng.shuffle(shuffled)
        extreme += abs(pearson(rx, shuffled)) >= abs(rho) - 1e-12
    return rho, (extreme + 1) / (PERMUTATIONS + 1)


def zscores(values: list[float]) -> list[float]:
    """Scores standardisés."""
    m, s = statistics.fmean(values), statistics.pstdev(values)
    return [(v - m) / s if s else 0.0 for v in values]


def main() -> None:
    """Affiche le tableau des corrélations."""
    notes = {r["track_id"]: float(r["energie"]) for r in csv.DictReader((HERE / "notes.csv").open())}
    rows = [r for r in csv.DictReader((HERE / "mesures.csv").open()) if r["track_id"] in notes]
    energy = [notes[r["track_id"]] for r in rows]
    columns = {m: [float(r[m]) for r in rows] for m in MEASURES}
    z = [zscores(columns[m]) for m in COMPOSITE]
    columns["composite"] = [statistics.fmean(parts) for parts in zip(*z, strict=True)]

    print(f"{len(rows)} morceaux ; notes : {dict(sorted((n, energy.count(n)) for n in set(energy)))}\n")
    print(f"{'mesure':<16}{'rho':>7}{'p':>8}")
    for name, values in sorted(columns.items(), key=lambda kv: -abs(spearman(kv[1], energy)[0])):
        rho, p = spearman(values, energy)
        print(f"{name:<16}{rho:>7.2f}{p:>8.3f}")


main()
