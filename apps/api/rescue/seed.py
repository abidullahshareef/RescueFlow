"""Synthetic records only. Never called in live mode."""

from random import Random

from . import engine
from .store import DEMO, Brand, Case, Message, Operation, Reminder, User, audit, encrypt, now, uid
from .workflow import ACTIONS, LANG, REASONS, context

BRANDS = ["Orbit", "Terrain", "Arden", "Petal", "Sola", "Zest"]
EXAMPLES = [
    ("0193", 0, "Hinglish", "Landmark unclear", 8),
    ("0162", 3, "Tamil", "Payment dispute", 13),
    ("0150", 1, "Hindi", "Slot unavailable", 18),
    ("0146", 2, "English", "Identity check", 28),
    ("0142", 0, "Hindi", "PIN mismatch", 58),
    ("0122", 3, "English", "Return approval", 73),
]


def seed(s):
    assert DEMO
    rng = Random(217)
    users = []
    for role, name in [("operator", "Ravi S."), ("admin", "Aditi Rao"), ("viewer", "Priya Das")]:
        users.append(User(id=uid(), email=f"{role}@demo.invalid", role=role, name=name))
    brands = [
        Brand(name=name, actions=ACTIONS, languages=list(LANG), tone="concise", version=1)
        for name in BRANDS
    ]
    s.add_all([*users, *brands])
    s.flush()
    start = now()
    rows = []
    records = []
    journal = []
    for i in range(1900):
        b = brands[i % 6] if i < 6 else rng.choice(brands)
        awb = str(1000 + i)
        reason = rng.choices(range(4), weights=[35, 40, 10, 15])[0]
        language = rng.choices(list(LANG), weights=[44, 21, 25, 10])[0]
        age = rng.randrange(50, 28750) if i < 1248 else rng.randrange(28801, 30 * 86400)
        review = ""
        remaining = rng.randint(80, 300)
        state = (
            "RESOLVED" if rng.random() < (0.54 + 0.16 * (1 - age / 28800)) else "WAITING_FOR_CUSTOMER"
        )
        if age > 28800:
            state = rng.choice(["CLOSED", "RESOLVED"])
        if i < 6:
            awb, reason, language, review, remaining = EXAMPLES[i]
            state = "HUMAN_REVIEW"
            age = 900 + i * 52
        elif i == 6:
            awb, reason, language, b, age, state = (
                "0274",
                1,
                "English",
                brands[0],
                26,
                "WAITING_FOR_CUSTOMER",
            )
        elif i < 19:
            state = "HUMAN_REVIEW"
            review = "Needs review"
        failed = i in (7, 11, 14)
        updated = min(start - 5, start - age + rng.randrange(30, 1400))
        outcome = "reattempt" if state == "RESOLVED" else None
        c = Case(
            id=uid(),
            source_id="fixture-" + awb,
            awb="DLV8274" + awb,
            brand=b.name,
            reason=list(REASONS)[reason],
            review_reason=review,
            owner_id=users[0].id if i == 2 else None,
            language=language,
            state=state,
            priority="high" if remaining < 60 else "normal",
            created=start - age,
            cutoff=start + 60 * remaining if not outcome and state != "CLOSED" else None,
            updated=updated,
            contacted=state not in {"WAITING_FOR_CUSTOMER", "CLOSED"},
            customer="•••• " + awb,
            payment="COD",
            version=1,
            outcome=outcome,
            private=encrypt({}),
        )
        entry = engine.greeting(context(c, b))
        c.private = encrypt({**entry, "policy": 1})
        chat = [entry["reply"]]
        if i == 0:
            chat = [
                "Delivery address incomplete hai. Kya aap koi paas ka landmark bata sakte hain?",
                "I’m near the metro station.",
                "Station ka kaunsa gate sabse paas hai?",
                "Gate 2 ya 3, sure nahi hoon. Can you call?",
            ]
        elif state == "HUMAN_REVIEW":
            chat += ["I need help from a person."]
        elif state == "RESOLVED":
            chat += [
                "Please reschedule this delivery.",
                "Your new delivery attempt was confirmed in the demo carrier record.",
            ]
        for seq, text in enumerate(chat):
            records.append(
                Message(
                    case_id=c.id,
                    seq=seq + 1,
                    sender="agent" if seq % 2 == 0 else "customer",
                    at=c.created + (updated - c.created) * seq // max(1, len(chat) - 1),
                    source_id=uid(),
                    body=encrypt(text),
                )
            )
        journal.append((c, "NDR received", c.reason, "Demo intake", c.created))
        journal.append((c, "Conversation opened", "Greeting stored", "Rescue agent", c.created))
        if state == "HUMAN_REVIEW":
            journal.append((c, "Automation paused", review, "Rescue agent", c.updated))
        if outcome or failed:
            detail = (
                "Demo carrier · reattempt confirmed" if outcome else "Demo carrier · slot unavailable"
            )
            journal.append(
                (
                    c,
                    "Reattempt confirmed" if outcome else "Reattempt failed",
                    detail,
                    "Rescue agent",
                    c.updated,
                )
            )
            records.append(
                Operation(
                    case_id=c.id,
                    kind="reattempt",
                    effect="historical",
                    payload=encrypt({}),
                    status="CONFIRMED" if outcome else "FAILED",
                    at=c.updated,
                    due=c.updated,
                    detail=detail,
                    policy=1,
                    attempt=1,
                )
            )
        if state == "WAITING_FOR_CUSTOMER":
            records.append(Reminder(case_id=c.id, version=1, due=start + 3600 + i))
        rows.append(c)
    s.add_all(rows)
    s.flush()
    for args in journal:
        audit(s, *args)
    s.add_all(records)
    s.info["scope"].seeded = True
