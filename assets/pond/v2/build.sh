#!/bin/zsh
# Packs world.js + parts + three.js into pond.min.js. Run after editing any of them.
cd "${0:A:h}"; export PATH="$(ls -d ~/.nvm/versions/node/*/bin | tail -1):$PATH"
~/Desktop/Vantage/node_modules/.bin/esbuild world.js --bundle --minify --format=esm --target=es2020 --outfile=pond.min.js && gzip -c pond.min.js | wc -c
