"""Pretends to be Gemini, for tests and for running the site on your own computer.

Its vectors only count words, so texts that share words are close. It needs no key and no internet.
"""

import json
import re
from typing import Annotated, Any
from zlib import crc32

from fastapi import Body, FastAPI, Header, HTTPException

DIMENSIONS = 768

app = FastAPI()


def vector_of(text: str) -> list[float]:
    vector = [0.0] * DIMENSIONS
    for word in re.findall(r"\w+", text.lower()):
        vector[crc32(word.encode()) % DIMENSIONS] += 1
    return vector


@app.post("/v1beta/models/gemini-embedding-2:batchEmbedContents")
async def embed(
    body: Annotated[dict[str, Any], Body()], x_goog_api_key: Annotated[str, Header()] = ""
) -> dict[str, Any]:
    if not x_goog_api_key:
        raise HTTPException(403)
    texts = [request["content"]["parts"][0]["text"] for request in body["requests"]]
    return {"embeddings": [{"values": vector_of(text)} for text in texts]}


def _long_words(text: str) -> set[str]:
    return set(re.findall(r"\w{5,}", text.lower()))


@app.post("/v1beta/models/{model}:generateContent")
async def generate(
    body: Annotated[dict[str, Any], Body()], x_goog_api_key: Annotated[str, Header()] = ""
) -> dict[str, Any]:
    """Answers with the first sentence of the passage that shares the most words."""
    if not x_goog_api_key:
        raise HTTPException(403)
    passages, _, question = body["contents"][0]["parts"][0]["text"].rpartition("\n\nQuestion: ")
    wanted = _long_words(question)
    best: dict[str, Any] = {"found": False, "answer": "", "sources": []}
    most = (0, 0)
    for passage in re.split(r"\n\n(?=Passage \d+: )", passages):
        title, _, text = passage.partition("\n")
        shared = len(wanted & _long_words(passage))
        score = (shared, -len(passage))  # the shorter one says it more precisely
        if shared and score > most:
            sentence = re.split(r"(?<=[.!?])\s", text)[0]
            number = int(title.split(":")[0].removeprefix("Passage "))
            best = {"found": True, "answer": f"Stand-in answer: {sentence}", "sources": [number]}
            most = score
    parts = [{"text": json.dumps(best)}]
    return {"candidates": [{"content": {"parts": parts}, "finishReason": "STOP"}]}
