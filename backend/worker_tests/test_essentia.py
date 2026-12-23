"""Essentia sur un son fabriqué, dont le tempo et la tonalité sont connus : `make test-worker`.

À part des autres tests : Essentia n'est que dans l'image du worker, trop lourde pour la CI. Un son fabriqué
montre que l'analyse est bien branchée (unités, notation Camelot, position des temps) ; il ne dit rien de sa
justesse sur de la vraie musique (voir `spikes/README.md`).
"""

import tempfile
import unittest
import wave
from pathlib import Path

import numpy as np

from app.adapters.essentia_analyzer import SAMPLE_RATE, EssentiaAnalyzer
from app.domain.audio_features import AudioFeatures

SECONDS = 30  # la durée d'un extrait Deezer


def _tone(frequency: float, seconds: float) -> np.ndarray:
    """Note tenue, avec trois harmoniques, comme un son de synthétiseur."""
    t = np.arange(int(seconds * SAMPLE_RATE)) / SAMPLE_RATE
    return sum(np.sin(2 * np.pi * frequency * k * t) / k for k in (1, 2, 3))


def _analyze(bpm: float, chords: list[list[float]]) -> AudioFeatures:
    """Fabrique le son (un clic par temps, un accord par mesure de quatre temps), puis l'analyse."""
    beat = 60 / bpm
    audio = np.zeros(int(SECONDS * SAMPLE_RATE))
    for i in range(int(SECONDS / (4 * beat)) + 1):
        start = int(i * 4 * beat * SAMPLE_RATE)
        chord = sum(_tone(f, 4 * beat) for f in chords[i % len(chords)])[: max(len(audio) - start, 0)]
        audio[start : start + len(chord)] += 0.05 * chord
    noise = np.random.default_rng(0).normal(size=int(0.02 * SAMPLE_RATE))
    click = noise * np.exp(-np.linspace(0, 8, len(noise)))
    for i in range(int(SECONDS / beat)):
        start = int(i * beat * SAMPLE_RATE)
        hit = click[: len(audio) - start]
        audio[start : start + len(hit)] += 0.4 * hit
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / "son.wav"
        with wave.open(str(path), "wb") as f:
            f.setnchannels(1)
            f.setsampwidth(2)
            f.setframerate(SAMPLE_RATE)
            f.writeframes((np.clip(audio, -1, 1) * 32767).astype("<i2").tobytes())
        return EssentiaAnalyzer().analyze(path)


# Fréquences des notes utilisées (Hz).
C4, D4, E4, F4, G4, GS4, A4, B4, C5, D5 = (
    261.63, 293.66, 329.63, 349.23, 392.00, 415.30, 440.00, 493.88, 523.25, 587.33,
)  # fmt: skip
A_MINOR = [[A4, C5, E4], [D4, F4, A4], [E4, GS4, B4], [A4, C5, E4]]
C_MAJOR = [[C4, E4, G4], [F4, A4, C5], [G4, B4, D5], [C4, E4, G4]]


class EssentiaTest(unittest.TestCase):
    """Le tempo, la tonalité et les temps d'un son fabriqué sont retrouvés."""

    def test_minor_at_120_bpm(self) -> None:
        """La mineur à 120 BPM : 8A."""
        found = _analyze(120, A_MINOR)
        self.assertAlmostEqual(found.bpm, 120, delta=1.2)
        self.assertEqual(str(found.key), "8A")
        self.assertTrue(0 <= found.key_confidence <= 1)

    def test_major_at_128_bpm(self) -> None:
        """Do majeur à 128 BPM : 8B."""
        found = _analyze(128, C_MAJOR)
        self.assertAlmostEqual(found.bpm, 128, delta=1.3)
        self.assertEqual(str(found.key), "8B")

    def test_beats_are_in_seconds(self) -> None:
        """Un temps toutes les demi-secondes à 120 BPM, sans dépasser la fin du son."""
        beats = np.array(_analyze(120, A_MINOR).beats)
        self.assertAlmostEqual(float(np.median(np.diff(beats))), 0.5, delta=0.01)
        self.assertLessEqual(beats[-1], SECONDS)


if __name__ == "__main__":
    unittest.main()
