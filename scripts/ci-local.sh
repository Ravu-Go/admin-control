#!/usr/bin/env bash
# Run the Admin UI CI (.github/workflows/ci.yml) on this machine, step for step.
# GitHub Actions is not used for verification, so this is the check before a push or merge.
#
#   scripts/ci-local.sh                    # quality, e2e, secrets, container
#   scripts/ci-local.sh quality            # one job
#   scripts/ci-local.sh quality e2e        # several jobs
#
# Jobs (same names as ci.yml):
#   quality    verify:contract, lint, typecheck, unit tests, build, npm audit (high)
#   e2e        the full Playwright suite (installs Chromium if it is missing)
#   secrets    gitleaks over the working tree   (needs gitleaks on PATH)
#   container  docker build and the health/header checks   (needs Docker)
#
# A job whose tool is missing is reported as SKIPPED, never as passed.
# It checks the working tree; uncommitted changes are reported first because they are not what you push.
set -uo pipefail

root=$(git rev-parse --show-toplevel 2>/dev/null) || { echo "ci-local: run this inside the repository" >&2; exit 2; }
cd "$root"
jobs=("$@")
[ ${#jobs[@]} -gt 0 ] || jobs=(quality e2e secrets container)

declare -A result
step() { echo; echo "── $*"; "$@"; }

quality() {
  [ -d node_modules ] || step npm ci --ignore-scripts --no-fund || return 1
  step npm run verify:contract && step npm run lint && step npm run typecheck && step npm test && step npm run build && step npm audit --audit-level=high
}

e2e() {
  npx playwright install chromium >/dev/null 2>&1 || true
  step npm run test:e2e
}

secrets() {
  command -v gitleaks >/dev/null 2>&1 || return 3
  step gitleaks dir . --redact=100 --no-banner
}

container() {
  command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1 || return 3
  local name=ravu-admin-ci-local headers worker status=0
  headers=$(mktemp); worker=$(mktemp)
  docker rm -f "$name" >/dev/null 2>&1 || true
  step docker build -t "$name" . || return 1
  docker run -d --name "$name" -p 127.0.0.1:4180:80 "$name" >/dev/null || return 1
  {
    curl -fsS --retry 10 --retry-all-errors --retry-delay 1 --retry-max-time 30 http://127.0.0.1:4180/health | python3 -c "import json,sys; assert json.load(sys.stdin)['status'] == 'ok'" &&
    curl -fsS http://127.0.0.1:4180/accounts | grep -qi '<!doctype html' &&
    curl -fsSI http://127.0.0.1:4180/accounts > "$headers" &&
    grep -qi '^Content-Security-Policy:' "$headers" && grep -qi '^X-Content-Type-Options: nosniff' "$headers" &&
    grep -qi '^X-Frame-Options: DENY' "$headers" && grep -qi '^Cache-Control: no-store' "$headers" &&
    curl -fsS http://127.0.0.1:4180/verification/101 | grep -qi '<!doctype html' &&
    asset=$(docker exec "$name" sh -c 'ls /usr/share/nginx/html/assets/pdf.worker*.mjs') &&
    curl -fsSI "http://127.0.0.1:4180/assets/${asset##*/}" > "$worker" &&
    grep -qi '^Content-Type: application/javascript' "$worker" &&
    grep -q "worker-src 'self'" "$headers" && grep -q "frame-src 'none'" "$headers" &&
    curl -fsS http://127.0.0.1:4180/icons/navigation.svg > /dev/null
  } || { status=1; docker logs "$name" | tail -40; }
  docker rm -f "$name" >/dev/null 2>&1 || true
  rm -f "$headers" "$worker"
  return $status
}

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "ci-local: note — the working tree has uncommitted changes; they are checked too but are not part of the push."
fi

failed=0
for job in "${jobs[@]}"; do
  case "$job" in quality|e2e|secrets|container) ;; *) echo "ci-local: unknown job '$job' (quality, e2e, secrets, container)" >&2; exit 2 ;; esac
  echo; echo "════ $job"
  "$job"; code=$?
  case $code in 0) result[$job]=PASSED ;; 3) result[$job]="SKIPPED (tool not installed)" ;; *) result[$job]=FAILED; failed=1 ;; esac
done

echo; echo "════ summary"
for job in "${jobs[@]}"; do printf '  %-10s %s\n' "$job" "${result[$job]}"; done
exit $failed
