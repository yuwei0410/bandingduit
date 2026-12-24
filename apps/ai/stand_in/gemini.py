"""Pretends to be Gemini, for tests and for running the site on your own computer.

Its vectors only count words, so texts that share words are close. It needs no key and no internet.
"""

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
