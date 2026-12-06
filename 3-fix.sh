set -e
cd /workspaces/family-expenses
git show origin/main:2-fx7.bundle > /tmp/fx7.bundle
git fetch /tmp/fx7.bundle refs/heads/main:refs/heads/imported2
git checkout -B push2 origin/main
git cherry-pick fc18345
git rm -q 2-fx7.bundle fix.sh
git commit -m "chore: remove temporary transfer files"
git push origin push2:main
git --no-pager log --oneline -3
