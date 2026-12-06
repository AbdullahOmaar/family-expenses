#!/usr/bin/env bash
# اختبارات طبقة الربط في الفرونت (بلا شبكة) — تحتاج node فقط
set -u
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"
node ./test-sync.cjs
