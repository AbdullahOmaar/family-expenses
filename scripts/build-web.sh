#!/usr/bin/env bash
# ============================================================
# build-web.sh — بيبني مجلد dist/ اللي بيتنشر (الواجهة بس).
# السيرفر (Python) مش بيتنشر مع الواجهة؛ التطبيق محلي أولًا
# وبيشتغل كامل من غير سيرفر، والمزامنة اختيارية.
#
#   bash scripts/build-web.sh      # يطلع dist/
# ============================================================
set -eu
DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$DIR"

rm -rf dist
mkdir -p dist/frontend

cp index.html dist/index.html
for f in styles.css data.js store.js api.js sync.js cloud.js cloud-sync.js config.js app.js; do
  cp "frontend/$f" "dist/frontend/$f"
done

# ملفات الأداة مش جزء من النشر
echo "تم: dist/ ($(find dist -type f | wc -l) ملف)"
