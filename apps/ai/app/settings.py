import logging
from collections.abc import Mapping
from dataclasses import dataclass

MIN_SECRET_LENGTH = 32


@dataclass(frozen=True)
class Settings:
    ai_secret: str  # shared with the API, the only caller
    gemini_key: str
    gemini_model: str = "gemini-3.5-flash-lite"
    gemini_url: str = "https://generativelanguage.googleapis.com"


def read_settings(env: Mapping[str, str]) -> Settings | None:
    """Without these the service still starts, but answers only /health."""
    secret, key = env.get("AI_SECRET", ""), env.get("GEMINI_API_KEY", "")
    missing = []
    if len(secret) < MIN_SECRET_LENGTH:
        missing.append(f"AI_SECRET needs {MIN_SECRET_LENGTH} characters or more")
    if not key:
        missing.append("GEMINI_API_KEY is not set")
    if missing:
        logging.getLogger("bandingduit").warning("The AI service is off: %s.", "; ".join(missing))
        return None
    return Settings(
        ai_secret=secret,
        gemini_key=key,
        gemini_model=env.get("GEMINI_MODEL") or Settings.gemini_model,
        gemini_url=(env.get("GEMINI_URL") or Settings.gemini_url).rstrip("/"),
    )
