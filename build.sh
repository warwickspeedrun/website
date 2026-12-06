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
    before=$(wc -c < "$target/public/uwcs-bootstrap.css")
    (cd "$target" && ../node_modules/.bin/purgecss --config ../purgecss.config.js --preserve-paths)
    after=$(wc -c < "$target/public/uwcs-bootstrap.css")
    echo "CSS ($target): $before -> $after bytes"
    if [ "$after" -ge "$before" ] || [ -d "$target/public/public" ]; then
        echo "PurgeCSS did not reduce the published stylesheet" >&2
        exit 1
    fi

    # fingerprint post-purgecss
    hash=$(node -e 'process.stdout.write(require("node:crypto").createHash("sha256").update(require("node:fs").readFileSync(process.argv[1])).digest("hex"))' "$target/public/uwcs-bootstrap.css")
    mv "$target/public/uwcs-bootstrap.css" "$target/public/uwcs-bootstrap.$hash.css"
    find "$target/public" -type f -name '*.html' -exec sed -i.bak -E "s|/uwcs-bootstrap\.css\?h=[0-9a-f]{64}|/uwcs-bootstrap.$hash.css|g" {} +
    find "$target/public" -type f -name '*.html.bak' -delete
}

build_site draft "$DRAFT_BASE_URL" --drafts
build_site prod "$PROD_BASE_URL"
