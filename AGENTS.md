# Permesi Lab for oauth.how

`permesi.oauth.how` is the hands-on lab for exercising and testing Permesi against every lesson in the oauth.how curriculum. Use `../oauth.how/src/content/lessons/` as the source for lesson scope and order. Build exercises around real Permesi behavior and record any gaps in what the lab can verify.

The lab currently covers OpenID Connect sign-in, with a live flow against a separate Permesi instance and a static walkthrough using a fictional identity.

## Where to work

- `src/lesson.tsx` and `src/styles.css` contain the server-rendered SolidJS lesson and its styles.
- `src/app.ts` handles the lab routes shared by both runtimes. `src/auth.ts` configures Better Auth and the Permesi OIDC client.
- `src/server.ts` runs the Node.js lab with SQLite and serves or exports the static preview. `src/worker.ts` runs the Cloudflare Pages Function with D1.
- `migrations/` contains the D1 schema changes. Keep new migrations compatible with the deployed code because GitHub Actions applies them before deploying the new version.

## Sign-in behavior

- Keep Permesi as the lab's sole OIDC provider. Options such as Google and GitHub are configured in Permesi and displayed using its public provider list.
- Use the Permesi subject as the account identifier and treat email as a profile attribute. Each live database belongs to one issuer and client pair.
- Keep provider tokens out of persistent storage. The walkthrough can show the browser's authorization request and the redacted fields observed during the reader's session. Keep client secrets, PKCE verifiers, authorization codes, raw provider tokens, and cookies out of rendered pages, logs, and test artifacts. Use `.env.example` to document configuration and `.env` for local secrets.
- Keep the static walkthrough usable without credentials or a running Permesi instance.

## Local development and checks

Use Node.js 24 or later and install dependencies with `npm ci`. See `README.md` for live client registration, local TLS, and deployment setup.

- `just preview` serves the static lesson and example locally.
- `npm run check` type-checks the app and the browser test.
- `npm run build:preview` builds the Node.js server, static pages, and Pages Function.
- `just run` starts the live Node.js lab. `just pages` starts the Pages Function with local D1.
- `just test` runs the Playwright smoke test against a running live lab and requires a configured Permesi test account. Install Chromium with `just browser` if needed.

## Commit messages

Use plain, clear, meaningful commit messages. Never add type prefixes or scopes such as `feat:`, `fix:`, `chore:`, or `feat(staging):`.

Example: `Add staging account 620503470685`.
