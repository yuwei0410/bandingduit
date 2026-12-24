"""Cuts text into passages that are small enough to search and to show to the AI."""

import re

MAX_CHARACTERS = 1000


def _cut(paragraph: str) -> list[str]:
    """Cuts a long paragraph after a sentence, or else between words, or else anywhere."""
    pieces = []
    while len(paragraph) > MAX_CHARACTERS:
        window = paragraph[: MAX_CHARACTERS + 1]
        sentence_ends = [match.end(1) for match in re.finditer(r"([.!?])\s", window)]
        end = sentence_ends[-1] if sentence_ends else window.rfind(" ")
        if end <= 0:
            end = MAX_CHARACTERS
        pieces.append(paragraph[:end].strip())
        paragraph = paragraph[end:].strip()
    return [*pieces, paragraph] if paragraph else pieces


def split(text: str) -> list[str]:
    """Keeps paragraphs whole where it can, and joins short ones while they fit."""
    passages: list[str] = []
    for paragraph in re.split(r"\n\s*\n", text):
        for piece in _cut(paragraph.strip()):
            if passages and len(passages[-1]) + 2 + len(piece) <= MAX_CHARACTERS:
                passages[-1] += "\n\n" + piece
            else:
                passages.append(piece)
    return passages
