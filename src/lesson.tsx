import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Check, Fingerprint, Globe,
  KeyRound, ListChecks, LogOut, Route, ShieldCheck, UserRound,
} from "lucide-solid";
import { For, Show } from "solid-js";
import { examplePath, providerById, providers, signInPath, type Provider, type ProviderId } from "./providers";

export type Identity = {
  provider: ProviderId; name: string; email?: string | undefined; emailVerified: boolean; subject: string;
};

const exampleIdentity = (provider: ProviderId): Identity => ({
  provider,
  name: "Alex Example",
  email: "alex@example.test",
  emailVerified: true,
  subject: provider === "permesi" ? "example-subject" : "1234567890",
});

function timelineFor({ id, name, protocol }: Provider) {
  const oidc = protocol === "OpenID Connect";
  const secret = id === "github" ? "in the request body" : "with HTTP Basic";
  return [
    oidc ? {
      title: "Discovery", icon: Globe, path: "/.well-known/openid-configuration",
      preview: "Find the provider’s endpoints and signing key location.",
      example: `The lab reads the discovery document to find ${name}’s endpoints and the URL for its signing keys.`,
      observed: `At startup, Better Auth loaded ${name}’s metadata. The lab checked the issuer and required signing key metadata before enabling sign-in.`,
    } : {
      title: "Fixed endpoints", icon: Globe, path: "github.com · api.github.com",
      preview: "Use the endpoints from the provider’s documentation.",
      example: `The lab has ${name}’s documented endpoints in its code. This sign-in uses no OpenID Connect discovery.`,
      observed: `The lab used ${name}’s documented endpoints from its code. This sign-in uses no OpenID Connect discovery.`,
    },
    {
      title: "Authorization request", icon: ArrowUpRight, path: `Browser → ${name}`,
      preview: `Send your browser to ${name} with the requested scopes.`,
      example: `The browser goes to ${name} with the requested scopes, state, ${oidc ? "a nonce, " : ""}and an S256 PKCE challenge.`,
      observed: `The lab redirected your browser to ${name} with the scopes, state, ${oidc ? "a nonce, " : ""}and an S256 PKCE challenge.`,
    },
    {
      title: "Login and consent", icon: ListChecks, path: `On ${name}`,
      preview: `${name} handles account sign-in and asks you to approve access.`,
      example: `Alex signs in on ${name} and approves the requested scopes.`,
      observed: `${name} may reuse its own login session. ${id === "permesi"
        ? "The lab requested a consent screen."
        : "The lab asked for an account choice, and an earlier approval may be reused."
      } The login and consent interactions took place on ${name}, and the lab only received the resulting callback.`,
      explanation: true,
    },
    {
      title: "Callback", icon: ArrowLeft, path: `/api/auth/callback/${id}`,
      preview: "Return to the lab with a short-lived authorization code.",
      example: `${name} sends the browser back to the lab with a code. The lab checks state against the pending sign-in.`,
      observed: "Better Auth received an authorization code and checked state to tie the callback to the sign-in this browser started.",
    },
    {
      title: "Token exchange", icon: KeyRound, path: `Lab server → ${name}`,
      preview: "Redeem the code over a server-to-server connection.",
      example: `The lab sends the code and PKCE verifier to ${name}. It authenticates with its client secret ${secret}.`,
      observed: `Better Auth sent the code and the original PKCE verifier to ${name}. The verifier proves the redeeming client started the request. The lab authenticated with its client secret ${secret} and received ${oidc ? "an ID token and an access token" : "an access token, but no ID token"}.`,
    },
    id === "permesi" ? {
      title: "Identity verification", icon: ShieldCheck, path: "ID token · UserInfo",
      preview: "Verify the ID token, load the profile, and start a lab session.",
      example: "The lab verifies the ID token, then checks that the subject returned by UserInfo matches the token’s subject before opening a session.",
      observed: "Better Auth used Permesi’s signing keys to verify the ID token and checked its issuer, audience, expiry, and request nonce. It used the access token to fetch UserInfo, then matched the two subjects before starting the lab session.",
    } : id === "google" ? {
      title: "Identity verification", icon: ShieldCheck, path: "ID token",
      preview: "Verify the ID token and start a lab session.",
      example: "The lab verifies the ID token. It already contains the name and email, so the lab does not call UserInfo.",
      observed: "Better Auth used Google’s signing keys to verify the ID token and checked its issuer, audience, expiry, and request nonce. The token already contained your name and email, so the lab did not call UserInfo.",
    } : {
      title: "Account lookup", icon: ShieldCheck, path: "api.github.com/user · /user/emails",
      preview: "Ask the provider’s API whose token it is and start a lab session.",
      example: "The lab uses the access token to read the account number and email from GitHub’s API. No signed statement says who signed in.",
      observed: "There was no signed ID token to verify. The lab used the access token to read your account number and email from GitHub’s API. It trusts the answer because the token came straight from GitHub in exchange for this sign-in’s code.",
    },
  ];
}

type LessonProps =
  | { issuer: string; available: ProviderId[]; identity?: Identity | undefined; error?: boolean; example?: never }
  | { issuer?: never; available?: never; identity?: never; error?: never; example?: ProviderId };

export function Lesson(props: LessonProps) {
  const identity = () => props.example ? exampleIdentity(props.example) : props.identity;
  // The timeline follows the provider that was used, and Permesi before a sign-in.
  const provider = () => providerById(identity()?.provider ?? "permesi")!;
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="description" content="Follow a real sign-in with Permesi, Google, or GitHub from the first redirect to a lab session." />
        <title>Sign-in with Permesi, Google, or GitHub · Permesi Lab · oauth.how</title>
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
            <a class="text-link flex items-center gap-1.5 text-sm" href="https://oauth.how/learn/">
              All lessons <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </div>
        </header>

        <main id="main" class="wrap pt-10 pb-16 md:pt-15">
          <div class="flex items-center gap-2 font-mono text-xs font-semibold tracking-wide text-accent">
            <Fingerprint size={18} aria-hidden="true" /> {identity() ? provider().protocol : "OpenID Connect and OAuth 2.0"} · {props.issuer ? "Live lab" : "Preview"}
          </div>
          <h1 class="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">Choose how to sign in</h1>
          <p class="mt-4 max-w-2xl text-lg text-muted">
            Sign in with Permesi, Google, or GitHub. All three use the Authorization Code flow with PKCE, but they differ in how the lab learns who you are.
          </p>
          <Show when={props.error}>
            <div role="alert" class="mt-6 rounded-lg border border-line bg-panel p-4">
              <h2 class="font-semibold text-error">Sign-in could not be completed</h2>
              <p class="mt-1 text-sm text-muted">Start a new attempt. If you used Permesi, check that your account is allowed to sign in to this application.</p>
            </div>
          </Show>

          <div class="mt-8 grid gap-5 lg:grid-cols-[1.25fr_1fr]">
            <section aria-labelledby="exercise-title" class="overflow-hidden rounded-xl border border-line bg-panel">
              <Show when={identity()} fallback={
                <>
                  <div class="p-5 pb-0 sm:p-6 sm:pb-0">
                    <div class="flex items-center gap-2.5">
                      <KeyRound size={20} class="text-accent" aria-hidden="true" />
                      <h2 id="exercise-title" class="text-xl font-bold tracking-tight">Run the sign-in</h2>
                    </div>
                    <p class="mt-2 text-sm text-muted">
                      {props.issuer
                        ? "Try more than one and compare the timelines. Each creates its own lab user, even with the same email."
                        : "Compare the example sign-ins. Live sign-in requires registered OAuth clients."}
                    </p>
                  </div>
                  <ul class="mt-5" aria-label="Sign-in options">
                    <For each={providers}>{(option) =>
                      <li class="border-t border-line px-5 py-4 sm:px-6">
                        <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                          <h3 class="font-bold">{option.name}</h3>
                          <span class="step-kind">{option.protocol}</span>
                        </div>
                        <p class="mt-1 text-sm text-muted">{option.summary}</p>
                        <dl class="mt-3 grid gap-2">
                          <For each={option.scopes}>{(scope) =>
                            <div class="grid items-baseline gap-1.5 sm:grid-cols-[6.5rem_1fr]">
                              <dt><code class="rounded bg-wash px-1.5 py-1 text-xs font-semibold text-accent">{scope.name}</code></dt>
                              <dd class="text-sm">{scope.description}</dd>
                            </div>
                          }</For>
                        </dl>
                        <div class="mt-4">
                          <Show when={props.issuer} fallback={
                            <a class={option.id === "permesi" ? "primary" : "secondary"} href={examplePath(option.id)}>
                              View {option.name} example <ArrowRight size={17} aria-hidden="true" />
                            </a>
                          }>
                            <Show when={props.available?.includes(option.id)} fallback={
                              <p class="text-sm text-muted">Not set up on this lab.</p>
                            }>
                              <form action={signInPath(option.id)} method="post">
                                <button class={option.id === "permesi" ? "primary" : "secondary"} type="submit">
                                  Sign in with {option.name} <ArrowRight size={17} aria-hidden="true" />
                                </button>
                              </form>
                            </Show>
                          </Show>
                        </div>
                      </li>
                    }</For>
                  </ul>
                </>
              }>{(identity) =>
                <>
                  <div class="p-5 sm:p-6">
                    <div class="flex items-center gap-2.5">
                      <UserRound size={20} class="text-accent" aria-hidden="true" />
                      <h2 id="exercise-title" class="text-xl font-bold tracking-tight">{props.example ? "Example identity" : "Signed in to the lab"}</h2>
                    </div>
                    <dl class="identity mt-4 grid gap-3 text-sm">
                      <div><dt>Provider</dt><dd>{provider().name}</dd></div>
                      <Show when={identity().name}>
                        <div><dt>Name</dt><dd>{identity().name}</dd></div>
                      </Show>
                      <div><dt>Email</dt><dd><Show when={identity().email} fallback="Not shared">
                        {identity().email} <span class="text-muted">({identity().emailVerified ? "verified" : "unverified"})</span>
                      </Show></dd></div>
                      <div><dt>Subject</dt><dd><code>{identity().subject}</code></dd></div>
                    </dl>
                  </div>
                  <div class="border-t border-line bg-subtle px-5 py-4 sm:px-6">
                    <Show when={!props.example} fallback={
                      <a class="secondary" href="/"><ArrowLeft size={17} aria-hidden="true" /> Back to preview</a>
                    }>
                      <form class="flex flex-wrap items-center gap-x-4 gap-y-2" action="/sign-out" method="post">
                        <button class="secondary" type="submit"><LogOut size={17} aria-hidden="true" /> Sign out of the lab</button>
                        <p class="text-sm text-muted">Your {provider().name} session may stay active.</p>
                      </form>
                    </Show>
                  </div>
                </>
              }</Show>
            </section>

            <section aria-labelledby="route-title" class="flow self-start rounded-xl p-5 sm:p-6">
              <div class="flex items-center gap-2.5">
                <Route class="text-cyan" size={21} aria-hidden="true" />
                <h2 id="route-title" class="text-xl font-bold tracking-tight">Where sign-in happens</h2>
              </div>
              <ol class="mt-4 grid gap-2 text-sm">
                <li><span>Your browser</span><span>Follows the redirects</span></li>
                <li class="handoff" role="presentation"><ArrowDown size={14} aria-hidden="true" /></li>
                <li><span>{identity() ? provider().name : "Provider"}</span><span>Authenticates and asks for consent</span></li>
                <li class="handoff" role="presentation"><ArrowDown size={14} aria-hidden="true" /></li>
                <li><span>Lab server</span><span>Checks who signed in and opens a session</span></li>
              </ol>
              <Show when={props.issuer && provider().id === "permesi"}>
                <p class="flow-issuer mt-4 break-all text-xs text-slate-300">
                  <span class="mr-2 font-semibold">Permesi issuer</span><code>{props.issuer}</code>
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
                  ? `The lab confirms its steps below from your completed sign-in. The login and consent details explain what ${provider().name} handles.`
                  : props.issuer
                    ? "These are the steps with Permesi. Sign in to see the steps of your provider that the lab can confirm."
                    : "Explore the steps in a Permesi sign-in."}
            </p>
            <ol class="timeline mt-5" aria-label={props.example ? "Example sign-in steps" : props.identity ? "Completed sign-in steps" : "Sign-in preview"}>
              <For each={timelineFor(provider())}>{(step) =>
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
      </body>
    </html>
  );
}
