#!/usr/bin/env bash
# The full check Vercel CI runs. Its Ubuntu image has neither uv nor a browser.
set -euo pipefail

export UV_INSTALL_DIR="$PWD/node_modules/.cache/uv-bin"
curl -LsSf https://astral.sh/uv/0.13.4/install.sh | env UV_NO_MODIFY_PATH=1 sh
export PATH="$UV_INSTALL_DIR:$PATH"

bunx --no-install playwright install --with-deps --only-shell chromium
bun run verify
bun run fonts --check
bun run test:smoke
