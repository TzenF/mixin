"""Lecture des liens de vidéo YouTube collés par l'utilisateur."""

import pytest

from app.domain.youtube_link import video_id_from_link


@pytest.mark.parametrize(
    "text",
    [
        "https://www.youtube.com/watch?v=n4tK7LYFxI0",
        "  https://www.youtube.com/watch?v=n4tK7LYFxI0  ",
        "https://www.youtube.com/watch?app=desktop&v=n4tK7LYFxI0&list=RDn4tK7LYFxI0&t=42s",
        "http://youtube.com/watch/?v=n4tK7LYFxI0",
        "www.youtube.com/watch?v=n4tK7LYFxI0",
        "https://m.youtube.com/watch?v=n4tK7LYFxI0",
        "https://music.youtube.com/watch?v=n4tK7LYFxI0&si=abc",
        "https://youtu.be/n4tK7LYFxI0?si=abc",
        "youtu.be/n4tK7LYFxI0/",
        "https://www.youtube.com/shorts/n4tK7LYFxI0",
        "https://www.youtube.com/live/n4tK7LYFxI0?feature=share",
        "https://www.youtube-nocookie.com/embed/n4tK7LYFxI0?rel=0",
        "HTTPS://WWW.YOUTUBE.COM/watch?v=n4tK7LYFxI0",
    ],
)
def test_reads_the_video_id(text: str) -> None:
    assert video_id_from_link(text) == "n4tK7LYFxI0"


@pytest.mark.parametrize(
    "text",
    [
        "",
        "Spektrem Shine",
        "n4tK7LYFxI0",  # identifiant seul : impossible à distinguer d'un mot de 11 lettres
        "https://www.youtube.com/",
        "https://www.youtube.com/watch",
        "https://www.youtube.com/watch?v=",
        "https://www.youtube.com/watch?v=tropcourt",
        "https://www.youtube.com/watch?v=n4tK7LYFxI0x",
        "https://youtu.be/n4tK7LYFxI%",
        "https://www.youtube.com/playlist?list=PLRBp0Fe2GpgnIh0AiYKh7o7HnYAej-5ph",
        "https://www.youtube.com/@NoCopyrightSounds",
        "https://youtube.com.evil.example/watch?v=n4tK7LYFxI0",
        "https://evil.example/watch?v=n4tK7LYFxI0",
        "https://www.youtube.com@evil.example/watch?v=n4tK7LYFxI0",
        "ftp://www.youtube.com/watch?v=n4tK7LYFxI0",
        "https://www.deezer.com/fr/track/2651012",
        "https://[",
    ],
)
def test_rejects_what_is_not_a_video(text: str) -> None:
    assert video_id_from_link(text) is None
