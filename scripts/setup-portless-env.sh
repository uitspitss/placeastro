#!/bin/bash
# portless 使用時の apps/api/.dev.vars に URL を設定する
# worktrunk の post_create フックや手動で実行

# worktrunk フックでは mise shim が PATH に無い場合がある
eval "$(mise activate bash 2>/dev/null)" || true

if ! command -v portless &>/dev/null; then
  echo "portless not available, skipping .dev.vars generation"
  exit 0
fi

WEB_URL=$(portless get web 2>/dev/null)

if [ -z "$WEB_URL" ]; then
  echo "portless running but web service not registered, skipping .dev.vars generation"
  exit 0
fi

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

DEV_VARS="$PROJECT_ROOT/apps/api/.dev.vars"

# 手で埋めた秘密の値は gitignore 済みで復元できないため、URL の 2 行以外は残す
KEPT=""
if [ -f "$DEV_VARS" ]; then
  if ! KEPT=$(sed -E '/^[[:space:]]*(CORS_ORIGIN|BETTER_AUTH_URL)[[:space:]]*=/d' "$DEV_VARS"); then
    echo "failed to read apps/api/.dev.vars, leaving it unchanged" >&2
    exit 1
  fi
fi

{
  if [ -n "$KEPT" ]; then
    printf '%s\n' "$KEPT"
  fi
  printf 'CORS_ORIGIN=%s\nBETTER_AUTH_URL=%s\n' "$WEB_URL" "$WEB_URL"
} > "$DEV_VARS"

echo "Updated apps/api/.dev.vars: CORS_ORIGIN=${WEB_URL}"
