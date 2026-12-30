import { ArrowLeft, ArrowRight, ArrowUpRight, FileCode, FlaskConical, Globe, Monitor, Pause, Play, Server, ShieldCheck, Terminal } from "lucide-solid";
import { For, Match, Show, Switch } from "solid-js";
import { discoveryPath } from "./auth";
import { exampleBasic, exampleTokenCommand, messages } from "./flow-example";
import { authorizationCommand, basicDecodeCommand, callbackCommand, discoveryCommand, jwksCommand, tokenCurlCommand, tokenResponseCommand, tokenXhCommand, userInfoCommand } from "./flow-terminal";
import type { LiveMessages } from "./flow-trace";

export const issueUrl = "https://github.com/oauth-how/permesi/issues/new";

const actors = {
  Browser: Monitor,
  "Lab server": Server,
  Permesi: ShieldCheck,
};

const steps = [
  {
    label: "Discovery", title: "Find Permesi’s endpoints", from: "Permesi", to: "Lab server", packet: "Metadata",
    explanation: "Before anyone signs in, the lab reads Permesi’s discovery document. It tells the lab where to send the browser, exchange a code, and find the public keys for checking ID tokens.",
    samples: [["Discovery response", messages.discovery]],
  },
  {
    label: "Sign in", title: "Send the browser to Permesi", from: "Browser", to: "Permesi", packet: "Authorization request",
    explanation: "The browser carries the requested scopes, a return address, and a PKCE challenge. State ties the callback to this request, and the nonce ties the eventual ID token to it. Permesi signs you in and asks you to approve what the lab requested.",
    samples: [["Decoded request parameters", messages.authorizeParameters], ["Authorization request", messages.authorize, "http"]],
  },
  {
    label: "Callback", title: "Return to the lab with a code", from: "Permesi", to: "Browser", packet: "Redirect with code",
    explanation: "After consent, Permesi redirects the browser to the lab’s callback. The lab checks that state matches the request it started. The code is short-lived and can be exchanged once.",
    samples: [["Redirect response", messages.callback, "http"]],
  },
  {
    label: "Send code", title: "Exchange the code for tokens", from: "Lab server", to: "Permesi", packet: "Token request",
    explanation: "The lab’s server sends the code and the original PKCE verifier directly to Permesi. Permesi hashes the verifier and checks it against the challenge that went out with the browser. HTTP Basic identifies the lab to Permesi.",
    samples: [["Token request", messages.tokenRequest, "http"], ["Decoded form body", messages.tokenRequestParameters]],
  },
  {
    label: "Receive tokens", title: "Read the token response", from: "Permesi", to: "Lab server", packet: "Token response",
    explanation: "The ID token is addressed to the lab and identifies the signed-in person. The access token gives the lab permission to call UserInfo. Both arrive in a response to the server.",
    samples: [["Token response", messages.tokenResponse], ["Decoded ID token header", messages.idTokenHeader], ["Decoded ID token claims", messages.idTokenClaims], ["Decoded access token claims", messages.accessTokenClaims]],
  },
  {
    label: "Verify identity", title: "Verify the identity and open a session", from: "Lab server", to: "Browser", packet: "Lab session",
    explanation: "The lab checks the ID token using Permesi’s public key, then calls UserInfo with the access token. The subject must match in both places. Once the checks pass, the browser gets a lab session cookie.",
    samples: [["UserInfo response", messages.userInfoResponse], ["UserInfo request", messages.userInfoRequest, "http"], ["Public signing keys (JWKS)", messages.jwks], ["Lab session response", messages.session, "http"]],
  },
] as const;

const liveStages = [
  undefined, undefined,
  [["callback", "Callback parameters"]],
  [["tokenRequest", "Token request fields"]],
  [["tokenResponse", "Token response fields"], ["idHeader", "Verified ID token header"], ["idClaims", "Verified ID token claims"], ["accessClaims", "Decoded access token claims"]],
  [["userInfo", "UserInfo response"], ["userInfoRequest", "UserInfo request"], ["jwks", "Current public signing keys (JWKS)"], ["session", "Lab session"]],
] as const;

function Message(props: { title: string; value: string; open?: boolean; codeId?: string; syntax?: "http" | "shell" | undefined }) {
  return (
    <details class="guide-sample" open={props.open}>
      <summary><FileCode size={16} aria-hidden="true" /> {props.title}</summary>
      <div class="guide-code">
        <pre tabindex="0" aria-label={props.title}><code id={props.codeId} data-syntax={props.syntax ?? "json"}>{props.value}</code></pre>
        <button class="secondary" type="button" data-guide-copy>Copy</button>
        <span class="text-xs text-muted" role="status" />
      </div>
    </details>
  );
}

function Command(props: { title: string; value: string }) {
  return <Message title={props.title} value={props.value} syntax="shell" />;
}

const tokenFields = [
  ["POST /token and Host", "Send a POST to the token_endpoint URL from Discovery. Its hostname appears in the Host header."],
  ["Authorization", "Authenticates the lab as an application. The client ID and client secret were issued when the lab registered with Permesi."],
  ["Content-Type", "The body is a URL-encoded form. In curl, --data-urlencode encodes each field and sends a POST."],
  ["grant_type", "authorization_code asks Permesi to exchange a code for tokens."],
  ["code", "Copy it from the callback in the previous step. Use a fresh code from your own run because each code can be redeemed once."],
  ["redirect_uri", "Send the same callback URL you used in the authorization request, character for character."],
  ["code_verifier", "Reuse the original random string from before sign-in. Its SHA-256 hash, encoded as Base64URL, is the code_challenge you sent earlier."],
] as const;

function TokenRequestFields() {
  return (
    <section class="guide-samples">
      <h3 class="mb-2 text-base font-bold">Where the token request fields come from</h3>
      <p class="mb-2 text-sm text-muted">
        This lab uses <code>client_secret_basic</code> to authenticate to Permesi’s token endpoint. Look for it in <code>token_endpoint_auth_methods_supported</code> in Discovery. The authorization request opens in your browser, and the later UserInfo request uses <code>Authorization: Bearer …</code> with the access token.
      </p>
      <dl class="grid gap-x-5 gap-y-3 rounded-md border border-line bg-subtle p-3 text-sm sm:grid-cols-[minmax(9rem,1fr)_3fr]">
        <For each={tokenFields}>{([field, description]) =>
          <div class="grid gap-1 sm:contents">
            <dt class="font-mono text-xs font-semibold text-accent">{field}</dt>
            <dd class="text-muted">{description}</dd>
          </div>
        }</For>
      </dl>
      <p class="my-2 text-sm text-muted">
        HTTP Basic joins the form-encoded client ID and secret with a colon, then Base64-encodes that pair and adds the <code>Basic</code> prefix. Base64 is reversible, so the real request uses HTTPS. Decoding the example header gives <code class="wrap-anywhere">{exampleBasic.pair}</code>.
      </p>
      <Command title="Decode the fictional Basic header" value={basicDecodeCommand} />
      <details class="guide-sample">
        <summary>Other ways to authenticate the client</summary>
        <div class="space-y-2 px-3 pb-3 text-sm text-muted">
          <p>HTTPS protects each request in transit. The client authentication method proves which application is asking for tokens.</p>
          <ul class="list-disc space-y-1 pl-5">
            <li><code>client_secret_post</code> sends the client ID and secret in the form body.</li>
            <li><code>client_secret_jwt</code> signs a JWT with a shared secret.</li>
            <li><code>private_key_jwt</code> signs a JWT with the app’s private key. Mutual TLS uses a client certificate.</li>
            <li><code>none</code> is used by public clients that can’t keep a secret. In the authorization code flow, PKCE protects the code exchange.</li>
          </ul>
          <p>For confidential clients, OAuth security guidance prefers private-key JWTs or mutual TLS when the issuer supports them. The lab uses the method registered for its client over HTTPS. <a class="text-link" href="https://www.rfc-editor.org/rfc/rfc9700.html#section-2.5">OAuth security guidance</a></p>
        </div>
      </details>
    </section>
  );
}

function TerminalStep(props: { index: number; issuer: string | undefined }) {
  return (
    <section class="guide-samples" aria-label="Terminal commands">
      <h3 class="mb-2 flex items-center gap-2 text-base font-bold"><Terminal size={18} class="text-accent" aria-hidden="true" /> Try it in a terminal</h3>
      <Switch>
        <Match when={props.index === 0}>
          <p class="mb-2 text-sm text-muted">Try either command to check the public discovery reply. To follow the full exercise, keep using the same Bash or Zsh session with jq and OpenSSL installed.</p>
          <Command title="Fetch discovery with curl" value={discoveryCommand("curl", props.issuer)} />
          <Command title="Fetch discovery with xh" value={discoveryCommand("xh", props.issuer)} />
        </Match>
        <Match when={props.index === 1}>
          <p class="mb-2 text-sm text-muted">Use an issuer where you can register a test application. In Permesi, choose <strong>Website with a server</strong>, register an HTTPS callback you control, and enable the Profile and E-mail address scopes. Enter that app’s client ID and callback below. Open the printed URL in your browser to sign in and approve consent.</p>
          <Command title="Generate an authorization URL for your test app" value={authorizationCommand} />
        </Match>
        <Match when={props.index === 2}>
          <p class="mb-2 text-sm text-muted">Read the <code>state</code> and <code>code</code> query parameters from your own callback. Check the returned state against the one you generated before supplying the code.</p>
          <Command title="Check state and enter your code" value={callbackCommand} />
        </Match>
        <Match when={props.index === 3}>
          <p class="mb-2 text-sm text-muted">Start with the offline example to see the HTTP request xh builds. The real commands use your own test app and a fresh code. Pick one command and enter that app’s client secret at the password prompt. The lab already exchanged its own code.</p>
          <Command title="Build the fictional request offline with xh" value={exampleTokenCommand} />
          <Command title="Exchange your test code with curl" value={tokenCurlCommand} />
          <Command title="Exchange your test code with xh" value={tokenXhCommand} />
        </Match>
        <Match when={props.index === 4}>
          <p class="mb-2 text-sm text-muted">Check the reply from your test exchange. Look for a Bearer token type, an expiry in seconds, and both tokens. <code>invalid_client</code> points to client authentication. For <code>invalid_grant</code>, check the callback URL and verifier, then try with a fresh code.</p>
          <Command title="Check the token reply without printing tokens" value={tokenResponseCommand} />
        </Match>
        <Match when={props.index === 5}>
          <p class="mb-2 text-sm text-muted">Request UserInfo with the access token from your test reply. Its <code>sub</code> should match the verified ID token’s <code>sub</code>. You can also list the issuer’s public signing keys and look for the ID token header’s <code>kid</code>.</p>
          <Command title="Request UserInfo with curl" value={userInfoCommand} />
          <Command title="List public signing keys with xh" value={jwksCommand} />
        </Match>
      </Switch>
    </section>
  );
}

export function GuidedFlow(props: { issuer: string | undefined; discovery: string | undefined; resume: boolean; messages?: LiveMessages | undefined }) {
  const live = Boolean(props.issuer);
  return (
    <section class="guide mt-6" data-guide={live ? "live" : "example"} data-guide-resume={props.resume ? "true" : undefined} aria-label="Interactive sign-in timeline" hidden>
      <div class="flex flex-wrap items-center gap-3" data-guide-intro>
        <button class="primary guide-start" type="button" data-guide-start><Play size={17} aria-hidden="true" /> Start flow</button>
        <p class="text-sm text-muted">{live ? "Follow a real sign-in, one message at a time." : "Walk through a fictional sign-in at your own pace."}</p>
      </div>
      <div class="guide-frame flow rounded-xl" data-guide-player hidden>
        <div class="guide-top">
          <span class="guide-paused"><Pause size={14} aria-hidden="true" /> Paused here</span>
          <span class="text-xs font-semibold text-slate-300">{live ? "Live sign-in walkthrough" : "Practice walkthrough"}</span>
        </div>
        <ol class="guide-track" data-guide-track aria-label="Walkthrough progress">
          <For each={steps}>{(step) => <li>{step.label}</li>}</For>
        </ol>
        <For each={steps}>{(step, index) => {
          const From = actors[step.from];
          const To = actors[step.to];
          const discoveryUrl = index() === 0 && props.issuer ? props.issuer + discoveryPath : undefined;
          const liveAuthorization = index() === 1 && live;
          const liveStage = live ? liveStages[index()] : undefined;
          return (
            <section class="guide-scene" data-guide-scene hidden>
              <div class="guide-explanation">
                <p class="text-xs font-semibold text-accent">Step {index() + 1} of {steps.length} · {step.label}</p>
                <h2 class="mt-1 text-2xl font-bold tracking-tight" tabindex="-1">{step.title}</h2>
                <p class="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{step.explanation}</p>
                <Show when={liveAuthorization}>
                  <p class="mt-2 text-sm text-muted">Compare the requests below. Open Permesi to send the live request in a new tab, sign in, and approve the requested scopes.</p>
                </Show>
                <Show when={index() === 2 && live}>
                  <p class="mt-2 text-sm font-semibold text-accent" role="status" data-guide-return-status />
                </Show>
                <Show when={index() === 4}>
                  <p class="mt-2 text-sm text-muted">Try decoding the example JWT or verifying its signature with the public key in the next step. Its timestamps belong to the fictional run.</p>
                </Show>
              </div>
              <figure class="guide-transfer" aria-label={`${step.from} sends ${step.packet.toLowerCase()} to ${step.to}`}>
                <div class="guide-actor" aria-hidden="true"><From size={27} />{step.from}</div>
                <div class="guide-channel" aria-hidden="true"><span>{step.packet}</span><i /></div>
                <div class="guide-actor" aria-hidden="true"><To size={27} />{step.to}</div>
              </figure>
              <div class="guide-samples">
                <Show when={discoveryUrl || liveAuthorization || liveStage} fallback={
                  <>
                    <p class="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted"><FlaskConical size={15} aria-hidden="true" /> Example messages · fictional values</p>
                    <For each={step.samples}>{([title, value, syntax], i) => <Message title={title} value={value} syntax={syntax} open={i() === 0} />}</For>
                  </>
                }>
                  <div class="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                    <div>
                      <Switch>
                        <Match when={liveAuthorization}>
                          <h3 class="flex items-center gap-1.5 text-sm font-semibold"><Globe size={16} class="text-accent" aria-hidden="true" /> Live request to Permesi</h3>
                          <p class="my-2 text-xs text-muted"><code>{props.issuer}</code></p>
                          <p class="text-sm text-muted" role="status" data-guide-auth-status />
                          <div data-guide-auth-request hidden>
                            <Message title="Live decoded request parameters" value="" codeId="live-authorization-parameters" open />
                            <Message title="Live authorization request" value="" codeId="live-authorization-url" syntax="http" />
                          </div>
                        </Match>
                        <Match when={discoveryUrl}>{(url) => <>
                          <h3 class="flex items-center gap-1.5 text-sm font-semibold"><Globe size={16} class="text-accent" aria-hidden="true" /> Live metadata from Permesi</h3>
                          <a class="text-link my-2 inline-flex items-center gap-1 text-xs" href={url()} aria-label={`Open the discovery document for ${props.issuer} in a new tab`} target="_blank" rel="noopener">
                            <code class="wrap-anywhere">{props.issuer}</code><ArrowUpRight size={14} class="shrink-0" aria-hidden="true" />
                          </a>
                          <Show when={props.discovery} fallback={
                            <p class="rounded-md border border-line bg-subtle p-3 text-sm text-muted">The lab couldn’t load the live document. Open the issuer link to try it directly.</p>
                          }>{(document) => <Message title="Discovery response" value={document()} open />}</Show>
                        </>}</Match>
                        <Match when={liveStage}>{(entries) => <>
                        <h3 class="flex items-center gap-1.5 text-sm font-semibold"><Globe size={16} class="text-accent" aria-hidden="true" /> Live run</h3>
                        <p class="my-2 text-xs text-muted">Live fields · credentials redacted</p>
                        <div data-guide-live-stage>
                          <p class="rounded-md border border-line bg-subtle p-3 text-sm text-muted" data-guide-trace-missing hidden={entries().some(([key]) => props.messages?.[key])}>
                            {props.resume ? "Start a new sign-in to capture this step." : "The live values appear here after sign-in."}
                          </p>
                          <For each={entries()}>{([key, title], i) =>
                            <div class="mb-2 last:mb-0" data-guide-trace-field={key} hidden={!props.messages?.[key]}>
                              <Message title={title} value={props.messages?.[key] ?? ""} open={i() === 0} />
                            </div>
                          }</For>
                        </div>
                        </>}</Match>
                      </Switch>
                    </div>
                    <div>
                      <h3 class="flex items-center gap-1.5 text-sm font-semibold"><FlaskConical size={16} class="text-accent" aria-hidden="true" /> Fictional example</h3>
                      <p class="my-2 text-xs text-muted"><code>https://issuer.example.test</code></p>
                      <For each={step.samples}>{([title, value, syntax], i) => <Message title={`Example ${title.toLowerCase()}`} value={value} syntax={syntax} open={i() === 0} />}</For>
                    </div>
                  </div>
                </Show>
              </div>
              <Show when={index() === 3}><TokenRequestFields /></Show>
              <TerminalStep index={index()} issuer={props.issuer} />
            </section>
          );
        }}</For>
        <div class="guide-controls">
          <p class="guide-status text-sm text-muted" role="status" data-guide-status />
          <div class="flex flex-wrap gap-2">
            <button class="secondary" type="button" data-guide-back><ArrowLeft size={17} aria-hidden="true" /> Back</button>
            <button class="guide-continue" type="button" data-guide-next><span>Continue</span><ArrowRight size={17} aria-hidden="true" /></button>
            <Show when={live}>
              <a class="guide-continue" href="#" target="_blank" rel="noopener noreferrer" data-guide-sign-in hidden>
                Open Permesi <ArrowUpRight size={17} aria-hidden="true" />
              </a>
              <button class="guide-continue" type="button" data-guide-prepare-again hidden>Prepare request again</button>
              <button class="secondary" type="button" data-guide-retry hidden>Start a new sign-in</button>
              <form method="post" action="/sign-out">
                <button type="submit" class="secondary">Restart flow</button>
              </form>
            </Show>
            <a class="guide-continue" href={live ? "/done" : "/example/"} data-guide-finish hidden>
              {live ? "View your lab session" : "View example identity"}<ArrowRight size={17} aria-hidden="true" />
            </a>
            <a class="text-link flex min-h-11 items-center gap-1 text-sm sm:ml-auto" href={issueUrl} target="_blank" rel="noopener">
              Report a problem <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
