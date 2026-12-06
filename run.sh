#!/usr/bin/env bash
# ============================================================
# run.sh — أمر واحد بيشغّل السيرفر والواجهة مع بعض.
#
#   bash run.sh                     # السيرفر 8124 والواجهة 8123
#   bash run.sh --port 9000         # منفذ السيرفر
#   bash run.sh --web-port 9001     # منفذ الواجهة
#   bash run.sh --db /tmp/my.db     # قاعدة بيانات تانية
#   bash run.sh --host 0.0.0.0      # يفتح على الشبكة المحلية (افتراضي: 127.0.0.1)
#
# بيقفل الاتنين مع بعض بـCtrl+C. محتاج Python 3 بس (بلا أي مكتبات).
# ============================================================
set -u

DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"

PORT=8124
WEB_PORT=8123
HOST=127.0.0.1
DB="backend/dev/dev.db"

while [ $# -gt 0 ]; do
  case "$1" in
    --port) PORT="$2"; shift 2 ;;
    --web-port) WEB_PORT="$2"; shift 2 ;;
    --host) HOST="$2"; shift 2 ;;
    --db) DB="$2"; shift 2 ;;
    -h|--help) sed -n '2,15p' "$0"; exit 0 ;;
    *) echo "خيار غير معروف: $1" >&2; exit 2 ;;
  esac
done

if ! command -v python3 >/dev/null 2>&1; then
  echo "محتاج Python 3 — ثبّته الأول." >&2
  exit 1
fi

mkdir -p "$(dirname "$DB")"

cleanup() {
  trap - INT TERM EXIT
  [ -n "${API_PID:-}" ] && kill "$API_PID" 2>/dev/null
  [ -n "${WEB_PID:-}" ] && kill "$WEB_PID" 2>/dev/null
  wait 2>/dev/null
  echo ""
  echo "اتقفلوا الاتنين."
}
trap cleanup INT TERM EXIT

echo "بشغّل السيرفر على http://$HOST:$PORT (قاعدة: $DB)"
python3 backend/server.py --host "$HOST" --port "$PORT" --db "$DB" &
API_PID=$!

# بنستنى السيرفر يفتح المنفذ قبل ما نشغّل الواجهة
python3 - "$HOST" "$PORT" <<'PY'
import socket, sys, time
host, port = sys.argv[1], int(sys.argv[2])
for _ in range(100):
    try:
        with socket.create_connection((host, port), timeout=0.3):
            sys.exit(0)
    except OSError:
        time.sleep(0.1)
print("السيرفر ما فتحش المنفذ — شوف رسالة الخطأ فوق.", file=sys.stderr)
sys.exit(1)
PY
if [ $? -ne 0 ]; then
  exit 1
fi

echo "بشغّل الواجهة على http://$HOST:$WEB_PORT"
python3 -m http.server "$WEB_PORT" --bind "$HOST" >/dev/null 2>&1 &
WEB_PID=$!

cat <<INFO

  الواجهة:  http://$HOST:$WEB_PORT/
  الـAPI:    http://$HOST:$PORT/
  الإيقاف:   Ctrl+C

INFO

wait
