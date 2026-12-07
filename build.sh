#!/bin/bash
set -eu

cd "$(dirname "$0")"

PROD_BASE_URL="${PROD_BASE_URL:-https://warwickspeed.run}"
DRAFT_BASE_URL="${DRAFT_BASE_URL:-https://draft.warwickspeed.run}"

npm run sync
npm run archive:thumbnails

build_site() {
    target="$1"
    base_url="$2"
    shift 2
    echo "Building $target ($base_url)..."
    ./bin/zola build "$@" --base-url "$base_url" --output-dir "./$target/public" --force
    rm -rf "$target/public/bootstrap"
    node scripts/bundle-css.cjs "$target/public"
}

build_site draft "$DRAFT_BASE_URL" --drafts
build_site prod "$PROD_BASE_URL"
