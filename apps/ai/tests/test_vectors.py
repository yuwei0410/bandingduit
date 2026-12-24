import asyncio
import logging
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.settings import Settings, read_settings
from stand_in.gemini import vector_of
from tests.conftest import KEY, SECRET, Google

DOCUMENTS = {
    "documents": [
        {"title": "First", "text": "a" * 600 + "\n\n" + "b" * 600},
        {"title": "Second", "text": "Fuel cashback."},
    ]
}


def test_passages_keep_their_order(service: TestClient, google: Google) -> None:
    documents = service.post("/passages", json=DOCUMENTS).json()["documents"]
    texts = [[passage["text"] for passage in document["passages"]] for document in documents]
    assert texts == [["a" * 600, "b" * 600], ["Fuel cashback."]]
    assert documents[1]["passages"][0]["vector"] == vector_of(
        "title: Second | text: Fuel cashback."
    )
    assert documents[0]["passages"][1]["vector"] == vector_of("title: First | text: " + "b" * 600)
    assert len(google.calls) == 1  # one call for all passages


def test_how_google_is_asked(service: TestClient, google: Google) -> None:
    vector = service.post("/question", json={"question": "Which fuel card?"}).json()["vector"]
    assert vector == vector_of("task: question answering | query: Which fuel card?")
    [(request, body)] = google.calls
    assert str(request.url) == (
        "https://generativelanguage.googleapis.com"
        "/v1beta/models/gemini-embedding-2:batchEmbedContents"
    )
    assert request.headers["x-goog-api-key"] == KEY
    assert body["requests"][0]["embedContentConfig"] == {"outputDimensionality": 768}


def test_the_question_is_redacted_before_gemini(service: TestClient, google: Google) -> None:
    service.post("/question", json={"question": "I am 012-345 6789, which card?"})
    assert "6789" not in google.received
    assert "[removed]" in google.received


@pytest.mark.parametrize("header", [None, "", "Bearer ", "Bearer wrong", SECRET, "Bearer é"])
def test_only_the_api_gets_in(settings: Settings, google: Google, header: str | None) -> None:
    app = create_app(settings, httpx.AsyncClient(transport=google))
    sent: list[Any] = []

    async def receive() -> Any:
        raise AssertionError("The body was read before the secret was checked")

    async def send(message: Any) -> None:
        sent.append(message)

    headers = [] if header is None else [(b"authorization", header.encode())]
    scope = {
        "type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": "POST",
        "scheme": "http", "path": "/question", "raw_path": b"/question", "query_string": b"",
        "root_path": "", "headers": headers, "client": ("test", 1), "server": ("test", 80),
    }  # fmt: skip
    asyncio.run(app(scope, receive, send))
    assert sent[0]["status"] == 401
    assert google.calls == []


def test_health_and_no_public_description(service: TestClient, google: Google) -> None:
    del service.headers["authorization"]
    health = service.get("/health")
    assert health.json() == {"ok": True}
    assert health.headers["access-control-allow-origin"] == "*"  # browsers of visitors wake it
    assert "access-control-allow-origin" not in service.get("/docs").headers
    for path in ("/docs", "/redoc", "/openapi.json"):
        assert service.get(path).status_code == 401
    assert google.calls == []


def test_missing_settings_answer_503(caplog: pytest.LogCaptureFixture) -> None:
    assert read_settings({"AI_SECRET": SECRET, "GEMINI_API_KEY": KEY}) == Settings(
        ai_secret=SECRET, gemini_key=KEY
    )
    assert caplog.text == ""
    assert read_settings({"AI_SECRET": "short-one", "GEMINI_API_KEY": KEY}) is None
    assert "AI_SECRET" in caplog.text
    assert "short-one" not in caplog.text
    assert KEY not in caplog.text
    assert read_settings({"AI_SECRET": SECRET}) is None
    assert "GEMINI_API_KEY" in caplog.text
    assert SECRET not in caplog.text

    with TestClient(create_app(None, httpx.AsyncClient())) as service:
        assert service.get("/health").status_code == 200
        answer = service.post(
            "/question", json={"question": "x"}, headers={"authorization": f"Bearer {SECRET}"}
        )
        assert answer.status_code == 503


@pytest.mark.parametrize(
    ("statuses", "status", "error", "calls"),
    [
        ([429], 502, "limit", 1),
        ([503, 503, 503], 502, "failed", 3),
        ([503], 200, None, 2),
        ([503, 500], 200, None, 3),
        ([500], 200, None, 2),
        ([400], 502, "failed", 1),
    ],
)
def test_limit_and_failure(
    service: TestClient, google: Google, statuses: list[int], status: int, error: str | None,
    calls: int,
) -> None:  # fmt: skip
    google.queue = [httpx.Response(code) for code in statuses]
    answer = service.post("/question", json={"question": "Which card?"})
    assert answer.status_code == status
    assert answer.json().get("error") == error
    assert len(google.calls) == calls


@pytest.mark.parametrize(
    "body",
    [
        b"not json",
        b"[]",
        b"{}",
        b'{"embeddings": []}',
        b'{"embeddings": [{"values": [1, 2]}]}',
        b'{"embeddings": [{"values": ["a"]}]}',
    ],
)
def test_a_strange_vector_is_a_failure(service: TestClient, google: Google, body: bytes) -> None:
    google.queue = [httpx.Response(200, content=body)]
    answer = service.post("/question", json={"question": "Which card?"})
    assert (answer.status_code, answer.json()) == (502, {"error": "failed"})


def test_no_connection_is_a_failure(settings: Settings) -> None:
    def refuse(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("no route", request=request)

    client = httpx.AsyncClient(transport=httpx.MockTransport(refuse))
    headers = {"authorization": f"Bearer {SECRET}"}
    with TestClient(create_app(settings, client, retry_pause=0), headers=headers) as service:
        assert service.post("/question", json={"question": "x"}).json() == {"error": "failed"}


def test_nothing_typed_is_logged_or_repeated(
    service: TestClient, google: Google, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)
    private = "my-private-words"
    answers = [service.post("/question", json={"question": private})]
    answers.append(service.post("/question", json={"question": private * 100}))
    answers.append(service.post("/question", json={"wrong": private}))
    google.queue = [httpx.Response(400, json={"error": {"message": private}})]
    answers.append(service.post("/question", json={"question": private}))
    assert [answer.status_code for answer in answers] == [200, 422, 422, 502]
    assert not any(private in answer.text for answer in answers)
    assert private not in caplog.text
    assert KEY not in caplog.text


def test_too_many_documents_are_refused(service: TestClient, google: Google) -> None:
    for documents in ([], [{"title": "x", "text": "y"}] * 6):
        assert service.post("/passages", json={"documents": documents}).status_code == 422
    assert google.calls == []
