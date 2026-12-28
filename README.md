# Permesi Lab for oauth.how

The first lesson lets learners sign in with Permesi, Google, or GitHub and compares what happens. Better Auth's Generic OAuth plugin runs the Authorization Code flow with S256 PKCE, state, and confidential client authentication for all three.

| Option | Protocol | How the lab learns who signed in |
| --- | --- | --- |
| Permesi | OpenID Connect | Verified ID token with a nonce, then UserInfo for the name and email |
| Google | OpenID Connect | Verified ID token with a nonce, which already contains the name and email |
| GitHub | OAuth 2.0 | GitHub's API, using the access token. There is no ID token or nonce |

Permesi is required for live sign-in. Google and GitHub appear once their client ID and secret are set.
 SolidJS renders the lesson on the Node.js server with Tailwind CSS and Lucide icons. [Better Auth Generic OAuth](https://better-auth.com/docs/plugins/generic-oauth) · [OpenID Connect Authorization Code Flow](https://openid.net/specs/openid-connect-core-1_0.html#CodeFlowSteps)

## Preview the site

Use Node.js 24 or later and `just`.

```sh
npm ci
just preview
```

Open [the local preview](http://127.0.0.1:4173) in your browser and choose an example to see a fictional identity and an annotated timeline. The example runs without a Permesi stack, client registration, or local TLS certificate. Live sign-in uses the setup below.

### Cloudflare Pages preview

Connect the repository to Cloudflare Pages and use these settings.

| Pages setting | Value |
| --- | --- |
| Build command | `npm run build:preview` |
| Build output directory | `dist/preview` |
| Build environment variable | `NODE_VERSION=24` |

This deploys the static lesson pages, their assets, and a Pages Function for live sign-in. Before the first deployment, set the compatibility date to `2026-12-17` and add the compatibility flag `nodejs_compat` under **Settings → Runtime**. The Function serves the static preview until every live setting is present. You can run the same build locally with `just build-preview`.

## Run locally

Use Node.js 24 or later, `just`, and `mkcert`. Start the [Permesi local stack](https://github.com/permesi/permesi#quick-start-full-local-stack). Its issuer is `https://auth.permesi.localhost` by default. If the stack uses `PERMESI_HTTPS_PORT=8443`, use `https://auth.permesi.localhost:8443`. Use the exact HTTPS origin published as `issuer` in `/.well-known/openid-configuration`.

You can also point the local lab at a reachable staging issuer. Register a client in that environment with the local lab's callback URL and put its credentials in your local `.env`.

### Register the OAuth client

The lab needs Permesi 0.7.0 or later. Accounts and clients of 0.6 were not carried over, so register again.

1. Sign in to the Permesi console as a [platform operator](https://github.com/permesi/permesi/blob/0.7.0/docs/operator-designation.md) and open **Applications → Create application**.
2. Choose **Website with a server** and enter the exact return address **`https://localhost:3443/api/auth/callback/permesi`**. If you change `LAB_ORIGIN`, register that origin followed by `/api/auth/callback/permesi`, with no query, fragment, or trailing slash.
3. Tick **Profile** and **E-mail address**. Create the application and copy the client ID and the client secret, which is shown once. Keep the secret in the lab server's environment. The lab authenticates at the token endpoint with `client_secret_basic`.
4. Under **Who can sign in**, allow everyone or add your test account. With only assigned people, operators must be added too.

### Add Google and GitHub

Both are optional. Set the ID and the secret together, or leave both empty.

- **Google:** in the [Google Cloud console](https://console.cloud.google.com/auth/overview), open **Clients** and create a **Web application**. Add `https://localhost:3443/api/auth/callback/google` as an authorized redirect URI. While the audience status is **Testing**, only the test users you list can sign in. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
- **GitHub:** under **Settings → Developer settings → OAuth apps**, create an app with the authorization callback URL `https://localhost:3443/api/auth/callback/github`. Set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`.

These registrations belong to the lab. Permesi's own [sign-in providers](https://github.com/permesi/permesi/blob/0.7.0/docs/sign-in-providers.md) are a separate feature with separate registrations: there, people sign in to Permesi through Google or GitHub, and the lab still sees a Permesi sign-in.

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

Run against a running lab and a real Permesi test account with a verified email, password sign-in, and access to the application. Use a dedicated account that can finish password sign-in without interactive second-factor enrollment. Set `PERMESI_TEST_EMAIL` and `PERMESI_TEST_PASSWORD` in the private `.env` file or inject them from a secret store. The test uses `LAB_ORIGIN` and `PERMESI_ISSUER` for navigation and compares known credential values in memory.

```sh
just browser
just test
```

The test covers Permesi only. Try Google and GitHub by hand. It checks a clean error redirect, signs in through the Permesi login and consent screens, checks the signed-in identity and all six timeline steps, signs out, and repeats the exercise. It checks the rendered HTML for credential values seen during the run and for token-shaped output. Test failure messages only identify the failed phase. Screenshots, video, page snapshots, and Playwright traces are disabled.

## Hosted lab with a staging issuer

Create a separate application of the kind **Website with a server** in the staging console, with the return address **`https://permesi.oauth.how/api/auth/callback/permesi`**, and allow the people who will run the lab. For Google and GitHub, register the same origin with `/api/auth/callback/google` and `/api/auth/callback/github`.

| Name | Runtime type | Hosted value |
| --- | --- | --- |
| `LAB_ORIGIN` | Variable | `https://permesi.oauth.how` |
| `PERMESI_ISSUER` | Variable | Exact HTTPS issuer published by the staging instance |
| `PERMESI_CLIENT_ID` | Variable | Client ID issued by Permesi |
| `PERMESI_CLIENT_SECRET` | Secret | Client secret issued by Permesi |
| `GOOGLE_CLIENT_ID`, `GITHUB_CLIENT_ID` | Variable | Optional client IDs issued by Google and GitHub |
| `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_SECRET` | Secret | The matching client secrets |
| `BETTER_AUTH_SECRET` | Secret | Independent random value of at least 32 characters. Generate with `openssl rand -base64 32`. |

### Live sign-in on Cloudflare Pages

The Pages Function in `src/worker.ts` runs the same lab as the Node.js server and keeps sign-in state, the linked identity, and lab sessions in D1.

1. Create the database with `npx wrangler d1 create permesi-lab`, then put its ID in `wrangler.jsonc`. Keep the binding name `DB`.
2. Create the tables with `npx wrangler d1 migrations apply permesi-lab --remote`.
3. In **Workers & Pages → your Pages project → Settings**, under **Production**:
   - **Bindings:** add the D1 database with the variable name `DB`.
   - **Runtime:** confirm the compatibility date and `nodejs_compat` flag from the preview setup.
   - **Variables and Secrets:** add the runtime entries above and select **Encrypt** for the secrets.
4. Redeploy. Settings apply to new deployments only.

If the site still shows the preview, the Function log names the missing setting. Hostnames other than `LAB_ORIGIN`, including `*.pages.dev`, always show the preview. Use a separate D1 database for each Permesi issuer and client.

Migration `0002` deletes all earlier lab users and sessions, because Permesi 0.7.0 started with new accounts. Put the new Permesi client ID and secret in Cloudflare **before** deploying it.

#### Deploy from GitHub Actions

`.github/workflows/pages.yml` checks and builds pull requests. On `main` it also applies D1 migrations and then deploys, stopping at the first failure. The runtime entries stay in Cloudflare. GitHub holds only what it needs to deploy, under **Settings → Secrets and variables → Actions**.

| Name | GitHub type | Value |
| --- | --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Secret | Your Cloudflare account ID |
| `CLOUDFLARE_API_TOKEN` | Secret | Token limited to this account with **Cloudflare Pages: Edit** and **D1: Edit** |
| `CLOUDFLARE_PAGES_PROJECT` | Variable | Name of the Pages project |

If the Pages project is connected to Git, turn off its automatic production and preview deployments so the workflow is the only deployer. Migrations run before the new code is live, so keep them compatible with the deployed version.

Without the workflow, apply new files in `migrations/` before deploying code that needs them. When upgrading Better Auth, check whether its tables changed and add a migration if they did.

To run the Function locally, stop `just run` and use `just pages`. It reads the same `.env` file and keeps its own local D1 database.

### Live sign-in on Node.js

Set the runtime entries above and configure the Node.js listener and database.

| Environment variable | Hosted value |
| --- | --- |
| `LAB_DATABASE` | Path on a private persistent volume, specific to this issuer and client |
| `LAB_HOST`, `LAB_PORT` | Node listen address and port, for example `127.0.0.1` and `3000` with a same-host proxy |

Build with `npm ci` and `npm run build`. Run `npm start` on one Node instance with its SQLite volume. Serve the public origin over HTTPS. With a TLS-terminating proxy, omit `LAB_TLS_CERT` and `LAB_TLS_KEY` so Node listens over HTTP behind the proxy. For direct HTTPS, set both paths to the deployed certificate and key. For a publicly trusted staging issuer, omit the local mkcert CA override.

Disable access logging and request capture for `/api/auth/callback/*` at the proxy and any CDN or monitoring layer. Exclude sensitive headers and HTTP bodies from request capture throughout the lab. Run the smoke test against the hosted origin with the staging test account after deployment.

## What the lesson shows

The timeline appears after a completed callback establishes a lab session. Discovery happens at process startup for Permesi and Google. GitHub's endpoints are fixed in the code. Callback, exchange, verification, and UserInfo entries describe operations required to finish the run. The login and consent entry explains the provider-side interaction. The lab requests consent from Permesi and an account choice from Google and GitHub on each run, so the learner can repeat the exercise with an existing login.

The identity panel shows the provider, its permanent subject, and the profile it shared. Each provider and subject is its own lab user. The lab never matches people by email, so signing in with Google and Permesi under one address gives two users. Better Auth persists the linked identity and local session in SQLite and discards provider tokens before writing the account. The app renders fixed timeline text with no protocol payloads. Signing out ends the lab session. Refresh and revocation are follow-on lessons.
