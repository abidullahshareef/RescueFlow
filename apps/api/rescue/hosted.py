"""Start a single private API on a host without a shell or pre-deploy jobs."""

import os
from urllib.parse import urlsplit

from alembic import command
from alembic.config import Config
from sqlalchemy.engine import make_url
from sqlalchemy.exc import ArgumentError


def validate():
    if os.getenv("RESCUE_DEMO", "false").lower() != "false":
        raise RuntimeError("Hosted pilot requires RESCUE_DEMO=false")
    try:
        url = make_url(os.environ["DATABASE_URL"])
        valid = (
            url.get_backend_name() in {"postgres", "postgresql"}
            and url.host
            and url.database
            and url.query.get("sslmode") in {"require", "verify-ca", "verify-full"}
        )
    except (KeyError, ValueError, ArgumentError):
        valid = False
    if not valid:
        raise RuntimeError("Set DATABASE_URL to the direct PostgreSQL URL with sslmode=require")
    origin = urlsplit(os.getenv("RESCUE_ORIGIN", ""))
    if (
        origin.scheme != "https"
        or not origin.hostname
        or origin.username is not None
        or origin.path not in {"", "/"}
        or origin.query
        or origin.fragment
    ):
        raise RuntimeError("Set RESCUE_ORIGIN to the HTTPS web origin")


def prepare():
    validate()
    from . import bootstrap, store
    from .security import password_hasher

    store.cipher()
    command.upgrade(Config("alembic.ini"), "head")
    bootstrap.init()
    email = os.environ.pop("RESCUE_ADMIN_EMAIL", "").strip().lower()
    password = os.environ.pop("RESCUE_ADMIN_PASSWORD", "")
    # Serialize first-run provisioning with the tenant lock. An existing account
    # must never be reset or augmented by a redeploy with stale environment values.
    with store.session(True) as s:
        if s.scalar(store.query(store.User).limit(1)):
            return
        if (
            email.count("@") != 1
            or not all(email.split("@"))
            or len(email) > 254
            or any(ch.isspace() for ch in email)
        ):
            raise RuntimeError("Set RESCUE_ADMIN_EMAIL for the first deployment")
        if not 14 <= len(password) <= 512:
            raise RuntimeError("Set RESCUE_ADMIN_PASSWORD to 14–512 characters for first login")
        if not s.scalar(store.query(store.Brand).limit(1)):
            s.add(store.Brand(name="Pilot", languages=["English"], actions=[], reminder=False))
        s.add(
            store.User(
                name="Pilot admin", role="admin", email=email, password=password_hasher.hash(password)
            )
        )


if __name__ == "__main__":
    prepare()
    os.execvp(
        "uvicorn",
        [
            "uvicorn",
            "rescue.main:app",
            "--host",
            "0.0.0.0",
            "--port",
            os.getenv("PORT", "8100"),
            "--no-access-log",
        ],
    )
