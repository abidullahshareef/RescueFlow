from collections import Counter

from fastapi import HTTPException
from sqlalchemy import func, select

from .store import DEMO, SCOPE, Audit, Case, Message, Operation, User, decrypt, iso, now, query


def required(s, model, **filters):
    row = s.scalar(query(model).filter_by(**filters))
    if not row:
        raise HTTPException(404, "Record not found")
    return row


def user_view(u):
    return {"id": u.id, "name": u.name, "role": u.role, "demo": DEMO}


def brand_view(b):
    return {
        field: getattr(b, field)
        for field in ("name", "tone", "actions", "languages", "reminder", "version")
    }


def shipment(c, owner=None):
    return {
        "awb": c.awb,
        "brand": c.brand,
        "reason": c.reason,
        "review_reason": c.review_reason,
        "language": c.language,
        "owner": owner,
        "state": c.state,
        "priority": c.priority,
        "created_at": iso(c.created),
        "cutoff": iso(c.cutoff),
        "updated_at": iso(c.updated),
        "customer": c.customer,
        "payment": c.payment,
        "outcome": c.outcome,
        "version": c.version,
        "conversation_id": c.id,
    }


def operations(s, c=None):
    q = (
        query(Operation)
        .add_columns(Case.awb)
        .join(Case, Operation.case_id == Case.id)
        .where(Case.tenant == SCOPE)
    )
    if c:
        q = q.where(Operation.case_id == c.id)
    return [
        {"id": o.id, "awb": awb, "kind": o.kind, "status": o.status, "at": iso(o.at), "detail": o.detail}
        for o, awb in s.execute(q.order_by(Operation.at.desc()).limit(200))
    ]


def journal(s, c=None, agent=False):
    q = (
        query(Audit)
        .add_columns(Case.awb)
        .outerjoin(Case, (Audit.case_id == Case.id) & (Case.tenant == SCOPE))
    )
    if c:
        q = q.where(Audit.case_id == c.id)
    if agent:
        q = q.where(Audit.actor == "Rescue agent")
    q = q.order_by(Audit.at.desc(), Audit.seq.desc())
    return [
        {"at": iso(a.at), "title": a.title, "detail": a.detail, "id": a.id, "actor": a.actor, "awb": awb}
        for a, awb in s.execute(q if c else q.limit(300))
    ]


def detail(s, c, customer=False):
    row = shipment(c, required(s, User, id=c.owner_id).name if c.owner_id and not customer else None)
    if customer:
        row.update(awb="•••• " + c.awb[-4:], customer="", review_reason="", priority="normal")
    info = decrypt(c.private)
    msgs = [
        {"id": m.id, "sender": m.sender, "at": iso(m.at), "text": decrypt(m.body)}
        for m in s.scalars(query(Message).where(Message.case_id == c.id).order_by(Message.seq))
    ]
    stage = info.get("stage", "start")
    if c.state == "HUMAN_REVIEW":
        stage = "review"
    if c.suppressed or c.state in {"CLOSED", "RESOLVED"}:
        stage = "closed"
    if c.state == "ACTION_PENDING":
        stage = "pending"
    choices = info.get("suggestions", []) if stage not in {"pending", "closed", "review"} else []
    suggestion = None
    if not customer and c.state == "HUMAN_REVIEW":
        from . import engine
        from .workflow import LANG, REASONS

        suggestion = engine.suggestion({"reason": REASONS[c.reason], "language": LANG[c.language]})
    return dict(
        **row,
        messages=msgs,
        timeline=[] if customer else journal(s, c)[::-1],
        operations=[] if customer else operations(s, c),
        suggestion=suggestion,
        choices=choices,
        stage=stage,
        proposal=info.get("proposal") if customer and stage == "confirm" else None,
    )


def queue(s, search, brand, state, reason, language, owner, sort, limit, offset, date, priority):
    q = query(Case)
    for name, value in {
        "brand": brand,
        "state": state,
        "reason": reason,
        "language": language,
        "priority": priority,
    }.items():
        if value and value.lower() != "all":
            q = q.where(getattr(Case, name) == value)
    if search:
        q = q.where(Case.awb.contains(search.replace(" ", "").upper(), autoescape=True))
    if date:
        start = int((date.toordinal() - 719163) * 86400) - 19800
        q = q.where(Case.created >= start, Case.created < start + 86400)
    counts = Counter()
    for actor, level, n in s.execute(
        q.with_only_columns(Case.owner_id, Case.priority, func.count()).group_by(
            Case.owner_id, Case.priority
        )
    ):
        counts["claimed" if actor else "unassigned"] += n
        if level == "high":
            counts["urgent"] += n
    uncertain = s.scalar(
        q.where(
            Case.id.in_(
                select(Operation.case_id).where(
                    Operation.tenant == SCOPE, Operation.status == "UNCERTAIN"
                )
            )
        ).with_only_columns(func.count(Case.id))
    )
    if owner == "claimed":
        q = q.where(Case.owner_id.is_not(None))
    if owner == "unassigned":
        q = q.where(Case.owner_id.is_(None))
    ordering = {"newest": Case.created.desc(), "oldest": Case.created.asc()}.get(
        sort, Case.cutoff.asc().nulls_last()
    )
    rows = s.execute(
        q.add_columns(User.name)
        .outerjoin(User, (Case.owner_id == User.id) & (User.tenant == SCOPE))
        .order_by(ordering, Case.id)
        .offset(offset)
        .limit(limit)
    )
    return {
        "items": [shipment(c, name) for c, name in rows],
        "total": counts[owner]
        if owner in ("claimed", "unassigned")
        else counts["claimed"] + counts["unassigned"],
        "claimed": counts["claimed"],
        "unassigned": counts["unassigned"],
        "urgent": counts["urgent"],
        "uncertain": uncertain,
    }


def stats(s, brand, hours):
    end = now()
    start = end - hours * 3600
    q = query(Case).where(Case.created >= start, Case.created <= end)
    if brand and brand.lower() != "all":
        q = q.where(Case.brand == brand)
    failures = (
        select(Operation.case_id, func.count(Operation.id).label("failed"))
        .where(Operation.tenant == SCOPE, Operation.status == "FAILED")
        .group_by(Operation.case_id)
        .subquery()
    )
    data = s.execute(
        q.outerjoin(failures, failures.c.case_id == Case.id).with_only_columns(
            func.coalesce(failures.c.failed, 0).label("failed"),
            Case.brand,
            Case.state,
            Case.language,
            Case.reason,
            Case.contacted,
            Case.created,
            Case.updated,
            Case.outcome,
        )
    ).all()
    durations = [r.updated - r.created for r in data if r.state == "RESOLVED"]
    count = 48
    buckets = [
        {"at": iso(start + i * hours * 3600 // count), "total": 0, "rescued": 0} for i in range(count)
    ]
    brands = {}
    flows = {}
    for r in data:
        item = brands.setdefault(r.brand, {"name": r.brand, "total": 0, "rescued": 0})
        bucket = buckets[min(count - 1, (r.created - start) * count // (hours * 3600))]
        bucket["contacted"] = bucket.get("contacted", 0) + int(r.contacted)
        bucket["failed"] = bucket.get("failed", 0) + r.failed
        if r.state == "RESOLVED":
            bucket["resolved"] = bucket.get("resolved", 0) + 1
            bucket["seconds"] = bucket.get("seconds", 0) + r.updated - r.created
        outcome = {
            "HUMAN_REVIEW": "Review",
            "OPTED_OUT": "Opted out",
        }.get(r.state, "Other")
        if r.outcome == "reattempt":
            outcome = "Reattempt set"
        flows.setdefault(r.language, Counter())[outcome] += 1
        for target in (item, bucket):
            target["total"] += 1
            target["rescued"] += int(r.outcome == "reattempt")
    for bucket in buckets:
        for key in ("contacted", "failed", "resolved"):
            bucket.setdefault(key, 0)
        seconds = bucket.pop("seconds", 0)
        bucket["average_minutes"] = (
            round(seconds / bucket["resolved"] / 60, 1) if bucket["resolved"] else None
        )
    return {
        "language_outcomes": flows,
        "as_of": iso(end),
        "total": len(data),
        "rescued": sum(i["rescued"] for i in buckets),
        "buckets": buckets,
        "contacted": sum(r.contacted for r in data),
        "resolved": len(durations),
        "failed": sum(r.failed for r in data),
        "average_minutes": round(sum(durations) / len(durations) / 60, 1) if durations else None,
        "reasons": Counter(r.reason for r in data),
        "languages": Counter(r.language for r in data),
        "brands": list(brands.values()),
    }
