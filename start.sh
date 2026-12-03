#!/usr/bin/env bash
set -e

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "Starting AI Study Assistant Backend on http://127.0.0.1:8000 ..."
cd "$ROOT_DIR/backend"
if [ -d "/opt/ai_study_venv" ]; then
  PYTHON_BIN="/opt/ai_study_venv/bin/python"
elif [ -d ".venv" ]; then
  PYTHON_BIN=".venv/bin/python"
else
  PYTHON_BIN="python3"
fi

"$PYTHON_BIN" -m uvicorn app.main:app --host 0.0.0.0 --port 8000 &
BACKEND_PID=$!

echo "Starting AI Study Assistant Frontend on http://127.0.0.1:3000 ..."
cd "$ROOT_DIR/frontend"
if [ -d "/opt/next_swc/node_modules" ]; then
  export NODE_PATH="/opt/next_swc/node_modules"
fi
node ./node_modules/next/dist/bin/next start -p 3000 &
FRONTEND_PID=$!

trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null || true" EXIT
wait $BACKEND_PID $FRONTEND_PID
