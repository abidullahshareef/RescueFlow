from fastapi import HTTPException
from sqlalchemy import delete, func, select

from . import engine
from .store import (
    DEMO,
    SCOPE,
    Brand,
    Case,
    Message,
    Operation,
    Reminder,
    audit,
    decrypt,
    encrypt,
    now,
    query,
    uid,
)
from .views import required

LANG = {"English": "en", "Hinglish": "hi-Latn", "Hindi": "hi", "Tamil": "ta"}
REASONS = {
    "Address issue": "ADDRESS_ISSUE",
    "Customer unreachable": "CUSTOMER_UNREACHABLE",
    "Customer denied": "CUSTOMER_DENIED",
    "Refused delivery": "REFUSED_DELIVERY",
}
PINS = [
    "110001",
    "560001",
    "560034",
    "400001",
    "600001",
    "500001",
    "700001",
    "411001",
    "122001",
    "201301",
    "380001",
]
CLOSED = {"RESOLVED", "CLOSED", "OPTED_OUT"}
ACTIONS = ["reattempt", "address_update", "prepaid", "rto"]


def context(c, b):
    d = decrypt(c.private)
    return {
        **d.get("context", {}),
        "reason": REASONS[c.reason],
        "language": LANG[c.language],
        "payment": c.payment,
        "allowed_actions": b.actions,
        "languages": [LANG[n] for n in b.languages],
        "tone": b.tone,
        "demo_pins": PINS if DEMO else [],
    }


def message(s, c, sender, text, key=None, at=None):
    idx = (
        s.scalar(select(func.max(Message.seq)).where(Message.case_id == c.id, Message.tenant == SCOPE))
        or 0
    )
    s.add(
        Message(
            id=uid(),
            case_id=c.id,
            seq=idx + 1,
            sender=sender,
            source_id=key or uid(),
            at=at or now(),
            body=encrypt(text),
        )
    )


def cancel_reminder(s, c):
    s.execute(delete(Reminder).where(Reminder.tenant == SCOPE, Reminder.case_id == c.id))


def apply(s, c, b, d):
    c.state = d["state"]
    c.language = next((k for k, v in LANG.items() if v == d["language"]), c.language)
    c.private = encrypt({**d, "policy": b.version})
    if c.state == "HUMAN_REVIEW":
        c.review_reason = d["decision"].replace("_", " ").capitalize()
    else:
        c.review_reason = ""
    if d["reply"] and not c.suppressed:
        message(s, c, "agent", d["reply"])
    audit(s, c, "Agent decision", d["decision"].replace("_", " ").capitalize())
    if d.get("action"):
        a = d["action"]
        s.add(
            Operation(
                id=uid(),
                case_id=c.id,
                effect=str(c.version),
                payload=encrypt(a),
                kind=a["kind"],
                status="QUEUED",
                at=now(),
                due=now(),
                policy=b.version,
                detail="Awaiting dispatch",
            )
        )
        audit(s, c, "Operation queued", a["kind"].replace("_", " "))
    if not c.reminded and b.reminder and c.state == "WAITING_FOR_CUSTOMER":
        s.add(Reminder(case_id=c.id, version=c.version, due=now() + 3600))


def claim(s, c, u, version, resume):
    if version != c.version:
        raise HTTPException(409, "Case changed. Refresh before continuing.")
    if c.state in CLOSED or c.suppressed:
        raise HTTPException(409, "Conversation closed")
    if c.state == "ACTION_PENDING":
        raise HTTPException(409, "Operation pending")
    if resume and (
        c.owner_id != u.id
        or s.scalar(
            query(Operation)
            .filter_by(case_id=c.id)
            .where(Operation.status.in_(["QUEUED", "DISPATCHING", "UNCERTAIN"]))
        )
    ):
        raise HTTPException(409, "Resolve outstanding work as assigned operator first")
    if not resume and c.owner_id:
        raise HTTPException(409, "This case is already assigned")
    cancel_reminder(s, c)
    c.version += 1
    c.updated = now()
    if resume:
        c.owner_id = None
        c.private = encrypt({})
        b = required(s, Brand, name=c.brand)
        audit(s, c, "Agent resumed", "Operator released the case", u.name)
        apply(s, c, b, engine.greeting(context(c, b)))
    else:
        c.owner_id = u.id
        c.state = "HUMAN_REVIEW"
        c.review_reason = c.review_reason or "Operator assistance"
        audit(s, c, "Operator assigned", "Automation paused", u.name)


def send(s, c, body, u=None, hint=None):
    sender = "operator" if u else "customer"
    stop = not u and engine.is_stop(body.text)
    if u and c.owner_id != u.id:
        raise HTTPException(403, "Take over before replying")
    old = s.scalar(
        query(Message).filter_by(case_id=c.id, source_id=body.client_message_id, sender=sender)
    )
    if old:
        if decrypt(old.body) != body.text:
            raise HTTPException(409, "This message ID was already used")
        return
    if not stop:
        if c.suppressed or c.state in CLOSED:
            raise HTTPException(409, "Conversation closed")
        if c.state == "ACTION_PENDING":
            raise HTTPException(409, "A request is pending")
        if body.version is None and decrypt(c.private).get("stage") == "confirm":
            raise HTTPException(409, "Review the latest proposal before confirming.")
        if (body.version is not None or u) and body.version != c.version:
            raise HTTPException(409, "The conversation changed. Please review the latest message.")
    if c.suppressed:
        return
    c.version += 1
    c.updated = now()
    cancel_reminder(s, c)
    message(s, c, sender, body.text, body.client_message_id)
    audit(
        s,
        c,
        "Operator reply" if u else "Customer response",
        "Message stored",
        u.name if u else "Customer",
    )
    if u:
        return
    c.contacted = True
    b = required(s, Brand, name=c.brand)
    if stop:
        c.suppressed = True
        c.owner_id = None
        c.outcome = c.outcome or "opt_out"
        apply(
            s,
            c,
            b,
            {
                "state": "OPTED_OUT",
                "decision": "Opt-out recorded",
                "language": LANG[c.language],
                "reply": "",
                "action": {"kind": "opt_out"},
            },
        )
    elif not c.owner_id and c.state != "HUMAN_REVIEW":
        if decrypt(c.private).get("policy", b.version) != b.version:
            c.private = encrypt({})
            apply(s, c, b, engine.greeting(context(c, b)))
        else:
            apply(s, c, b, engine.decide(context(c, b), body.text, hint=hint))


def ingest(s, event):
    """Canonical normalized input, shared by the demo intake and future mapped provider."""
    existing = s.scalar(query(Case).filter_by(source_id=event["source_id"]))
    if existing:
        if existing.awb != event["awb"] or existing.reason != event["reason"]:
            raise HTTPException(409, "Event identity conflict")
        return existing
    b = required(s, Brand, name=event["brand"])
    if event["reason"] not in REASONS:
        raise HTTPException(422, "Unsupported failure")
    c = Case(
        **event,
        id=uid(),
        state="CREATED",
        private=encrypt({}),
        created=now(),
        updated=now(),
        customer="••••",
        version=1,
    )
    s.add(c)
    s.flush()
    audit(s, c, "NDR received", c.reason, "Intake")
    apply(s, c, b, engine.greeting(context(c, b)))
    return c
