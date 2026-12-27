"""Isolated Vercel interview demo. Never use a private database or external messaging."""

import os
import secrets
import tempfile

if os.getenv("RESCUE_PRIVATE") == "1" or os.getenv("API_ORIGIN"):
    raise RuntimeError("Remove the demo service rewrite when using an external private API.")

for name in ("REDIS_URL", "RESCUE_MODEL_URL", "RESCUE_MODEL_KEY", "RESCUE_MODEL_NAME", "ENABLE_EVAL"):
    os.environ.pop(name, None)
os.environ.update(
    RESCUE_DEMO="true",
    RESCUE_SECRET=secrets.token_hex(32),
    DATABASE_URL="sqlite:///" + tempfile.mkdtemp(prefix="rf-") + "/demo.db",
    RESCUE_WORKER="on_demand",
    RESCUE_ORIGIN="https://rescueflow-theta.vercel.app",
)
from rescue import bootstrap, neon_identity, store
from rescue.main import app

store.Base.metadata.create_all(store.db)
bootstrap.init()


neon_identity.install(app)
