import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Check, Fingerprint, Globe,
  KeyRound, ListChecks, LogOut, Route, ShieldCheck, UserRound,
} from "lucide-solid";
import { For, Show } from "solid-js";
import { discoveryPath, scopes } from "./auth";
import { exampleIdentity } from "./flow-example";
import type { LiveMessages } from "./flow-trace";
import { GuidedFlow, issueUrl } from "./guided-flow";

export type Identity = { name: string; email?: string | undefined; emailVerified: boolean; subject: string };
export type SignInProvider = { provider: string; name: string };

const timeline = [
  {
    title: "Discovery", icon: Globe, path: discoveryPath,
    preview: "Find the provider’s endpoints and signing key location.",
    example: "The lab reads the discovery document to find the authorization, token, and UserInfo endpoints and the URL for Permesi’s signing keys.",
    observed: "At startup, Better Auth loaded Permesi’s metadata. The lab checked the issuer and required signing key metadata before enabling sign-in.",
  },
  {
    title: "Authorization request", icon: ArrowUpRight, path: "Browser → Permesi",
    preview: "Send your browser to Permesi with the requested scopes.",
    example: "The browser goes to Permesi with the requested scopes, state, a nonce, and an S256 PKCE challenge.",
    observed: "The lab redirected your browser to Permesi with the three scopes, state, a nonce, and an S256 PKCE challenge.",
  },
  {
    title: "Login and consent", icon: ListChecks, path: "On Permesi",
    preview: "Permesi handles sign-in and asks you to approve access. When GitHub is enabled, you can use a linked GitHub account.",
    example: "Alex already connected GitHub in Permesi. Alex chooses Continue with GitHub, and Permesi uses the GitHub account ID to find the linked Permesi account before asking Alex to approve the lab’s scopes.",
    observed: "Permesi may reuse its own login session. The lab requested a consent screen and received the resulting callback. The choice of how to sign in stays between you and Permesi.",
    explanation: true,
  },
  {
    title: "Callback", icon: ArrowLeft, path: "/api/auth/callback/permesi",
    preview: "Return to the lab with a short-lived authorization code.",
    example: "Permesi sends the browser back to the lab with a code. The lab checks state against the pending sign-in.",
    observed: "Better Auth received an authorization code and checked state to tie the callback to the sign-in this browser started.",
  },
  {
    title: "Token exchange", icon: KeyRound, path: "Lab server → Permesi",
    preview: "Redeem the code over a server-to-server connection.",
    example: "The lab sends the code and PKCE verifier to Permesi. It uses HTTP Basic to authenticate with its registered client secret.",
    observed: "Better Auth sent the code and the original PKCE verifier to Permesi. The verifier proves the redeeming client started the request. The lab authenticated with HTTP Basic and received an ID token and an access token.",
  },
  {
    title: "Identity verification", icon: ShieldCheck, path: "ID token · UserInfo",
    preview: "Verify the ID token, load the profile, and start a lab session.",
    example: "The lab verifies the ID token, then checks that the subject returned by UserInfo matches the token’s subject before opening a session.",
    observed: "Better Auth used Permesi’s signing keys to verify the ID token and checked its issuer, audience, expiry, and request nonce. It used the access token to fetch UserInfo, then matched the two subjects before starting the lab session.",
  },
];

type LessonProps =
  | { issuer: string; identity?: Identity | undefined; providers?: SignInProvider[] | undefined; discovery?: string | undefined; resume?: boolean; error?: boolean; example?: never; expiresAt?: string; liveMessages?: LiveMessages }
  | { issuer?: never; identity?: never; providers?: never; discovery?: never; resume?: never; error?: never; example?: boolean; expiresAt?: never; liveMessages?: never };

export function Lesson(props: LessonProps) {
  const identity = () => props.example ? exampleIdentity : props.identity;
  const guide = () => !identity() || props.resume;
  const offersProvider = (id: string) => props.providers?.some(({ provider }) => provider === id);
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="description" content="Follow a real OpenID Connect sign-in with Permesi from discovery to a verified identity." />
        <title>OpenID Connect sign-in · Permesi Lab · oauth.how</title>
        <link rel="icon" type="image/png" sizes="32x32" href="/assets/favicon.png" />
        <link rel="stylesheet" href="/assets/server.css" />
      </head>
      <body>
        <a class="skip-link" href="#main">Skip to lesson</a>
        <header class="border-b border-line bg-panel">
          <div class="wrap flex min-h-17 flex-wrap items-center justify-between gap-x-5 gap-y-2 py-3">
            <div class="flex flex-wrap items-center gap-3">
              <a href="https://oauth.how/" class="wordmark">oauth<span>.how</span></a>
              <span class="border-l border-line pl-3 text-sm font-semibold text-muted">Permesi Lab</span>
            </div>
            <div class="flex flex-wrap items-center gap-4">
              <Show when={props.issuer}>
                <a class="guide-connected" href="/done" data-lab-connected hidden={!props.identity}>
                  <Check size={15} aria-hidden="true" /> Connected
                </a>
              </Show>
              <a class="text-link flex items-center gap-1.5 text-sm" href="https://oauth.how/learn/">
                All lessons <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            </div>
          </div>
        </header>

        <main id="main" class="wrap pt-10 pb-16 md:pt-15">
          <div class="flex items-center gap-2 font-mono text-xs font-semibold tracking-wide text-accent">
            <Fingerprint size={18} aria-hidden="true" /> OpenID Connect · {props.issuer ? "Live lab" : "Preview"}
          </div>
          <h1 class="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">Sign in with OpenID Connect</h1>
          <p class="mt-4 max-w-2xl text-lg text-muted">
            Follow what your browser, Permesi, and the lab send each other when you sign in.
          </p>
          <Show when={props.error}>
            <div role="alert" class="mt-6 rounded-lg border border-line bg-panel p-4">
              <h2 class="font-semibold text-error">Sign-in could not be completed</h2>
              <p class="mt-1 text-sm text-muted">Start a new attempt. If you signed in to Permesi, check that your account is allowed to sign in to this application.</p>
              <p class="mt-2 text-sm text-muted">If it keeps happening, <a class="text-link" href={issueUrl} target="_blank" rel="noopener">open a GitHub issue</a> and tell us which step failed.</p>
            </div>
          </Show>
          <Show when={guide()}><GuidedFlow issuer={props.issuer} discovery={props.discovery} resume={props.resume ?? false} messages={props.liveMessages} /></Show>

          <div class="mt-8 grid gap-5 lg:grid-cols-[1.25fr_1fr]">
            <section aria-labelledby="exercise-title" class="overflow-hidden rounded-xl border border-line bg-panel">
              <Show when={identity()} fallback={
                <>
                  <div class="p-5 sm:p-6">
                    <div class="flex items-center gap-2.5">
                      <KeyRound size={20} class="text-accent" aria-hidden="true" />
                      <h2 id="exercise-title" class="text-xl font-bold tracking-tight">Scopes and sign-in</h2>
                    </div>
                    <p class="mt-2 text-sm text-muted">The lab requests these scopes when it sends you to Permesi.</p>
                    <dl class="mt-5 grid gap-3">
                      <For each={scopes}>{(scope) =>
                        <div class="grid items-baseline gap-1.5 sm:grid-cols-[5rem_1fr]">
                          <dt><code class="rounded bg-wash px-1.5 py-1 text-xs font-semibold text-accent">{scope.name}</code></dt>
                          <dd class="text-sm">{scope.description}</dd>
                        </div>
                      }</For>
                    </dl>
                    <Show when={props.issuer}>
                      <h3 class="mt-6 font-bold">Ways to sign in on Permesi</h3>
                      <ul class="mt-2 flex flex-wrap gap-2" aria-label="Ways to sign in on Permesi">
                        <For each={["Password", "Passkey", ...(props.providers?.map(({ name }) => name) ?? [])]}>{(name) =>
                          <li class="step-kind">{name}</li>
                        }</For>
                        <Show when={props.providers && !offersProvider("github")}>
                          <li class="step-kind unavailable">GitHub <span class="font-normal">· Not enabled</span></li>
                        </Show>
                      </ul>
                      <p class="mt-2 text-sm text-muted">
                        {props.providers?.length
                          ? offersProvider("github")
                            ? "To try GitHub, connect it to your Permesi account under Account → Security. Then start a fresh sign-in and choose Continue with GitHub on Permesi."
                            : "Already have a Permesi account? Connect the provider there under Account → Security first."
                          : props.providers
                            ? "No outside providers are turned on in this Permesi yet."
                            : "The list of outside providers is not available right now."}
                      </p>
                      <Show when={offersProvider("google")}>
                        <p class="mt-1 text-sm text-muted">Permesi may also let you sign in with Google without registering, depending on its settings.</p>
                      </Show>
                      <p class="mt-1 text-sm text-muted">To try another way, sign out of Permesi too. Otherwise it reuses your session.</p>
                    </Show>
                  </div>
                  <div class="border-t border-line bg-subtle px-5 py-4 sm:px-6" data-guide-fallback>
                    <Show when={props.issuer} fallback={
                      <>
                        <a class="primary" href="/example/">View example sign-in <ArrowRight size={17} aria-hidden="true" /></a>
                        <p class="mt-2 text-sm text-muted">Live sign-in requires a registered Permesi OAuth client.</p>
                      </>
                    }>
                      <form action="/sign-in" method="post">
                        <button id="sign-in" class="primary" type="submit">Sign in with Permesi <ArrowRight size={17} aria-hidden="true" /></button>
                      </form>
                    </Show>
                  </div>
                </>
              }>{(identity) =>
                <>
                  <div class="p-5 sm:p-6">
                    <div class="flex items-center gap-2.5">
                      <UserRound size={20} class="text-accent" aria-hidden="true" />
                      <h2 id="exercise-title" class="text-xl font-bold tracking-tight">{props.example ? "Example identity" : "Signed in to the lab"}</h2>
                    </div>
                    <dl class="identity mt-4 grid gap-3 text-sm">
                      <Show when={identity().name}>
                        <div><dt>Name</dt><dd>{identity().name}</dd></div>
                      </Show>
                      <div><dt>Email</dt><dd><Show when={identity().email} fallback="Not shared">
                        {identity().email} <span class="text-muted">({identity().emailVerified ? "verified" : "unverified"})</span>
                      </Show></dd></div>
                      <div><dt>Subject</dt><dd><code>{identity().subject}</code></dd></div>
                      <Show when={props.expiresAt}>{(expiresAt) =>
                        <div><dt>Expires</dt><dd><time datetime={expiresAt()}>{expiresAt().slice(0, 16).replace("T", " ")} UTC</time></dd></div>
                      }</Show>
                    </dl>
                    <Show when={props.liveMessages?.idClaims}>{(claims) =>
                      <details class="guide-sample mt-4">
                        <summary><ShieldCheck size={16} aria-hidden="true" /> Verified ID token claims</summary>
                        <div class="guide-code"><pre tabindex="0"><code data-syntax="json">{claims()}</code></pre></div>
                      </details>
                    }</Show>
                  </div>
                  <div class="border-t border-line bg-subtle px-5 py-4 sm:px-6">
                    <Show when={!props.example} fallback={
                      <a class="secondary" href="/"><ArrowLeft size={17} aria-hidden="true" /> Back to preview</a>
                    }>
                      <form class="flex flex-wrap items-center gap-x-4 gap-y-2" action="/sign-out" method="post">
                        <a class="secondary" href="/walkthrough">Review walkthrough <ArrowRight size={17} aria-hidden="true" /></a>
                        <button class="secondary" type="submit"><LogOut size={17} aria-hidden="true" /> Sign out and start over</button>
                        <p class="w-full text-sm text-muted">To choose a different login method, sign out of Permesi too.</p>
                      </form>
                    </Show>
                  </div>
                </>
              }</Show>
            </section>

            <section aria-labelledby="route-title" class="flow rounded-xl p-5 sm:p-6">
              <div class="flex items-center gap-2.5">
                <Route class="text-cyan" size={21} aria-hidden="true" />
                <h2 id="route-title" class="text-xl font-bold tracking-tight">Where sign-in happens</h2>
              </div>
              <ol class="mt-4 grid gap-2 text-sm">
                <li><span>Your browser</span><span>Follows the redirects</span></li>
                <li class="handoff" role="presentation"><ArrowDown size={14} aria-hidden="true" /></li>
                <li><span>Permesi</span><span>Offers the ways to sign in</span></li>
                <li class="handoff" role="presentation"><ArrowDown size={14} aria-hidden="true" /></li>
                <li><span>Sign-in provider</span><span>If you choose one, such as GitHub</span></li>
                <li class="handoff" role="presentation"><ArrowDown size={14} aria-hidden="true" /></li>
                <li><span>Permesi</span><span>Finds your account and asks for consent</span></li>
                <li class="handoff" role="presentation"><ArrowDown size={14} aria-hidden="true" /></li>
                <li><span>Lab server</span><span>Verifies identity and opens a session</span></li>
              </ol>
              <Show when={props.issuer}>
                <p class="flow-issuer mt-4 break-all text-xs text-slate-300">
                  <span class="mr-2 font-semibold">Issuer</span><code>{props.issuer}</code>
                </p>
              </Show>
            </section>
          </div>

          <section class="mt-11" aria-labelledby="timeline-title" id="timeline">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h2 id="timeline-title" class="text-2xl font-bold tracking-tight">Sign-in timeline</h2>
              <Show when={props.identity}>
                <span class="flex items-center gap-1.5 text-sm font-semibold text-accent"><Check size={17} aria-hidden="true" /> Flow complete</span>
              </Show>
            </div>
            <p class="mt-2 text-sm text-muted">
              {props.example
                ? "This example walks through a successful sign-in with a fictional account."
                : props.identity
                  ? "The lab confirms its steps below from your completed sign-in. The login and consent details explain what Permesi handles."
                  : props.issuer
                    ? "Sign in to see which steps the lab can confirm for your run."
                    : "Explore the steps in a Permesi sign-in."}
            </p>
            <ol class="timeline mt-5" aria-label={props.example ? "Example sign-in steps" : props.identity ? "Completed sign-in steps" : "Sign-in preview"}>
              <For each={timeline}>{(step) =>
                <li class="timeline-step">
                  <span class="step-icon"><step.icon size={17} aria-hidden="true" /></span>
                  <div class="step-card">
                    <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <h3 class="font-bold">{step.title}</h3>
                      <Show when={identity()}>
                        <span class={step.explanation ? "step-kind explanation" : "step-kind"}>
                          {props.example ? "Example step" : step.explanation ? "Provider explanation" : "Confirmed by lab"}
                        </span>
                      </Show>
                    </div>
                    <p class="mt-1 text-sm text-muted">{props.example ? step.example : props.identity ? step.observed : step.preview}</p>
                    <code class="mt-2 inline-block break-all text-xs text-muted">{step.path}</code>
                  </div>
                </li>
              }</For>
            </ol>
          </section>
        </main>
        <footer class="border-t border-line bg-panel">
          <div class="wrap flex flex-wrap items-center justify-between gap-3 py-5 text-sm text-muted">
            <span>Permesi Lab</span>
            <a class="text-link flex items-center gap-1.5" href="https://oauth.how/learn/discovery-jwks-and-userinfo/">
              Discovery, JWKS, and UserInfo <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </div>
        </footer>
        <Show when={guide() || props.liveMessages?.idClaims}><script type="module" src="/assets/guided-flow.js?v=4" /></Show>
      </body>
    </html>
  );
}
