"""Durable, lease-fenced dispatcher. Synthetic carrier effects are isolated from real TMS."""

import asyncio
import logging

from sqlalchemy import delete

from .store import (
    DEMO,
    SCOPE,
    Brand,
    Case,
    DemoEffect,
    Login,
    Operation,
    Reminder,
    audit,
    decrypt,
    encrypt,
    now,
    query,
    session,
    uid,
)
from .views import required
from .workflow import apply, context, engine, message


def allowed(op, c, b):
    if op.kind == "opt_out":
        return c.suppressed
    return (
        c.state == "ACTION_PENDING"
        and not c.owner_id
        and not c.suppressed
        and b.version == op.policy
        and op.kind in b.actions
        and c.language in b.languages
        and str(c.version) == op.effect
    )


def reject(s, c, op, reason, status="FAILED"):
    op.status = status
    op.detail = reason
    op.at = now()
    audit(s, c, "Operation " + status.lower(), reason, "Dispatcher")
    if not c.suppressed:
        c.state = "HUMAN_REVIEW"
        c.review_reason = reason
        c.updated = now()
        c.version += 1


def claim():
    with session(True) as s:
        tenant = s.info["scope"]
        if not tenant.heartbeat or tenant.heartbeat < now() - 10:
            tenant.heartbeat = now()
            s.execute(delete(Login).where(Login.tenant == SCOPE, Login.expires < now()))
        op = s.scalar(
            query(Operation)
            .where(Operation.status.in_(["QUEUED", "DISPATCHING"]), Operation.due <= now())
            .order_by(Operation.due, Operation.id)
            .limit(1)
        )
        if op:
            c = required(s, Case, id=op.case_id)
            b = required(s, Brand, name=c.brand)
            reconcile = op.status == "DISPATCHING"
            if not reconcile and not allowed(op, c, b):
                reject(s, c, op, "Authorization changed before dispatch", "CANCELLED")
                return
            op.status = "DISPATCHING"
            op.due = now() + 45
            op.lease = uid()
            op.at = now()
            op.attempt += 1
            audit(
                s,
                c,
                "Reconciling" if reconcile else "Dispatch started",
                f"{op.kind} · {op.id}",
                "Dispatcher",
            )
            return op.id, op.lease, reconcile
        reminders = s.scalars(
            query(Reminder).where(Reminder.due <= now()).order_by(Reminder.due).limit(10)
        ).all()
        for timer in reminders:
            c = required(s, Case, id=timer.case_id)
            b = required(s, Brand, name=c.brand)
            if (
                c.state == "WAITING_FOR_CUSTOMER"
                and b.reminder
                and not c.suppressed
                and not c.owner_id
                and c.version == timer.version
                and not c.reminded
                and c.language in b.languages
            ):
                text = engine.reminder(context(c, b))
                if text:
                    c.reminded = True
                    c.state = "REMINDER_SENT"
                    c.version += 1
                    c.updated = now()
                    message(s, c, "agent", text)
                    audit(s, c, "Reminder posted", "One reminder allowance consumed")
            s.delete(timer)
        if len(reminders) == 10:
            # The next batch may also be overdue after a sleeping host resumes.
            return MORE_REMINDERS


def demo_dispatch(op_id, lease):
    if not DEMO:
        raise RuntimeError("Synthetic carrier disabled")
    with session(True) as s:
        op = required(s, Operation, id=op_id)
        if op.lease != lease or op.status != "DISPATCHING":
            return
        c = required(s, Case, id=op.case_id)
        b = required(s, Brand, name=c.brand)
        if s.scalar(query(DemoEffect).filter_by(operation_id=op.id)):
            return
        if not allowed(op, c, b):
            reject(s, c, op, "Authorization revoked", "CANCELLED")
            return
        a = decrypt(op.payload)
        ctx = context(c, b)
        if op.kind == "reattempt" and (
            a.get("date") not in engine._dates(ctx) or a.get("slot") not in engine._slots(ctx)
        ):
            reject(s, c, op, "Demo carrier · slot unavailable")
            return
        if op.kind == "address_update" and (
            a.get("pincode") not in ctx["demo_pins"] or not a.get("address") or not a.get("landmark")
        ):
            reject(s, c, op, "Demo carrier · unserviceable address")
            return
        if op.kind == "prepaid" and c.payment != "COD":
            reject(s, c, op, "Demo carrier · ineligible payment mode")
            return
        # Separate commit lets tests drop an acknowledgement after the simulated effect.
        s.add(DemoEffect(operation_id=op.id, applied_at=now(), payload=encrypt(a)))


def reconcile(op_id, lease):
    with session(True) as s:
        op = required(s, Operation, id=op_id)
        if op.lease != lease or op.status != "DISPATCHING":
            return
        c = required(s, Case, id=op.case_id)
        if not DEMO:
            reject(s, c, op, "Verified TMS integration unavailable")
            return
        effect = s.scalar(query(DemoEffect).filter_by(operation_id=op.id))
        if not effect or decrypt(effect.payload) != decrypt(op.payload):
            reject(s, c, op, "Carrier outcome requires review", "UNCERTAIN")
            return
        op.status = "CONFIRMED"
        op.detail = "Demo carrier · " + op.kind.replace("_", " ") + " confirmed"
        op.at = now()
        audit(s, c, "Operation confirmed", op.detail, "Dispatcher")
        if op.kind == "prepaid":
            c.payment = "PREPAID"
        if not c.suppressed and not c.owner_id and c.state == "ACTION_PENDING":
            c.outcome = op.kind
            c.version += 1
            c.updated = now()
            b = required(s, Brand, name=c.brand)
            apply(s, c, b, engine.receipt(context(c, b), decrypt(effect.payload)))


MORE_REMINDERS = object()


def tick():
    item = claim()
    if item is MORE_REMINDERS:
        return True
    if item:
        op_id, lease, uncertain = item
        if DEMO and not uncertain:
            demo_dispatch(op_id, lease)
        reconcile(op_id, lease)
    return bool(item)


async def run(wake: asyncio.Event | None = None):
    while True:
        if wake is not None:
            await wake.wait()
            wake.clear()
        try:
            while await asyncio.to_thread(tick):
                pass
            # Free hosts sleep. A health probe must not keep PostgreSQL awake.
            await asyncio.sleep(0.5)
        except Exception as exc:  # noqa: BLE001 -- the worker must keep running after individual failures
            logging.getLogger(__name__).error("Worker cycle failed (%s). Retrying.", type(exc).__name__)
            await asyncio.sleep(5)
            if wake is not None:
                wake.set()


if __name__ == "__main__":
    from .bootstrap import init

    init()
    asyncio.run(run())
