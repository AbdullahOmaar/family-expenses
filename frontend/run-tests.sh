#!/usr/bin/env bash
# اختبارات الفرونت (بلا شبكة) — تحتاج node فقط
# test-shell محتاج jsdom؛ لو مش مثبّت بيتخطى نفسه.
# audit-layout محتاج Chrome/Chromium + python3؛ لو مش موجودين بيتخطى نفسه.
set -u
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"
rc=0
node ./test-sync.cjs || rc=1
node ./test-shell.cjs || rc=1
node ./test-cloud.cjs || rc=1
# استرجاع مصروف محذوف (OS-71) — «رجّع» + سجل الحذف + تأثيره على المزامنة
node ./test-restore-expense.cjs || rc=1
# فحص تجربة الاستخدام: أزرار ميتة، CRUD، حالات فاضية، تطابق أرقام
node ./test-ux.cjs || rc=1
# فحص تخطيط الموبايل لكل الشاشات — بيتخطى نفسه لو مفيش Chrome
node ./audit-layout.cjs || rc=1
exit $rc
