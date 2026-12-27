import asyncio
import os
from contextlib import asynccontextmanager
from datetime import date as Date
from typing import Literal

from fastapi import APIRouter, FastAPI, HTTPException, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, ConfigDict, Field, SecretStr
from sqlalchemy import func

from . import bootstrap, engine, intake, integration
from . import security as auth
from . import views as view
from . import workflow as flow
from .store import DEMO, SCOPE, Brand, Case, Login, Tenant, User, audit, iso, query, session


@asynccontextmanager
async def lifespan(app):
    bootstrap.init()
    task = None
    mode = os.getenv("RESCUE_WORKER")
    app.state.wake = asyncio.Event() if mode == "on_demand" else None
    if mode != "external":
        from .worker import run

        if app.state.wake:
            app.state.wake.set()
        task = asyncio.create_task(run(app.state.wake))
    try:
        yield
    finally:
        if task:
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)


app = FastAPI(title="RescueFlow", lifespan=lifespan, docs_url=None, redoc_url=None)
api = APIRouter(prefix="/api/v1")


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Credentials(Input):
    email: str = Field(max_length=254)
    password: SecretStr = Field(max_length=512)


class Demo(Input):
    role: Literal["admin", "operator", "viewer"]


class Version(Input):
    version: int = Field(ge=1)


class Policy(Version):
    name: str
    tone: Literal["formal", "friendly", "concise"]
    actions: list[Literal["rto", "prepaid", "reattempt", "address_update"]] = Field(max_length=4)
    languages: list[Literal["English", "Hindi", "Hinglish", "Tamil"]] = Field(min_length=1, max_length=4)
    reminder: bool


class Turn(Input):
    text: str = Field(min_length=1, max_length=1600)
    client_message_id: str = Field(min_length=1, max_length=120)
    version: int | None = None


@app.middleware("http")
async def security(request: Request, call_next):
    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        if not auth.safe_origin(request):
            return JSONResponse({"detail": "Origin denied"}, 403)
        if int(request.headers.get("content-length", "0")) > 16384 or len(await request.body()) > 16384:
            return JSONResponse({"detail": "Request too large"}, 413)
        if (
            not request.url.path.endswith("/logout")
            and request.headers.get("content-type", "").split(";")[0] != "application/json"
        ):
            return JSONResponse({"detail": "Expected JSON"}, 415)
    result = await call_next(request)
    wake = getattr(request.app.state, "wake", None)
    if wake and request.url.path.startswith("/api/v1/") and result.status_code < 300:
        wake.set()
    result.headers["Cache-Control"] = "no-store, no-transform"
    return result


@app.exception_handler(RequestValidationError)
async def invalid(req, exc):
    return JSONResponse({"detail": "Check your input and try again."}, 422)


@app.get("/health/live")
def live():
    return {"status": "ok"}


@app.get("/health/ready")
def ready():
    with session() as s:
        if not s.get(Tenant, SCOPE):
            raise HTTPException(503, "Storage not initialized")
    if auth.redis:
        auth.redis.ping()
    return {"status": "ready", "demo": DEMO}


@api.get("/config")
def config(request: Request):
    with session() as s:
        u = auth.current(s, request, optional=True)
        return {"demo": DEMO, "user": view.user_view(u) if u else None}


@api.get("/me")
def me(request: Request):
    with session() as s:
        return view.user_view(auth.current(s, request))


@api.post("/login")
def signin(request: Request, response: Response, body: Credentials):
    auth.limit(request, "login", 10)
    with session() as s:
        user = s.scalar(query(User).filter_by(email=body.email.lower()))
        if not auth.verify_password(user, body.password.get_secret_value()):
            raise HTTPException(401, "Invalid sign-in")
    with session(True) as s:
        user = view.required(s, User, id=user.id, active=True)
        auth.login(s, request, response, user)
        audit(s, None, "Signed in", user.role, user.name)
        return view.user_view(user)


@api.post("/demo")
def demo(request: Request, response: Response, body: Demo):
    if not DEMO:
        raise HTTPException(404, "Demo disabled")
    auth.limit(request, "demo", 120)
    with session(True) as s:
        user = view.required(s, User, role=body.role, active=True)
        auth.login(s, request, response, user)
        return view.user_view(user)


@api.post("/logout")
def logout(request: Request, response: Response):
    with session(True) as s:
        old = s.scalar(query(Login).filter_by(id=auth.token_id(request)))
        if old:
            s.delete(old)
    response.delete_cookie(auth.COOKIE)
    return {"ok": True}


@api.get("/events")
def events(request: Request):
    with session() as s:
        auth.current(s, request)

    async def stream():
        cursor = request.headers.get("last-event-id")
        for i in range(75):
            with session() as s:
                if not auth.current(s, request, optional=True):
                    return
                seq = str(s.get(Tenant, SCOPE).seq)
            if seq != cursor:
                yield f"id: {seq}\ndata: {{}}\n\n"
                cursor = seq
            elif i % 10 == 0:
                yield ": alive\n\n"
            await asyncio.sleep(1)

    return StreamingResponse(
        stream(), media_type="text/event-stream", headers={"X-Accel-Buffering": "no"}
    )


@api.get("/shipments")
def queue(
    request: Request,
    search: str = "",
    brand: str = "",
    state: str = "",
    reason: str = "",
    language: str = "",
    owner: str = "",
    sort: str = "cutoff",
    limit: int = Query(10, ge=1, le=200),
    offset: int = Query(0, ge=0),
    date: Date | None = None,
    priority: str = "",
):
    with session() as s:
        auth.current(s, request)
        return view.queue(
            s, search, brand, state, reason, language, owner, sort, limit, offset, date, priority
        )


@api.get("/shipments/{awb}")
def shipment(awb: str, request: Request):
    with session() as s:
        auth.current(s, request)
        return view.detail(s, view.required(s, Case, awb=awb.replace(" ", "").upper()))


@api.get("/overview")
def overview(request: Request, brand: str = "", hours: int = Query(8, ge=1, le=8760)):
    with session() as s:
        auth.current(s, request)
        return view.stats(s, brand, hours)


@api.get("/brands")
def brands(request: Request):
    with session() as s:
        auth.current(s, request)
        return [view.brand_view(b) for b in s.scalars(query(Brand).order_by(Brand.name))]


@api.put("/brands/{name}")
def policy(request: Request, name: str, body: Policy):
    with session(True) as s:
        u = auth.current(s, request, ["admin"])
        b = view.required(s, Brand, name=name)
        if name != body.name or b.version != body.version:
            raise HTTPException(409, "Policy changed. Refresh first.")
        b.reminder = body.reminder
        b.actions = list(dict.fromkeys(body.actions))
        b.languages = list(dict.fromkeys(body.languages))
        b.tone = body.tone
        b.version += 1
        audit(s, None, "Brand policy updated", f"{name} · revision {b.version}", u.name)
        return view.brand_view(b)


@api.get("/audit")
def journal(request: Request):
    with session() as s:
        auth.current(s, request)
        return view.journal(s)


@api.get("/agents")
def monitor(request: Request):
    with session() as s:
        auth.current(s, request)
        states = dict(
            s.execute(query(Case).with_only_columns(Case.state, func.count()).group_by(Case.state)).all()
        )
        return {
            "worker_at": iso(s.get(Tenant, SCOPE).heartbeat),
            "states": states,
            "operations": view.operations(s),
            "runs": view.journal(s, agent=True),
        }


@api.get("/conversations/{id}")
def conversation(id: str, request: Request):
    with session() as s:
        auth.current(s, request)
        return view.detail(s, view.required(s, Case, id=id))


@api.post("/conversations/{id}/messages")
def reply(id: str, request: Request, body: Turn):
    with session(True) as s:
        u = auth.current(s, request, ["admin", "operator"])
        c = view.required(s, Case, id=id)
        flow.send(s, c, body, u)
        return view.detail(s, c)


@api.post("/conversations/{id}/{command}")
def assign(id: str, command: Literal["takeover", "resume"], request: Request, body: Version):
    with session(True) as s:
        u = auth.current(s, request, ["admin", "operator"])
        c = view.required(s, Case, id=id)
        flow.claim(s, c, u, body.version, command == "resume")
        return view.detail(s, c)


@api.get("/customer/{id}")
def customer(id: str, request: Request):
    with session() as s:
        return view.detail(s, intake.customer_case(s, request, id), True)


@api.post("/customer/{id}/messages")
async def inbound(id: str, request: Request, body: Turn):
    hint = None
    version = None
    if not engine.is_stop(body.text):
        auth.limit(request, "messages", 120)
        with session() as s:
            c = intake.customer_case(s, request, id)
            version = c.version
            ctx = flow.context(c, view.required(s, Brand, name=c.brand))
        if c.state in {"WAITING_FOR_CUSTOMER", "REMINDER_SENT"}:
            hint = await engine.infer_hint(ctx, body.text)
    with session(True) as s:
        c = intake.customer_case(s, request, id)
        flow.send(s, c, body, hint=hint if hint and c.version == version else None)
        return view.detail(s, c, True)


app.include_router(api)

app.include_router(integration.router)
app.include_router(intake.router)
