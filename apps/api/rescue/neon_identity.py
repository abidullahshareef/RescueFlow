"""Neon Auth bridge for the hosted synthetic workspace only."""

import hashlib

import httpx
from fastapi import HTTPException, Request, Response
from fastapi.responses import JSONResponse
from pydantic import Field

from . import security, store, views
from .main import Credentials

BASE = "https://ep-spring-forest-br4bhk1k.neonauth.c-6.ap-southeast-1.aws.neon.tech/neondb/auth"
COOKIE = "__Secure-neon-auth.session_token"


class Registration(Credentials):
    name: str = Field(min_length=1, max_length=60)


async def neon(path, token=None, data=None):
    try:
        async with httpx.AsyncClient(timeout=15, headers={"Origin": security.origin}) as client:
            return await client.request(
                "GET" if data is None else "POST",
                BASE + "/" + path,
                cookies={COOKIE: token} if token else None,
                json=data,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(503, "Sign-in service unavailable. Please retry.") from exc


def operator(identity):
    uid = hashlib.sha256(identity["id"].encode()).hexdigest()
    with store.session(True) as s:
        user = s.scalar(store.query(store.User).filter_by(id=uid))
        if not user:
            user = store.User(
                id=uid, email=uid + "@account.invalid", name=identity["name"][:60], role="operator"
            )
            s.add(user)
        return user


def install(app):
    @app.post("/api/v1/account/{action}")
    async def account(action: str, request: Request, response: Response, body: Registration):
        if action not in {"sign-up", "sign-in"}:
            raise HTTPException(404)
        security.limit(request, "account", 30)
        payload = {"email": body.email, "password": body.password.get_secret_value()}
        if action == "sign-up":
            payload["name"] = body.name
        result = await neon(action + "/email", data=payload)
        token = result.cookies.get(COOKIE)
        if result.status_code != 200 or not token:
            raise HTTPException(
                400,
                "Check your email and password."
                if action == "sign-in"
                else "Unable to register. Check your details or sign in with an existing account.",
            )
        response.set_cookie(
            "__Host-rf", token, secure=True, httponly=True, samesite="lax", max_age=604800
        )
        return views.user_view(operator(result.json()["user"]))

    @app.middleware("http")
    async def identity(request, call_next):
        path = request.scope["path"].removeprefix("/pilot")
        request.scope["path"] = path
        if path.rstrip("/") in {"/api/v1/demo", "/api/v1/login"}:
            return JSONResponse({}, 404)
        token = request.cookies.get("__Host-rf")
        request.state.neon_user = None
        if (
            token
            and path.startswith("/api/v1/")
            and not path.startswith(("/api/v1/account/", "/api/v1/customer/"))
        ):
            try:
                if (
                    path == "/api/v1/logout"
                    and request.method == "POST"
                    and security.safe_origin(request)
                ):
                    await neon("sign-out", token, {})
                    response = JSONResponse({"ok": True})
                    response.delete_cookie("__Host-rf", secure=True, httponly=True)
                    return response
                result = await neon("get-session", token)
                if result.status_code >= 500 or result.status_code == 429:
                    return JSONResponse({"detail": "Session unavailable. Please retry."}, 503)
                session = result.json() if result.is_success else None
                if session and session.get("user"):
                    request.state.neon_user = operator(session["user"]).id
            except HTTPException:
                return JSONResponse({"detail": "Session unavailable. Please retry."}, 503)
        return await call_next(request)
