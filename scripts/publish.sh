#!/usr/bin/env bash
# Publishes the app to Cloudflare (plan 014). Used only by /release, after the owner's approval for that release.
#
#   bash scripts/publish.sh check     builds and checks everything, publishes nothing
#   bash scripts/publish.sh publish   the same, then publishes and waits until the new version is served
#
# It always makes a fresh build from committed files, so a build made for the old address, or an old one, can't go out.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

ADDRESS="daily-health.journal-sync-test.workers.dev"
CONFIG="cloudflare/app/wrangler.jsonc"
stop() { echo "STOPPED: $1" >&2; exit 1; }

mode="${1:-}"
[ "$mode" = check ] || [ "$mode" = publish ] || { echo "Usage: bash scripts/publish.sh [check|publish]"; exit 2; }
[ -z "$(git status --porcelain -- . ':!reviews')" ] || stop "there are uncommitted or untracked files. The build must come from a commit."
for file in .env.local .env.production .env.production.local; do
  [ ! -e "$file" ] || git ls-files --error-unmatch "$file" >/dev/null 2>&1 || stop "$file could change the build. Move it away first."
done
# Settings left in this terminal must not reach the build.
unset BASE_PATH MOVED_TO
for name in $(env | sed -n 's/^\(VITE_[A-Z0-9_]*\)=.*/\1/p'); do unset "$name"; done

npm run build
REQUIRE_DIST=1 npx vitest run scripts/check-sw.test.ts scripts/check-csp.test.ts scripts/check-bundle-urls.test.ts scripts/check-size.test.ts
grep -q 'src="/assets/' dist/index.html || stop "the build isn't for the root of an address."
! grep -rqF "$ADDRESS" dist/assets || stop "this build says that the app has moved."
echo "READY: $(git rev-parse --short HEAD)"
[ "$mode" = publish ] || exit 0

npx wrangler deploy --config "$CONFIG" </dev/null

# Right after publishing, some servers can still send older files. An app opened then could keep a mixed copy.
echo "Waiting until the new version is served everywhere we look. Don't open the app yet."
same=0
for _ in $(seq 1 60); do
  if curl -fsS "https://$ADDRESS/" | cmp -s - dist/index.html && curl -fsS "https://$ADDRESS/sw.js" | cmp -s - dist/sw.js; then
    same=$((same + 1))
  else
    same=0
  fi
  [ "$same" -lt 10 ] || { echo "PUBLISHED: $(git rev-parse --short HEAD) at https://$ADDRESS/"; exit 0; }
  sleep 3
done
stop "published, but the new version isn't served steadily yet. Check it before opening the app."
