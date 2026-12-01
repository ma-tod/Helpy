FROM python:3.15-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /srv/helpy

COPY pyproject.toml .
COPY app ./app
COPY resources ./resources
# The pip cache lives in a BuildKit cache mount: kept between builds (fast rebuilds after code changes), never in the image.
RUN --mount=type=cache,target=/root/.cache/pip pip install .

RUN useradd --create-home --uid 1000 helpy
USER helpy

# Configuration comes from environment variables (see .env.example) - no .env in the image.
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
