#!/usr/bin/env bash
# 老主题逐字段不变。
#   bash contract/dice-run/regress/run.sh              比:拿现在这份代码跟标准答案比
#   bash contract/dice-run/regress/run.sh <提交或分支>   比:拿那个提交的产品代码来比(测试用现在这份)
#   bash contract/dice-run/regress/run.sh --record      录:在起点上重录标准答案(平时不用)
set -euo pipefail
BASE=2370ded6a77ebd3c373e845ca09eefa4e0fabc05   # 合同合入以前的那个提交
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
HERE=contract/dice-run/regress
TESTS=chengyinhub-admin/src/test/java/com/chengyinhub/business/dicerun/regress
AT="$ROOT"; EXTRA=(); LOG="$(mktemp)"
WANT="${1:-}"
[ "$WANT" = --record ] && { WANT=$BASE; EXTRA+=(-Dregress.record=true); }
if [ -n "$WANT" ]; then
  SHA="$(git -C "$ROOT" rev-parse --verify "$WANT^{commit}")"
  AT="$(mktemp -d)/code"
  git -C "$ROOT" worktree add --quiet --detach "$AT" "$SHA"
  trap 'git -C "$ROOT" worktree remove --force "$AT"' EXIT
  rm -rf "${AT:?}/$TESTS"; mkdir -p "$AT/$TESTS"; cp "$ROOT/$TESTS"/*.java "$AT/$TESTS/"
  # 别的测试跟着产品代码走,这里不需要,只编译这一组
  find "$AT/chengyinhub-admin/src/test/java" -name '*.java' ! -path "$AT/$TESTS/*" -delete
else
  SHA="$(git -C "$ROOT" rev-parse HEAD)"
fi
echo "跑的是 $SHA"
cd "$AT"
echo "编译…"; mvn -q -pl chengyinhub-admin -am -DskipTests test-compile
START=$(date +%s)
# 几个测试类互不相干,各开一个进程同时跑
mvn -q -pl chengyinhub-admin -am test -DforkCount="${REGRESS_FORKS:-4}" -DreuseForks=true \
  -Dtest='com.chengyinhub.business.dicerun.regress.*Test' -Dsurefire.failIfNoSpecifiedTests=false \
  -Dregress.home="$ROOT/$HERE" ${EXTRA[@]+"${EXTRA[@]}"} > "$LOG" 2>&1 || {
  # 只留要看的:哪条主题、哪一步、哪条路径;整份日志在 $LOG
  grep -E '和起点不一样|^「|^多走|^少走|^步子|没抓到|Tests run|BUILD|ERROR.*(COMPILATION|\.java)' "$LOG" | awk '!seen[$0]++' | head -200 || tail -60 "$LOG"
  echo "没过:$SHA(整份日志 $LOG)"; exit 1
}
echo "全过,用时 $(( $(date +%s) - START )) 秒:$SHA"
