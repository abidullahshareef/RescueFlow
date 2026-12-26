#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
pnpm install --frozen-lockfile
(cd apps/api && uv sync --frozen --python 3.12)
