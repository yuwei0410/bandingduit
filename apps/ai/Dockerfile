# Build from the repository root: docker build -f apps/ai/Dockerfile .
FROM python:3.13-slim
WORKDIR /app
RUN pip install --no-cache-dir uv==0.11.32
COPY apps/ai/pyproject.toml apps/ai/uv.lock ./
RUN uv sync --locked --no-dev
COPY apps/ai/app app
COPY apps/ai/stand_in stand_in
RUN useradd --system ai
USER ai
ENV PATH=/app/.venv/bin:$PATH PYTHONUNBUFFERED=1
EXPOSE 8000
CMD ["sh", "-c", "exec uvicorn app.main:start --factory --host 0.0.0.0 --port ${PORT:-8000} --no-access-log"]
