# Permesi Lab for oauth.how

`permesi.oauth.how` is a hands-on lab for exercising and testing Permesi against every lesson in the [oauth.how curriculum](https://oauth.how/learn). In a sibling checkout, the lesson sources are in `../oauth.how/src/content/lessons/`.

The first lesson follows a real OpenID Connect sign-in from discovery to a lab session. Better Auth's Generic OAuth plugin runs the Authorization Code flow with S256 PKCE, state, a nonce, and confidential client authentication. SolidJS renders the lesson on the Node.js server with Tailwind CSS and Lucide icons. [Better Auth Generic OAuth](https://better-auth.com/docs/plugins/generic-oauth) · [OpenID Connect Authorization Code Flow](https://openid.net/specs/openid-connect-core-1_0.html#CodeFlowSteps)

The lab has one identity provider, Permesi. Google, GitHub, and the others are choices on Permesi's login page, so the lab needs no credentials for them.

## Preview the site

Use Node.js 24 or later and `just`.

```sh
npm ci
just preview
```

Open [the local preview](http://127.0.0.1:4173) in your browser and choose **Start flow** to step through a fictional sign-in. The example runs without a Permesi stack, client registration, or local TLS certificate. Live sign-in uses the setup below.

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

The lab needs Permesi 0.7.0 or later. Accounts and clients of 0.6 were not carried over, so register again.

1. Sign in to the Permesi console as a [platform operator](https://github.com/permesi/permesi/blob/0.7.2/docs/operator-designation.md) and open **Applications → Create application**.
2. Choose **Website with a server** and enter the exact return address **`https://localhost:3443/api/auth/callback/permesi`**. If you change `LAB_ORIGIN`, register that origin followed by `/api/auth/callback/permesi`, with no query, fragment, or trailing slash.
3. Tick **Profile** and **E-mail address**. Create the application and copy the client ID and the client secret, which is shown once. Keep the secret in the lab server's environment. The lab authenticates at the token endpoint with `client_secret_basic`.
4. Under **Who can sign in**, allow everyone or add your test account. With only assigned people, operators must be added too.

### Offer Google, GitHub, and other providers

Turn them on in Permesi, not in the lab. A platform operator opens **Platform Admin → Sign-in Providers**, registers the return address shown there at the provider, and enters the client ID and secret. For Google on `auth.permesi.dev` the address is `https://auth.permesi.dev/v1/auth/provider/google/callback`. See [sign-in providers](https://github.com/permesi/permesi/blob/0.7.2/docs/sign-in-providers.md).

The lab page lists the enabled providers from Permesi's public `/v1/auth/providers`, without a new deployment.

#### Enable GitHub and exercise linked sign-in

1. In Permesi, open **Platform Admin → Sign-in Providers → GitHub** as a platform operator and copy the callback URL. For `auth.permesi.dev`, use `https://auth.permesi.dev/v1/auth/provider/github/callback`.
2. In GitHub, open **Settings → Developer settings → OAuth apps** and create an OAuth app for this Permesi instance. For the hosted instance, set **Homepage URL** to `https://permesi.dev`. Paste the Permesi callback you copied into **Authorization callback URL**, then generate a client secret. [GitHub OAuth app setup](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app)
3. Enter the GitHub client ID and secret in Permesi, leave **People can use it** enabled, and save. If your deployment restricts outbound HTTPS, allow `github.com` and `api.github.com` from the Permesi API. [Permesi provider setup](https://github.com/permesi/permesi/blob/0.7.2/docs/sign-in-providers.md#set-one-up)
4. Sign in to the lab with your existing Permesi account and note the displayed **Subject**. In Permesi, open **Account → Security** and connect GitHub. GitHub sign-in requires this explicit connection to an existing Permesi account.
5. Sign out of the lab and Permesi. In the lab, choose **Start flow**, continue to the sign-in step, and choose **Open Permesi**. In the new tab, choose **Continue with GitHub** and approve the lab's scopes. Return to the walkthrough and continue to the lab session. Confirm that the **Subject** matches your first run.

Permesi uses the GitHub account's numeric ID to look up the connection. It requests no GitHub OAuth scopes. The lab receives the Permesi subject and profile through its existing OIDC flow, using the separate callback `https://permesi.oauth.how/api/auth/callback/permesi` registered in Permesi. [GitHub OAuth scopes](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps)

#### Offer Google sign-in without registration

Since Permesi 0.7.2, Google can also let people in [without registering](https://github.com/permesi/permesi/blob/0.7.2/docs/sign-in-providers.md#let-people-in-without-registering). It is off by default. Choose one of these:

- **Anyone with a Google account:** on the provider's page choose **Anyone**. The lab's application must be open to everyone with an account. This applies to every such application of the instance and follows its signup mode.
- **Only some people, only for the lab:** on the application's page **Who can sign in**, add an address such as `alice@gmail.com` or a company such as `@example.com`.

Permesi asks Google for no name, so the lab may show such an account without one.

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

The test uses a Permesi password. Try outside providers by hand. It checks a clean error redirect, signs in through the Permesi login and consent screens, checks the signed-in identity and all six timeline steps, signs out, and repeats the exercise. It checks the rendered HTML for credential values seen during the run and for token-shaped output. Test failure messages only identify the failed phase. Screenshots, video, page snapshots, and Playwright traces are disabled.

## Hosted lab with a staging issuer

Create a separate application of the kind **Website with a server** in the staging console, with the return address **`https://permesi.oauth.how/api/auth/callback/permesi`**, and allow the people who will run the lab.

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

Disable access logging and request capture for `/api/auth/callback/permesi` at the proxy and any CDN or monitoring layer. Exclude sensitive headers and HTTP bodies from request capture throughout the lab. Run the smoke test against the hosted origin with the staging test account after deployment.

## What the lesson shows

**Start flow** opens an interactive timeline. Move through discovery, the authorization request, callback, token request, token response, and identity verification at your own pace. In the live lab, compare the configured issuer’s public discovery document and the browser’s prepared authorization request with their fictional examples. Each message is copyable. The fictional JWTs and public key work for signature inspection, and the PKCE verifier reproduces the example challenge.

**Try it in a terminal** follows the same steps with curl or xh. Discovery and the public signing keys need no authentication, and the fictional Basic header can be decoded offline. To exchange a real code, register a separate test application with an HTTPS callback you control. Use the browser for sign-in, then use either terminal command to exchange the code from that callback and inspect the reply.

For a live run, **Open Permesi** sends the displayed request in another tab. The servers finish the exchange as soon as you approve consent. The return tab opens the walkthrough at **Callback**. You can continue there or switch to the original tab. The walkthrough compares what the lab observed with the example at every stage. Reloading keeps the current step while the lab session is active.

**Connected** opens the lab session with the linked Permesi subject, profile claims, session expiration, and selected verified ID token claims. The live messages redact the authorization code, PKCE verifier, client secret, and raw tokens. The lab stores the redacted observations with the session and discards the provider tokens. **Restart flow** and **Sign out and start over** end the lab session and clear its pending sign-in cookies. To choose a different login method, also sign out in Permesi. Use **Report a problem** to share which step failed. Refresh and revocation are follow-on lessons.
