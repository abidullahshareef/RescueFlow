"""Persistence boundary. One tenant per deployment. No client-supplied scope."""

import base64
import hashlib
import json
import os
import secrets
import time
from contextlib import contextmanager
from datetime import UTC, datetime
from functools import lru_cache
from pathlib import Path

from cryptography.fernet import Fernet
from sqlalchemy import JSON, ForeignKey, Index, UniqueConstraint, create_engine, event, select
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column

URL = os.getenv("DATABASE_URL", "sqlite:///rescue.db")
# Managed PostgreSQL services commonly supply a URL without a driver.
if URL.startswith(("postgres://", "postgresql://")):
    URL = "postgresql+psycopg://" + URL.split("://", 1)[1]
DEMO = os.getenv("RESCUE_DEMO", "false").lower() == "true"
SCOPE = ("demo:" if DEMO else "live:") + os.getenv("RESCUE_TENANT", "default")
SQLITE = URL.startswith("sqlite:")
db = create_engine(
    URL,
    pool_pre_ping=True,
    hide_parameters=True,
    connect_args={"check_same_thread": False, "timeout": 15} if SQLITE else {},
)
if SQLITE:

    @event.listens_for(db, "connect")
    def configure(conn, _):
        conn.execute("PRAGMA foreign_keys=ON")
        conn.execute("PRAGMA journal_mode=WAL")


def uid():
    return secrets.token_urlsafe(18)


def now():
    return int(time.time())


def iso(stamp):
    return datetime.fromtimestamp(stamp, UTC).isoformat().replace("+00:00", "Z") if stamp else None


def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()


@lru_cache(maxsize=1)
def cipher():
    secret = os.getenv("RESCUE_SECRET", "")
    if not secret and SQLITE and DEMO:
        path = Path("rescue.key")
        if not path.exists():
            try:
                with open(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as file:
                    file.write(secrets.token_hex(32))
            except FileExistsError:
                pass
        secret = path.read_text()
    if len(secret) < 32:
        raise RuntimeError("Configure RESCUE_SECRET with at least 32 random characters")
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256((SCOPE + ":" + secret).encode()).digest()))


def encrypt(value):
    return cipher().encrypt(json.dumps(value, ensure_ascii=False).encode()).decode()


def decrypt(value):
    return json.loads(cipher().decrypt(value.encode()).decode())


class Base(DeclarativeBase):
    pass


class Tenant(Base):
    __tablename__ = "tenants"
    id: Mapped[str] = mapped_column(primary_key=True)
    seq: Mapped[int] = mapped_column(default=0)
    heartbeat: Mapped[int | None]
    seeded: Mapped[bool] = mapped_column(default=False)


class TenantRow:
    tenant: Mapped[str] = mapped_column(ForeignKey("tenants.id"), index=True, default=SCOPE)
    id: Mapped[str] = mapped_column(primary_key=True, default=uid)


class User(TenantRow, Base):
    __tablename__ = "users"
    __table_args__ = (UniqueConstraint("tenant", "email"),)
    email: Mapped[str]
    name: Mapped[str]
    role: Mapped[str]
    password: Mapped[str | None]
    active: Mapped[bool] = mapped_column(default=True)


class Login(TenantRow, Base):
    __tablename__ = "sessions"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    expires: Mapped[int] = mapped_column(index=True)
    seen: Mapped[int]


class Brand(TenantRow, Base):
    __tablename__ = "brands"
    __table_args__ = (UniqueConstraint("tenant", "name"),)
    name: Mapped[str]
    tone: Mapped[str] = mapped_column(default="concise")
    actions: Mapped[list] = mapped_column(JSON)
    languages: Mapped[list] = mapped_column(JSON)
    reminder: Mapped[bool] = mapped_column(default=True)
    version: Mapped[int] = mapped_column(default=1)


class Case(TenantRow, Base):
    """The one-event recovery aggregate. id doubles as the web conversation ID."""

    __tablename__ = "cases"
    __table_args__ = (
        UniqueConstraint("tenant", "source_id"),
        Index("queue", "tenant", "state", "cutoff"),
        Index("lookup", "tenant", "awb"),
    )
    source_id: Mapped[str]
    awb: Mapped[str]
    brand: Mapped[str]
    reason: Mapped[str]
    review_reason: Mapped[str] = mapped_column(default="")
    language: Mapped[str]
    owner_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    state: Mapped[str]
    priority: Mapped[str]
    created: Mapped[int]
    cutoff: Mapped[int | None]
    updated: Mapped[int]
    contacted: Mapped[bool] = mapped_column(default=False)
    customer: Mapped[str]
    payment: Mapped[str]
    outcome: Mapped[str | None]
    version: Mapped[int] = mapped_column(default=1)
    private: Mapped[str]
    suppressed: Mapped[bool] = mapped_column(default=False)
    reminded: Mapped[bool] = mapped_column(default=False)


class Message(TenantRow, Base):
    __tablename__ = "messages"
    __table_args__ = (
        UniqueConstraint("case_id", "sender", "source_id"),
        UniqueConstraint("case_id", "seq"),
    )
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id"), index=True)
    seq: Mapped[int]
    at: Mapped[int]
    sender: Mapped[str]
    source_id: Mapped[str]
    body: Mapped[str]


class Audit(TenantRow, Base):
    __tablename__ = "audit"
    __table_args__ = (UniqueConstraint("tenant", "seq"),)
    seq: Mapped[int]
    case_id: Mapped[str | None] = mapped_column(ForeignKey("cases.id"), index=True)
    at: Mapped[int]
    title: Mapped[str]
    detail: Mapped[str]
    actor: Mapped[str]


class Operation(TenantRow, Base):
    """Outbox record and operation history are committed together."""

    __tablename__ = "operations"
    __table_args__ = (UniqueConstraint("case_id", "effect"), Index("pending", "tenant", "status", "due"))
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id"), index=True)
    effect: Mapped[str]
    payload: Mapped[str]
    kind: Mapped[str]
    status: Mapped[str]
    at: Mapped[int]
    due: Mapped[int]
    detail: Mapped[str]
    policy: Mapped[int]
    attempt: Mapped[int] = mapped_column(default=0)
    lease: Mapped[str | None]


class Reminder(TenantRow, Base):
    __tablename__ = "reminders"
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id"), unique=True)
    version: Mapped[int]
    due: Mapped[int] = mapped_column(index=True)


def query(model):
    return select(model).where(model.tenant == SCOPE)


@contextmanager
def session(write=False):
    with Session(db, expire_on_commit=False) as s, s.begin():
        if write and SQLITE:
            s.connection().exec_driver_sql("BEGIN IMMEDIATE")
        if write:
            # Deliberate tenant serialization for the pilot. No HTTP or model call under this lock.
            s.info["scope"] = s.scalar(select(Tenant).where(Tenant.id == SCOPE).with_for_update())
        yield s


def audit(s, c, title, detail, actor="Rescue agent", at=None):
    t = s.info["scope"]
    t.seq += 1
    s.add(
        Audit(
            seq=t.seq,
            case_id=c.id if c else None,
            at=at or now(),
            title=title,
            detail=detail,
            actor=actor,
        )
    )


class DemoEffect(TenantRow, Base):
    """Independent local carrier ledger for synthetic exercises only."""

    __tablename__ = "demo_effects"
    operation_id: Mapped[str] = mapped_column(unique=True)
    applied_at: Mapped[int]
    payload: Mapped[str]


class Invitation(TenantRow, Base):
    __tablename__ = "invitations"
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id"), index=True)
    expires: Mapped[int]
    used: Mapped[bool] = mapped_column(default=False)
    session_hash: Mapped[str | None] = mapped_column(unique=True)
