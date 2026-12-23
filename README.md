# Permesi Lab for oauth.how

The first lesson follows a real OpenID Connect sign-in from discovery to a lab session. Better Auth's Generic OAuth plugin runs the Authorization Code flow with S256 PKCE, state, a nonce, and confidential client authentication. SolidJS renders the lesson on the Node.js server with Tailwind CSS and Lucide icons. [Better Auth Generic OAuth](https://better-auth.com/docs/plugins/generic-oauth) · [OpenID Connect Authorization Code Flow](https://openid.net/specs/openid-connect-core-1_0.html#CodeFlowSteps)

## Preview the site

Use Node.js 24 or later and `just`.

```sh
npm ci
just preview
```

Open [the local preview](http://127.0.0.1:4173) in your browser and choose **View example sign-in** to see a fictional identity and an annotated timeline. The example runs without a Permesi stack, client registration, or local TLS certificate. Live sign-in uses the setup below.

### Cloudflare Pages preview

Connect the repository to Cloudflare Pages and use these settings.

| Pages setting | Value |
| --- | --- |
| Build command | `npm run build:preview` |
| Build output directory | `dist/preview` |
| Build environment variable | `NODE_VERSION=24` |

This deploys the two static lesson pages, their assets, and a Pages Function for live sign-in. Before the first deployment, set the compatibility date to `2026-12-17` and add the compatibility flag `nodejs_compat` under **Settings → Runtime**. The Function serves the static preview until every live setting is present. You can run the same build locally with `just build-preview`.

## Run locally

Use Node.js 24 or later, `just`, and `mkcert`. Start the [Permesi local stack](https://github.com/permesi/permesi#quick-start-full-local-stack). Its issuer is `https://auth.permesi.localhost` by default. If the stack uses `PERMESI_HTTPS_PORT=8443`, use `https://auth.permesi.localhost:8443`. Use the exact HTTPS origin published as `issuer` in `/.well-known/openid-configuration`.

You can also point the local lab at a reachable staging issuer. Register a client in that environment with the local lab's callback URL and put its credentials in your local `.env`.

### Register the OAuth client

1. Sign in to the Permesi console as an organization owner or administrator. Open your application's **OAuth Configuration**.
2. Create a **confidential** client and register the exact redirect URI **`https://localhost:3443/api/auth/callback/permesi`**. If you change `LAB_ORIGIN`, register that origin followed by `/api/auth/callback/permesi`, with no query, fragment, or trailing slash.
3. Allow the `openid`, `profile`, and `email` scopes. Generate a client secret and keep it in the lab server's environment. The lab authenticates at the token endpoint with `client_secret_basic`.
4. Use a test account with **active membership in the organization that owns the client**. The lab omits `organization_id`. Permesi determines the owning organization from the client registration.

### Start the lab

Install the mkcert CA used by the local stack into your browser's trust store. On Linux, install the NSS tools package if Chromium needs it for `mkcert -install` to update its trust database. Restart the browser after importing the CA.

```sh
just setup
```

`just setup` creates `.env` with local defaults and a random lab session secret if needed. Fill in `PERMESI_CLIENT_ID` and `PERMESI_CLIENT_SECRET` in that file. Adjust `PERMESI_ISSUER` to match the stack's HTTPS port if needed.

```sh
just run
```

Open [the local lab](https://localhost:3443). `just run` and `just test` use the mkcert CA by default and honor an existing `NODE_EXTRA_CA_CERTS` value. Node loads that CA at process start, and both the browser and the lab verify TLS. Keep the CA private key on the machine that created it.

## Browser smoke test

Run against a running lab and a real Permesi test account with a verified email, password sign-in, and active organization membership. Use a dedicated account that can finish password sign-in without interactive second-factor enrollment. Set `PERMESI_TEST_EMAIL` and `PERMESI_TEST_PASSWORD` in the private `.env` file or inject them from a secret store. The test uses `LAB_ORIGIN` and `PERMESI_ISSUER` for navigation and compares known credential values in memory.

```sh
just browser
just test
```

The test checks a clean error redirect, signs in through the Permesi login and consent screens, checks the signed-in identity and all six timeline steps, signs out, and repeats the exercise. It checks the rendered HTML for credential values seen during the run and for token-shaped output. Test failure messages only identify the failed phase. Screenshots, video, page snapshots, and Playwright traces are disabled.

## Hosted lab with a staging issuer

Use a separate confidential client in the staging Permesi organization and register **`https://permesi.oauth.how/api/auth/callback/permesi`**. Set the three scope permissions and grant active membership to the accounts that will run the lab.

| Name | Runtime type | Hosted value |
| --- | --- | --- |
| `LAB_ORIGIN` | Variable | `https://permesi.oauth.how` |
| `PERMESI_ISSUER` | Variable | Exact HTTPS issuer published by the staging instance |
| `PERMESI_CLIENT_ID` | Variable | Client ID issued by Permesi |
| `PERMESI_CLIENT_SECRET` | Secret | Client secret issued by Permesi |
| `BETTER_AUTH_SECRET` | Secret | Independent random value of at least 32 characters. Generate with `openssl rand -base64 32`. |

### Live sign-in on Cloudflare Pages

The Pages Function in `src/worker.ts` runs the same lab as the Node.js server and keeps sign-in state, the linked identity, and lab sessions in D1.

1. Create the database with `npx wrangler d1 create permesi-lab`, then put its ID in `wrangler.jsonc`. Keep the binding name `DB`.
2. Create the tables with `npx wrangler d1 migrations apply permesi-lab --remote`.
3. In **Workers & Pages → your Pages project → Settings**, under **Production**:
   - **Bindings:** add the D1 database with the variable name `DB`.
   - **Runtime:** confirm the compatibility date and `nodejs_compat` flag from the preview setup.
   - **Variables and Secrets:** add the five runtime entries above and select **Encrypt** for the two secrets.
4. Redeploy. Settings apply to new deployments only.

If the site still shows the preview, the Function log names the missing setting. Hostnames other than `LAB_ORIGIN`, including `*.pages.dev`, always show the preview. Use a separate D1 database for each issuer and client.

#### Deploy from GitHub Actions

`.github/workflows/pages.yml` checks and builds pull requests. On `main` it also applies D1 migrations and then deploys, stopping at the first failure. The five runtime entries stay in Cloudflare. GitHub holds only what it needs to deploy, under **Settings → Secrets and variables → Actions**.

| Name | GitHub type | Value |
| --- | --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Secret | Your Cloudflare account ID |
| `CLOUDFLARE_API_TOKEN` | Secret | Token limited to this account with **Cloudflare Pages: Edit** and **D1: Edit** |
| `CLOUDFLARE_PAGES_PROJECT` | Variable | Name of the Pages project |

If the Pages project is connected to Git, turn off its automatic production and preview deployments so the workflow is the only deployer. Migrations run before the new code is live, so keep them compatible with the deployed version.

Without the workflow, apply new files in `migrations/` before deploying code that needs them. When upgrading Better Auth, check whether its tables changed and add a migration if they did.

To run the Function locally, stop `just run` and use `just pages`. It reads the same `.env` file and keeps its own local D1 database.

### Live sign-in on Node.js

Set the five runtime entries above and configure the Node.js listener and database.

| Environment variable | Hosted value |
| --- | --- |
| `LAB_DATABASE` | Path on a private persistent volume, specific to this issuer and client |
| `LAB_HOST`, `LAB_PORT` | Node listen address and port, for example `127.0.0.1` and `3000` with a same-host proxy |

Build with `npm ci` and `npm run build`. Run `npm start` on one Node instance with its SQLite volume. Serve the public origin over HTTPS. With a TLS-terminating proxy, omit `LAB_TLS_CERT` and `LAB_TLS_KEY` so Node listens over HTTP behind the proxy. For direct HTTPS, set both paths to the deployed certificate and key. For a publicly trusted staging issuer, omit the local mkcert CA override.

Disable access logging and request capture for `/api/auth/callback/permesi` at the proxy and any CDN or monitoring layer. Exclude sensitive headers and HTTP bodies from request capture throughout the lab. Run the smoke test against the hosted origin with the staging test account after deployment.

## What the lesson shows

The timeline appears after a completed callback establishes a lab session. Discovery happens at process startup. Callback, exchange, verification, and UserInfo entries describe operations required to finish the run. The login and consent entry explains the provider-side interaction. The lab requests consent on each run so the learner can repeat the exercise with an existing Permesi login.

The identity panel shows the linked Permesi subject and profile claims obtained through UserInfo. Better Auth persists the linked identity and local session in SQLite and discards provider tokens before writing the account. The app renders fixed timeline text with no protocol payloads. Signing out ends the lab session. Refresh and revocation are follow-on lessons.
