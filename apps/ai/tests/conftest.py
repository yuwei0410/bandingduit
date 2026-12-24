"""Everything here runs in one process: no network, no key."""

import json
from collections.abc import Iterator
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.settings import Settings
from stand_in.gemini import app as stand_in

SECRET = "test-secret-that-is-long-enough-123"
KEY = "test-gemini-key"


class Google(httpx.AsyncBaseTransport):
    """Passes calls to the stand-in and remembers them. Queued answers are given first."""

    def __init__(self) -> None:
        self.inner = httpx.ASGITransport(app=stand_in)
        self.calls: list[tuple[httpx.Request, Any]] = []
        self.queue: list[httpx.Response] = []

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        self.calls.append((request, json.loads(await request.aread())))
        if self.queue:
            return self.queue.pop(0)
        return await self.inner.handle_async_request(request)

    @property
    def received(self) -> str:
        """All that Google would have seen in the calls' bodies."""
        return json.dumps([body for _, body in self.calls], ensure_ascii=False)


@pytest.fixture
def google() -> Google:
    return Google()


@pytest.fixture
def settings() -> Settings:
    return Settings(ai_secret=SECRET, gemini_key=KEY)


@pytest.fixture
def service(google: Google, settings: Settings) -> Iterator[TestClient]:
    client = httpx.AsyncClient(transport=google)
    app = create_app(settings, client, retry_pause=0)
    with TestClient(app, headers={"authorization": f"Bearer {SECRET}"}) as test_client:
        yield test_client
