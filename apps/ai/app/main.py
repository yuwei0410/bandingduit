"""The addresses of the AI service, for the API only. What visitors type is never logged."""

import hmac
import logging
import os
from collections.abc import Awaitable, Callable
from typing import Annotated

import httpx
from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app.answer import Answer, Source, write_answer
from app.gemini import Gemini, GeminiError
from app.redact import redact
from app.settings import Settings, read_settings
from app.split import split

log = logging.getLogger("bandingduit")

Title = Annotated[str, Field(max_length=200)]
Question = Annotated[str, Field(min_length=1, max_length=1_000)]


class Document(BaseModel):
    title: Title
    text: Annotated[str, Field(max_length=10_000)]


class Documents(BaseModel):
    documents: Annotated[list[Document], Field(min_length=1, max_length=5)]


class Asked(BaseModel):
    question: Question


class AskedWithPassages(Asked):
    passages: Annotated[list[Source], Field(min_length=1, max_length=12)]


class Passage(BaseModel):
    text: str
    vector: list[float]


class IndexedDocument(BaseModel):
    passages: list[Passage]


class IndexedDocuments(BaseModel):
    documents: list[IndexedDocument]


class Vector(BaseModel):
    vector: list[float]


def _error(status: int, error: str) -> JSONResponse:
    return JSONResponse({"error": error}, status)


def create_app(
    settings: Settings | None, client: httpx.AsyncClient, retry_pause: float = 2.0
) -> FastAPI:
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    # Without settings the check below refuses every request before this is used.
    gemini = Gemini(settings or Settings("", ""), client, retry_pause)

    @app.middleware("http")
    async def check_secret(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        """Runs before the body is read, so strangers cannot make the service work."""
        if request.url.path != "/health":
            if settings is None:
                return _error(503, "not set up")
            given = request.headers.get("authorization", "").encode()
            if not hmac.compare_digest(given, f"Bearer {settings.ai_secret}".encode()):
                return _error(401, "wrong secret")
        return await call_next(request)

    @app.exception_handler(GeminiError)
    async def gemini_failed(_: Request, error: GeminiError) -> JSONResponse:
        log.warning("Gemini gave no answer: %s", error.reason)
        return _error(502, error.reason)

    @app.exception_handler(RequestValidationError)
    async def not_understood(_: Request, __: RequestValidationError) -> JSONResponse:
        return _error(422, "not understood")  # the usual answer repeats what was sent

    @app.get("/health")
    async def health(response: Response) -> dict[str, bool]:
        # Lets the website's visitors see in their browser that their call woke this service.
        response.headers["access-control-allow-origin"] = "*"
        return {"ok": True}

    @app.post("/passages")
    async def passages(body: Documents) -> IndexedDocuments:
        """Cuts documents into passages and turns each into a vector."""
        texts = [split(document.text) for document in body.documents]
        # The model wants to be told what a text is for, in the text itself.
        labelled = [
            f"title: {document.title} | text: {text}"
            for document, parts in zip(body.documents, texts, strict=True)
            for text in parts
        ]
        vectors = iter(await gemini.embed(labelled) if labelled else [])
        return IndexedDocuments(
            documents=[
                IndexedDocument(
                    passages=[Passage(text=text, vector=next(vectors)) for text in parts]
                )
                for parts in texts
            ]
        )

    @app.post("/question")
    async def question(body: Asked) -> Vector:
        text = f"task: question answering | query: {redact(body.question)}"
        return Vector(vector=(await gemini.embed([text]))[0])

    @app.post("/answer")
    async def answer(body: AskedWithPassages) -> Answer:
        return await write_answer(gemini, redact(body.question), body.passages)

    return app


def start() -> FastAPI:
    return create_app(read_settings(os.environ), httpx.AsyncClient())
