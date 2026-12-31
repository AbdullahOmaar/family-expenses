#!/usr/bin/env bash
# تشغيل كل الفحوص: التحقق من المخطط (خطوة 1) + كل اختبارات HTTP (خطوات 2–7 + P3-6)
# يخرج 1 عند أي فشل. لا يحتاج أي اعتماد خارجي — Python 3 القياسي فقط.
set -u
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"
FAIL=0
echo "== verify-step1.sh"
bash ./verify-step1.sh || FAIL=1
for t in test-step2.py test-step3.py test-step4.py test-step5.py test-step6.py test-step7.py test-p36.py test-backup.py test-auth.py test-cors.py test-pr2-fixes.py test-pr9-owner.py; do
  echo "== $t"
  python3 "./$t" || FAIL=1
done
if [ "$FAIL" -ne 0 ]; then echo "RUN TESTS: FAILED"; exit 1; fi
echo "RUN TESTS: ALL PASSED"
