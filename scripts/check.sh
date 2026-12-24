#!/usr/bin/env bash
# The project's checks, used by Claude and the commit hook. GitHub runs the same
# commands from .github/workflows/ci.yml, so change both together.
#
#   bash scripts/check.sh quick   lint and types
#   bash scripts/check.sh full    lint, types, tests, and build
#   bash scripts/check.sh all     full, plus browser tests
#
# Exit codes: 0 passed, 1 failed, 2 wrong usage, 3 not set up.

LINT="npm run lint && npm run lint:copy"
TYPES="npm run typecheck"
TESTS="npm test"
BUILD="npm run build && REQUIRE_DIST=1 npx vitest run scripts/check-sw.test.ts scripts/check-csp.test.ts scripts/check-bundle-urls.test.ts scripts/check-size.test.ts"
BROWSER="npm run test:e2e -- --project=mobile-390 && E2E_HOST=cloudflare npm run test:e2e -- --project=mobile-390 cloudflare offline"

cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1

run() {
  local name="$1" cmd="$2"
  if [ -z "$cmd" ]; then
    echo "NOT SET UP: $name. Set it in scripts/check.sh."
    missing=1
  elif [ "$cmd" = "none" ]; then
    echo "SKIPPED: $name (this project has none)"
  else
    echo "RUNNING: $name: $cmd"
    if bash -c "$cmd"; then
      echo "PASSED: $name"
    else
      echo "FAILED: $name"
      failed=1
    fi
  fi
}

if [ ! -d node_modules ]; then
  echo "FAILED: packages are not installed. Run: npm ci"
  exit 1
fi

failed=0
missing=0
case "${1:-full}" in
  quick)
    run lint "$LINT"
    run types "$TYPES"
    ;;
  full)
    run lint "$LINT"
    run types "$TYPES"
    run tests "$TESTS"
    run build "$BUILD"
    ;;
  all)
    run lint "$LINT"
    run types "$TYPES"
    run tests "$TESTS"
    run build "$BUILD"
    run browser "$BROWSER"
    ;;
  *)
    echo "Usage: bash scripts/check.sh [quick|full|all]"
    exit 2
    ;;
esac

[ "$failed" -eq 1 ] && exit 1
[ "$missing" -eq 1 ] && exit 3
exit 0
