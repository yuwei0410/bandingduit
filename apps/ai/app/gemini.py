"""The only code that talks to Google. Its errors never hold what was sent."""

import asyncio
from typing import Any, Literal

import httpx

from app.settings import Settings

# Changing either means that everything must be indexed again: raise INDEX_VERSION in the API.
EMBEDDING_MODEL = "gemini-embedding-2"
DIMENSIONS = 768

TIMEOUT_SECONDS = 20.0
MAX_ANSWER_TOKENS = 4096  # includes what the model thinks before it writes
THINKING = "medium"  # with less, it names cards above the visitor's income; see evals/ask.ts
TRIES = 3

# Google declines to answer some questions. That is an answer too, not a failure.
DECLINED = {"SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION", "LANGUAGE"}


class GeminiError(Exception):
    """Google gave no usable answer: its free limit is reached, or something else failed."""

    def __init__(self, reason: Literal["limit", "failed"]) -> None:
        super().__init__(reason)
        self.reason = reason


class Gemini:
    def __init__(
        self, settings: Settings, client: httpx.AsyncClient, retry_pause: float = 2.0
    ) -> None:
        self._settings = settings
        self._client = client
        self._retry_pause = retry_pause

    async def _post(self, model: str, method: str, body: dict[str, Any]) -> Any:
        url = f"{self._settings.gemini_url}/v1beta/models/{model}:{method}"
        headers = {"x-goog-api-key": self._settings.gemini_key}
        for tries_left in reversed(range(TRIES)):
            try:
                response = await self._client.post(
                    url, json=body, headers=headers, timeout=TIMEOUT_SECONDS
                )
            except httpx.HTTPError:
                raise GeminiError("failed") from None
            if response.status_code == 429:
                raise GeminiError("limit")
            if response.status_code in (500, 503) and tries_left:
                await asyncio.sleep(self._retry_pause)  # Google is often busy for a moment
                continue
            if response.status_code != 200:
                break
            try:
                return response.json()
            except ValueError:
                break
        raise GeminiError("failed")

    async def embed(self, texts: list[str]) -> list[list[float]]:
        """One vector for each text, in the same order."""
        requests = [
            {
                "model": f"models/{EMBEDDING_MODEL}",
                "content": {"parts": [{"text": text}]},
                "embedContentConfig": {"outputDimensionality": DIMENSIONS},
            }
            for text in texts
        ]
        answer = await self._post(EMBEDDING_MODEL, "batchEmbedContents", {"requests": requests})
        try:
            vectors = [[float(x) for x in item["values"]] for item in answer["embeddings"]]
        except (KeyError, TypeError, ValueError):
            raise GeminiError("failed") from None
        if len(vectors) != len(texts) or any(len(vector) != DIMENSIONS for vector in vectors):
            raise GeminiError("failed")
        return vectors

    async def generate(
        self, instructions: str, prompt: str, schema: dict[str, object]
    ) -> str | None:
        """The JSON text that Gemini wrote, or None when it declined."""
        body = {
            "systemInstruction": {"parts": [{"text": instructions}]},
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {
                "responseMimeType": "application/json",
                "responseSchema": schema,
                "maxOutputTokens": MAX_ANSWER_TOKENS,
                "thinkingConfig": {"thinkingLevel": THINKING},
            },
        }
        answer = await self._post(self._settings.gemini_model, "generateContent", body)
        try:
            if answer.get("promptFeedback", {}).get("blockReason"):
                return None
            candidate = answer["candidates"][0]
            if candidate.get("finishReason") in DECLINED:
                return None
            if candidate.get("finishReason") != "STOP":
                raise GeminiError("failed")  # cut off, so not complete
            parts = candidate["content"]["parts"]
            return "".join(part.get("text", "") for part in parts if not part.get("thought"))
        except (AttributeError, IndexError, KeyError, TypeError):
            raise GeminiError("failed") from None
