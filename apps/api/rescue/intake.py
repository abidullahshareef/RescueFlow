"""Validated internal import only. This is NOT a representation of the TMS webhook contract."""

import secrets
from typing import Literal

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, SecretStr

from .security import current, limit
from .store import DEMO, Case, Invitation, audit, digest, now, query, session
from .views import detail, required
from .workflow import ingest

router = APIRouter(prefix="/api/v1")


class Event(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    source_id: str = Field(min_length=1, max_length=100)
    awb: str = Field(pattern=r"^[A-Z0-9]{6,40}$")
    language: Literal["English", "Hindi", "Hinglish", "Tamil"]
    reason: Literal["Address issue", "Customer unreachable", "Customer denied", "Refused delivery"]
    priority: Literal["high", "normal"] = "normal"
    brand: str = Field(min_length=1, max_length=80)
    payment: Literal["COD", "PREPAID"] = "COD"
    cutoff: int | None = Field(default=None, gt=0, le=2147483647)


@router.post("/events/ndr")
def normalized_event(body: Event, request: Request):
    with session(True) as s:
        actor = current(s, request, ["admin"])
        existing = s.scalar(query(Case).filter_by(awb=body.awb))
        if existing and existing.source_id != body.source_id:
            raise HTTPException(409, "An existing shipment requires manual event reconciliation")
        c = ingest(s, body.model_dump())
        if not existing:
            audit(s, c, "Manual intake", "Normalized delivery exception", actor.name)
        return detail(s, c)


# The issuing service must independently check identity before calling issue().
# There is no public token issuance route.
def issue(s, case_id):
    c = required(s, Case, id=case_id)
    if c.suppressed:
        raise HTTPException(409, "Contact suppressed")
    raw = secrets.token_urlsafe(32)
    s.add(Invitation(id=digest(raw), case_id=case_id, expires=now() + 900))
    audit(s, c, "Private invitation issued", "Expires in fifteen minutes", "Identity service")
    return raw


class Exchange(BaseModel):
    token: SecretStr = Field(min_length=32, max_length=128)


@router.post("/customer/session")
def exchange(body: Exchange, request: Request, response: Response):
    limit(request, "exchange", 30)
    with session(True) as s:
        i = s.scalar(query(Invitation).filter_by(id=digest(body.token.get_secret_value()), used=False))
        if not i or i.expires <= now():
            raise HTTPException(410, "The link is invalid or expired")
        token = secrets.token_urlsafe(32)
        i.used = True
        i.expires = now() + 1800
        i.session_hash = digest(token)
        response.set_cookie(
            "rf_customer",
            token,
            path="/api/v1/customer",
            max_age=1800,
            secure=not DEMO,
            httponly=True,
            samesite="strict",
        )
        return {"conversation_id": i.case_id}


def customer_case(s, request, id):
    if not DEMO:
        match = s.scalar(
            query(Invitation).filter_by(
                session_hash=digest(request.cookies.get("rf_customer", "")), case_id=id, used=True
            )
        )
        if not match or match.expires <= now():
            raise HTTPException(403, "Verified invitation required")
    return required(s, Case, id=id)
