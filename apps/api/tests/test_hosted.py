"""Hosting configuration checks require no network or persistent credentials."""

import pytest

from rescue.hosted import validate


def test_hosted_config_requires_private_tls_storage(monkeypatch):
    monkeypatch.setenv("RESCUE_DEMO", "false")
    monkeypatch.setenv("RESCUE_ORIGIN", "https://site.example.invalid")
    for url in ("", "sqlite:///local.db", "postgresql://db/app", "postgres://db/app?sslmode=disable"):
        monkeypatch.setenv("DATABASE_URL", url)
        with pytest.raises(RuntimeError, match="DATABASE_URL"):
            validate()
    monkeypatch.setenv("DATABASE_URL", "postgresql://db/app?sslmode=require&channel_binding=require")
    validate()
    monkeypatch.setenv("RESCUE_DEMO", "true")
    with pytest.raises(RuntimeError, match="RESCUE_DEMO"):
        validate()


@pytest.mark.parametrize("origin", ["", "http://example.invalid", "https://example.invalid/api"])
def test_hosted_config_requires_web_origin(monkeypatch, origin):
    monkeypatch.setenv("RESCUE_DEMO", "false")
    monkeypatch.setenv("DATABASE_URL", "postgres://db/app?sslmode=verify-full")
    monkeypatch.setenv("RESCUE_ORIGIN", origin)
    with pytest.raises(RuntimeError, match="RESCUE_ORIGIN"):
        validate()
