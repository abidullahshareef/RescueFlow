import os
import secrets
import threading
import time
from urllib.parse import urlparse

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import HTTPException
from redis import Redis

from .store import DEMO, SCOPE, Login, User, digest, now, query

password_hasher = PasswordHasher()
COOKIE = "rescue_session"
origin = os.getenv("RESCUE_ORIGIN", "").rstrip("/")
redis = Redis.from_url(os.environ["REDIS_URL"], socket_timeout=1) if os.getenv("REDIS_URL") else None
buckets = {}
lock = threading.Lock()


def limit(request, name, cap):
    ip = request.client.host if request.client else "local"
    key = "rate:" + digest(f"{SCOPE}:{ip}:{name}:{int(time.time()) // 60}")
    if redis:
        count = redis.pipeline().incr(key).expire(key, 65).execute()[0]
    else:
        with lock:
            if len(buckets) > 1000:
                for old in [k for k, v in buckets.items() if time.time() - v[1] > 65]:
                    del buckets[old]
            count = buckets.get(key, (0,))[0] + 1
            buckets[key] = (count, time.time())
    if count > cap:
        raise HTTPException(
            429, "Too many attempts. Try again in a minute.", headers={"Retry-After": "60"}
        )


def safe_origin(request):
    sent = request.headers.get("origin")
    if request.headers.get("sec-fetch-site") == "cross-site":
        return False
    if not sent:
        return True
    if origin:
        return sent == origin
    if not DEMO:
        return False
    parsed = urlparse(sent)
    return parsed.netloc in {
        request.headers.get("host"),
        request.headers.get("x-forwarded-host"),
    } and parsed.scheme in {"http", "https"}


def login(s, request, response, u):
    token = secrets.token_urlsafe(32)
    old = s.scalar(query(Login).where(Login.id == token_id(request)))
    if old:
        s.delete(old)
    s.add(Login(id=digest(token), user_id=u.id, expires=now() + 28800, seen=now()))
    response.set_cookie(
        COOKIE,
        token,
        max_age=28800,
        httponly=True,
        samesite="strict",
        secure=not DEMO or origin.startswith("https://"),
    )


def verify_password(u, provided):
    if not u or not u.active or not u.password:
        return False
    try:
        return password_hasher.verify(u.password, provided)
    except VerificationError:
        return False


def token_id(request):
    return digest(request.cookies.get(COOKIE, ""))


def current(s, request, roles=None, optional=False):
    if hasattr(request.state, "neon_user"):
        uid = request.state.neon_user
        user = s.scalar(query(User).filter_by(id=uid, active=True)) if uid else None
        if not user and not optional:
            raise HTTPException(401, "Sign in to continue")
        if user and roles and user.role not in roles:
            raise HTTPException(403, "Your role cannot perform this action")
        return user
    auth = s.scalar(query(Login).filter_by(id=token_id(request)))
    user = None
    if auth and auth.expires > now() and auth.seen > now() - 1800:
        user = s.scalar(query(User).filter_by(id=auth.user_id, active=True))
    if not user:
        if optional:
            return None
        raise HTTPException(401, "Sign in to continue")
    if auth.seen < now() - 120 and not request.url.path.endswith("/events"):
        auth.seen = now()
    if roles and user.role not in roles:
        raise HTTPException(403, "Your role cannot perform this action")
    return user
