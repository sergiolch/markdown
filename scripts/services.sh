#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"
RUN_DIR="$ROOT_DIR/.run"
LOG_DIR="$RUN_DIR/logs"

HOST="${HOST:-127.0.0.1}"
BACKEND_PORT="${BACKEND_PORT:-8000}"
FRONTEND_PORT="${FRONTEND_PORT:-5500}"

BACKEND_URL="http://$HOST:$BACKEND_PORT"
FRONTEND_URL="http://$HOST:$FRONTEND_PORT"
BACKEND_PID_FILE="$RUN_DIR/backend.pid"
FRONTEND_PID_FILE="$RUN_DIR/frontend.pid"
BACKEND_LOG="$LOG_DIR/backend.log"
FRONTEND_LOG="$LOG_DIR/frontend.log"
BACKEND_PYTHON="$BACKEND_DIR/.venv/bin/python"

mkdir -p "$LOG_DIR"

usage() {
  cat <<EOF
Usage: $0 [start|stop|restart|status|logs]

Commands:
  start    Start backend and frontend if they are not already running.
  stop     Stop services started by this script.
  restart  Stop and start both services.
  status   Show service health and managed process ids.
  logs     Show the latest backend and frontend logs.

Environment overrides:
  HOST=$HOST
  BACKEND_PORT=$BACKEND_PORT
  FRONTEND_PORT=$FRONTEND_PORT
EOF
}

require_command() {
  local command_name="$1"

  if ! command -v "$command_name" >/dev/null 2>&1; then
    echo "Missing required command: $command_name" >&2
    exit 1
  fi
}

read_pid() {
  local pid_file="$1"

  if [[ -f "$pid_file" ]]; then
    tr -d '[:space:]' < "$pid_file"
  fi
}

pid_running() {
  local pid_file="$1"
  local pid

  pid="$(read_pid "$pid_file")"
  [[ -n "$pid" && "$pid" =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null
}

url_ok() {
  local url="$1"

  curl -fsS --max-time 2 "$url" >/dev/null 2>&1
}

wait_for_url() {
  local name="$1"
  local url="$2"

  for _ in {1..50}; do
    if url_ok "$url"; then
      echo "$name is running at $url"
      return 0
    fi
    sleep 0.2
  done

  echo "$name did not become healthy at $url. Check logs in $LOG_DIR." >&2
  return 1
}

service_status() {
  local name="$1"
  local url="$2"
  local pid_file="$3"
  local pid

  pid="$(read_pid "$pid_file")"

  if url_ok "$url"; then
    if pid_running "$pid_file"; then
      echo "$name: running at $url (pid $pid)"
    else
      echo "$name: running at $url (not managed by $0)"
    fi
    return 0
  fi

  if pid_running "$pid_file"; then
    echo "$name: process $pid is running, but $url is not responding"
    return 1
  fi

  echo "$name: stopped"
  return 1
}

start_backend() {
  require_command curl

  if url_ok "$BACKEND_URL/health"; then
    service_status "Backend" "$BACKEND_URL/health" "$BACKEND_PID_FILE" || true
    return 0
  fi

  if [[ ! -x "$BACKEND_PYTHON" ]]; then
    cat >&2 <<EOF
Backend virtual environment was not found at:
  $BACKEND_PYTHON

Create it first:
  cd "$ROOT_DIR/backend"
  python3 -m venv .venv
  source .venv/bin/activate
  pip install -r requirements.txt
EOF
    exit 1
  fi

  if pid_running "$BACKEND_PID_FILE"; then
    echo "Backend pid $(read_pid "$BACKEND_PID_FILE") exists, but health check failed. See $BACKEND_LOG" >&2
    return 1
  fi

  rm -f "$BACKEND_PID_FILE"
  echo "Starting backend..."
  (
    cd "$BACKEND_DIR"
    nohup "$BACKEND_PYTHON" -m uvicorn main:app --host "$HOST" --port "$BACKEND_PORT" > "$BACKEND_LOG" 2>&1 &
    echo $! > "$BACKEND_PID_FILE"
  )
  wait_for_url "Backend" "$BACKEND_URL/health"
}

start_frontend() {
  require_command curl
  require_command python3

  if url_ok "$FRONTEND_URL"; then
    service_status "Frontend" "$FRONTEND_URL" "$FRONTEND_PID_FILE" || true
    return 0
  fi

  if pid_running "$FRONTEND_PID_FILE"; then
    echo "Frontend pid $(read_pid "$FRONTEND_PID_FILE") exists, but health check failed. See $FRONTEND_LOG" >&2
    return 1
  fi

  rm -f "$FRONTEND_PID_FILE"
  echo "Starting frontend..."
  (
    cd "$ROOT_DIR"
    nohup python3 -m http.server "$FRONTEND_PORT" --bind "$HOST" --directory "$FRONTEND_DIR" > "$FRONTEND_LOG" 2>&1 &
    echo $! > "$FRONTEND_PID_FILE"
  )
  wait_for_url "Frontend" "$FRONTEND_URL"
}

start_services() {
  start_backend
  start_frontend

  cat <<EOF

Ready:
  Frontend: $FRONTEND_URL
  Backend:  $BACKEND_URL
  Logs:     $LOG_DIR
EOF
}

stop_service() {
  local name="$1"
  local pid_file="$2"
  local pid

  if ! pid_running "$pid_file"; then
    rm -f "$pid_file"
    echo "$name: no managed process running"
    return 0
  fi

  pid="$(read_pid "$pid_file")"
  echo "Stopping $name pid $pid..."
  kill "$pid"

  for _ in {1..50}; do
    if ! kill -0 "$pid" 2>/dev/null; then
      rm -f "$pid_file"
      echo "$name stopped"
      return 0
    fi
    sleep 0.2
  done

  echo "$name did not stop gracefully; sending SIGKILL..."
  kill -9 "$pid" 2>/dev/null || true
  rm -f "$pid_file"
}

stop_services() {
  stop_service "Frontend" "$FRONTEND_PID_FILE"
  stop_service "Backend" "$BACKEND_PID_FILE"
}

status_services() {
  require_command curl

  service_status "Backend" "$BACKEND_URL/health" "$BACKEND_PID_FILE" || true
  service_status "Frontend" "$FRONTEND_URL" "$FRONTEND_PID_FILE" || true
}

show_logs() {
  echo "== Backend log: $BACKEND_LOG =="
  if [[ -f "$BACKEND_LOG" ]]; then
    tail -n 80 "$BACKEND_LOG"
  else
    echo "No backend log yet."
  fi

  echo
  echo "== Frontend log: $FRONTEND_LOG =="
  if [[ -f "$FRONTEND_LOG" ]]; then
    tail -n 80 "$FRONTEND_LOG"
  else
    echo "No frontend log yet."
  fi
}

case "${1:-start}" in
  start)
    start_services
    ;;
  stop)
    stop_services
    ;;
  restart)
    stop_services
    start_services
    ;;
  status)
    status_services
    ;;
  logs)
    show_logs
    ;;
  -h|--help|help)
    usage
    ;;
  *)
    usage >&2
    exit 2
    ;;
esac
