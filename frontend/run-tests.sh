#!/usr/bin/env bash
# اختبارات الفرونت (بلا شبكة) — تحتاج node فقط
# test-shell محتاج jsdom؛ لو مش مثبّت بيتخطى نفسه.
set -u
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"
rc=0
node ./test-sync.cjs || rc=1
node ./test-shell.cjs || rc=1
node ./test-cloud.cjs || rc=1
exit $rc
