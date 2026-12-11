#!/bin/sh
# The whole web check: the app's own tests and `verify` against an EMPTY song library (so the empty state is
# testable whatever songs you have bundled), then the song screens against the synthetic fixture song.
# Your real app/songs.json and app/assets/songs are put back afterwards. Needs CHROME for the web tests.
set -e
cd "$(dirname "$0")/../app"
backup=$(mktemp -d)
cp songs.json "$backup/songs.json"
[ -d assets/songs ] && mv assets/songs "$backup/songs-assets"
restore() { cp "$backup/songs.json" songs.json; rm -rf assets/songs; [ -d "$backup/songs-assets" ] && mv "$backup/songs-assets" assets/songs; rm -rf "$backup"; }
trap restore EXIT
echo '[]' > songs.json
bun exact.mjs verify
cp fixtures/test-songs/songs.json songs.json
mkdir -p assets/songs && cp -R fixtures/test-songs/assets/songs/fx assets/songs/
bun exact.mjs test fixtures/songs.test.contract
