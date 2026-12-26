FROM python:3.12-slim-bookworm
WORKDIR /srv
ENV PATH="/srv/.venv/bin:$PATH" UV_PYTHON_DOWNLOADS=never PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN --mount=type=secret,id=build_ca if [ -f /run/secrets/build_ca ]; then export PIP_CERT=/run/secrets/build_ca; fi && pip install --no-cache-dir uv==0.13.9 && useradd --system --create-home rescue
COPY apps/api/pyproject.toml apps/api/uv.lock ./
RUN --mount=type=secret,id=build_ca if [ -f /run/secrets/build_ca ]; then export SSL_CERT_FILE=/run/secrets/build_ca; fi && uv sync --frozen --no-dev --no-cache
COPY --chown=rescue:rescue apps/api/alembic.ini ./
COPY --chown=rescue:rescue apps/api/migrations/ ./migrations/
COPY --chown=rescue:rescue apps/api/rescue/ ./rescue/
RUN chmod 644 pyproject.toml
USER rescue
EXPOSE 8100
CMD ["uvicorn", "rescue.main:app", "--host", "0.0.0.0", "--port", "8100", "--no-access-log"]
