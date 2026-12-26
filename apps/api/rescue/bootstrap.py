from sqlalchemy.exc import IntegrityError

from .store import DEMO, SCOPE, Brand, Tenant, User, cipher, query, session


def init():
    cipher()
    try:
        with session() as s:
            if not s.get(Tenant, SCOPE):
                s.add(Tenant(id=SCOPE))
    except IntegrityError:
        pass
    with session(True) as s:
        if DEMO and not s.info["scope"].seeded:
            from .seed import seed

            seed(s)


if __name__ == "__main__":
    import argparse
    import getpass

    from .security import password_hasher

    parser = argparse.ArgumentParser()
    parser.add_argument("email")
    parser.add_argument("name")
    parser.add_argument("role", choices=("admin", "operator", "viewer"))
    parser.add_argument(
        "--brand", help="Optionally initialize a brand with all carrier actions disabled"
    )
    args = parser.parse_args()
    if DEMO:
        parser.error("Staff accounts require non-demo mode")
    init()
    secret = getpass.getpass("Password (minimum 14 characters): ")
    if len(secret) < 14:
        parser.error("Password too short")
    with session(True) as s:
        if args.brand and not s.scalar(query(Brand).filter_by(name=args.brand)):
            s.add(Brand(name=args.brand, languages=["English"], actions=[], reminder=False))
        s.add(
            User(
                email=args.email.lower(),
                name=args.name,
                role=args.role,
                password=password_hasher.hash(secret),
            )
        )
