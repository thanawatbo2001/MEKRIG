#!/usr/bin/env bash
# Run from a clean checkout after npm run build:release.
set -euo pipefail
version=$(node -p 'require("./package.json").version')
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[a-zA-Z0-9.-]+)?$ ]]
[[ "$(node -p 'require("./package-lock.json").packages["node_modules/occt-import-js"].version')" = 0.0.23 ]] ||
  { echo "Review the STEP source pins for the new dependency"; exit 1; }
grep -Fq "const version = \"$version\";" dist/sw.js
grep -Fq "frame-ancestors 'none'" dist/_headers
for file in dist/{index.html,site/index.html,manifest.webmanifest,licenses.txt,site/licenses.txt,assets/*.wasm}; do
  test -s "$file"
done
git diff --quiet HEAD -- || { echo "Commit tracked changes before packaging"; exit 1; }
out="$PWD/release"
name="MEKRIG-$version"
mkdir -p "$out"
test ! -e "$out/$name.zip" || { echo "$name.zip already exists"; exit 1; }
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/step" "$tmp/app"
cp -r dist LICENSE licenses THIRD_PARTY.md CHANGELOG.md "$tmp/app/"
sed "1s/^MEKRIG .*  |/MEKRIG $version  |/" docs/START.txt > "$tmp/app/START.txt"
git archive --format=zip --prefix=MEKRIG/ -o "$tmp/app/$name-source.zip" HEAD

# Ship rebuildable third-party sources with each binary (see THIRD_PARTY.md).
cp THIRD_PARTY.md "$tmp/step/"
mkdir "$tmp/step/licenses"
cp licenses/OCCT_LGPL_EXCEPTION.txt "$tmp/step/licenses/"
(
  cd "$tmp/step"
  curl -fsSL --retry 3 https://codeload.github.com/kovacsv/occt-import-js/tar.gz/c2148e54b456b571238d35cac037d304053d64b2 -o occt-import-js-c2148e54b456.tar.gz
  curl -fsSL --retry 3 https://codeload.github.com/Open-Cascade-SAS/OCCT/tar.gz/d2abb6d844231cb8f29be6894440874a4700e4a5 -o OCCT-d2abb6d84423.tar.gz
  cat > SHA256SUMS <<'SUMS'
2715d89a1bc44dfd34dab88f729c445ea93f6b57d6539b0c89614a80ae144a6c  OCCT-d2abb6d84423.tar.gz
2bd3799b2ac56cbf3f0df6300a51c8890e137bd001462702b356f621e33ff192  occt-import-js-c2148e54b456.tar.gz
SUMS
  sha256sum -c SHA256SUMS
  zip -qr "$tmp/app/MEKRIG-STEP-sources.zip" .
)
(
  cd "$tmp/app"
  unzip -tq "$name-source.zip"
  unzip -tq MEKRIG-STEP-sources.zip
  zip -qr "$tmp/$name.zip" .
  cd "$tmp"
  unzip -tq "$name.zip"
  sha256sum "$name.zip" > "$name-SHA256SUMS.txt"
  mv "$name.zip" "$name-SHA256SUMS.txt" "$out/"
)
