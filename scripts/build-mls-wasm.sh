#!/usr/bin/env sh
# Rebuilds Paper's MLS client (crypto/paper-mls, OpenMLS) into src/lib/e2ee/wasm.
# Needs Rust 1.94+ with the wasm32-unknown-unknown target and wasm-bindgen-cli 0.2.130 (the crate pins the same
# wasm-bindgen). The output is committed, so building Paper needs no Rust; rerun this after changing the crate,
# and commit the new files with their checksums (src/lib/e2ee/wasm/SHA256SUMS).
set -eu
cd "$(dirname "$0")/../crypto/paper-mls"
cargo test --quiet
RUSTFLAGS='--cfg getrandom_backend="wasm_js"' cargo build --quiet --release --locked --target wasm32-unknown-unknown
OUT=../../src/lib/e2ee/wasm
wasm-bindgen --target web --remove-name-section --remove-producers-section --out-dir "$OUT" target/wasm32-unknown-unknown/release/paper_mls.wasm
cd "$OUT"
sha256sum paper_mls.js paper_mls_bg.wasm > SHA256SUMS
cat SHA256SUMS
