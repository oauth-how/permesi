set positional-arguments

# List available recipes.
default:
    @just --list

# Install Node dependencies and prepare local HTTPS and .env.
setup: _init-env
    npm ci
    mkdir -p .local
    mkcert -install
    @if [ ! -f .local/localhost.pem ] || [ ! -f .local/localhost-key.pem ]; then mkcert -cert-file .local/localhost.pem -key-file .local/localhost-key.pem localhost; fi

# Type-check the lab and its browser test.
check:
    npm run check

# Build the lab.
build:
    npm run build

# Preview the lesson on loopback without OAuth credentials.
preview: build
    node dist/server.js --preview

# Build static files for hosting the preview.
build-preview:
    npm run build:preview

# Build and start the lab with the local mkcert CA.
run: _require-config build
    @just _with-local-ca npm start

# Build and run the Pages Function locally with D1 and .env.
pages: build-preview
    npx --no-install wrangler d1 migrations apply permesi-lab --local
    @just _with-local-ca npx --no-install wrangler pages dev dist/preview --ip 127.0.0.1 --port 3443 --local-protocol https --https-cert-path .local/localhost.pem --https-key-path .local/localhost-key.pem

# Install the Chromium version used by Playwright.
browser:
    npx --no-install playwright install chromium

# Run the browser smoke test against the running lab.
test:
    @just _with-local-ca npm run test:smoke

_init-env:
    @if [ ! -e .env ]; then \
        node --input-type=module -e 'import { randomBytes } from "node:crypto"; import { readFileSync, writeFileSync } from "node:fs"; const template = readFileSync(".env.example", "utf8"); writeFileSync(".env", template.replace(/^BETTER_AUTH_SECRET=$/m, "BETTER_AUTH_SECRET=" + randomBytes(32).toString("base64url")), { flag: "wx", mode: 0o600 });'; \
    fi

_require-config:
    @set -e; \
    if [ ! -e .env ] && { [ -z "${LAB_ORIGIN:-}" ] || [ -z "${PERMESI_ISSUER:-}" ] || [ -z "${PERMESI_CLIENT_ID:-}" ] || [ -z "${PERMESI_CLIENT_SECRET:-}" ] || [ -z "${BETTER_AUTH_SECRET:-}" ]; }; then \
        just _init-env; \
        printf '%s\n' 'Created .env with local defaults and a session secret.' 'Run just setup to prepare local HTTPS, then fill in PERMESI_CLIENT_ID and PERMESI_CLIENT_SECRET in .env.' 'Google and GitHub are optional. See README.md for client registration. Run just run again when ready.' >&2; \
        exit 1; \
    fi

_with-local-ca +command:
    @set -e; \
    if [ -z "${NODE_EXTRA_CA_CERTS:-}" ]; then \
        ca_root=$(mkcert -CAROOT); \
        export NODE_EXTRA_CA_CERTS="$ca_root/rootCA.pem"; \
    fi; \
    exec "$@"
