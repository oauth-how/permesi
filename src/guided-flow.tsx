import { ArrowLeft, ArrowRight, ArrowUpRight, FileCode, Monitor, Pause, Play, Server, ShieldCheck } from "lucide-solid";
import { For, Show } from "solid-js";
import { messages } from "./flow-example";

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
    explanation: "The browser carries the requested scopes, a return address, and a PKCE challenge. Permesi signs you in and asks you to approve what the lab requested.",
    samples: [["Authorization request", messages.authorize], ["Decoded request parameters", messages.authorizeParameters]],
  },
  {
    label: "Callback", title: "Return to the lab with a code", from: "Permesi", to: "Browser", packet: "Redirect with code",
    explanation: "After consent, Permesi redirects the browser to the lab’s callback. The lab checks that state matches the request it started. The code is short-lived and can be exchanged once.",
    samples: [["Redirect response", messages.callback]],
  },
  {
    label: "Send code", title: "Exchange the code for tokens", from: "Lab server", to: "Permesi", packet: "Token request",
    explanation: "The lab’s server sends the code and the original PKCE verifier directly to Permesi. Permesi hashes the verifier and checks it against the challenge that went out with the browser. HTTP Basic identifies the lab to Permesi.",
    samples: [["Token request", messages.tokenRequest], ["Decoded form body", messages.tokenRequestParameters]],
  },
  {
    label: "Receive tokens", title: "Read the token response", from: "Permesi", to: "Lab server", packet: "Token response",
    explanation: "The ID token is addressed to the lab and identifies the signed-in person. The access token gives the lab permission to call UserInfo. Both arrive in a response to the server.",
    samples: [["Token response", messages.tokenResponse], ["Decoded ID token header", messages.idTokenHeader], ["Decoded ID token claims", messages.idTokenClaims], ["Decoded access token claims", messages.accessTokenClaims]],
  },
  {
    label: "Verify identity", title: "Verify the identity and open a session", from: "Lab server", to: "Browser", packet: "Lab session",
    explanation: "The lab checks the ID token using Permesi’s public key, then calls UserInfo with the access token. The subject must match in both places. Once the checks pass, the browser gets a lab session cookie.",
    samples: [["UserInfo response", messages.userInfoResponse], ["UserInfo request", messages.userInfoRequest], ["Public signing keys (JWKS)", messages.jwks], ["Lab session response", messages.session]],
  },
] as const;

export function GuidedFlow(props: { live: boolean }) {
  return (
    <section class="guide mt-6" data-guide={props.live ? "live" : "example"} aria-label="Interactive sign-in timeline" hidden>
      <div class="flex flex-wrap items-center gap-3" data-guide-intro>
        <button class="primary" type="button" data-guide-start><Play size={17} aria-hidden="true" /> Start flow</button>
        <p class="text-sm text-muted">{props.live ? "Follow a real sign-in, one message at a time." : "Walk through a fictional sign-in at your own pace."}</p>
      </div>
      <div class="guide-frame flow rounded-xl" data-guide-player hidden>
        <div class="guide-top">
          <span class="guide-paused"><Pause size={14} aria-hidden="true" /> Paused here</span>
          <span class="text-xs font-semibold text-slate-300">{props.live ? "Live sign-in walkthrough" : "Practice walkthrough"}</span>
        </div>
        <ol class="guide-track" data-guide-track aria-label="Walkthrough progress">
          <For each={steps}>{(step) => <li>{step.label}</li>}</For>
        </ol>
        <For each={steps}>{(step, index) => {
          const From = actors[step.from];
          const To = actors[step.to];
          return (
            <section class="guide-scene" data-guide-scene hidden>
              <div class="guide-explanation">
                <p class="text-xs font-semibold text-accent">Step {index() + 1} of {steps.length} · {step.label}</p>
                <h2 class="mt-1 text-2xl font-bold tracking-tight" tabindex="-1">{step.title}</h2>
                <p class="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{step.explanation}</p>
                <Show when={index() === 1 && props.live}>
                  <p class="mt-2 text-sm text-muted">Sign-in opens in a new tab. Choose a sign-in method on Permesi, approve the request, then return to this tab.</p>
                </Show>
                <Show when={index() === 2 && props.live}>
                  <p class="mt-2 text-sm text-muted">Once the sign-in tab says you’re signed in, check the lab session here to continue.</p>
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
                <p class="mb-2 text-xs font-semibold text-muted">Example messages · fictional values</p>
                <For each={step.samples}>{([title, value], sampleIndex) =>
                  <details class="guide-sample" open={sampleIndex() === 0}>
                    <summary><FileCode size={16} aria-hidden="true" /> {title}</summary>
                    <div class="guide-code">
                      <pre tabindex="0" aria-label={title}><code>{value}</code></pre>
                      <button class="secondary" type="button" data-guide-copy>Copy</button>
                      <span class="text-xs text-muted" role="status" />
                    </div>
                  </details>
                }</For>
              </div>
            </section>
          );
        }}</For>
        <div class="guide-controls">
          <p class="guide-status text-sm text-muted" role="status" data-guide-status />
          <div class="flex flex-wrap gap-2">
            <button class="secondary" type="button" data-guide-back><ArrowLeft size={17} aria-hidden="true" /> Back</button>
            <button class="guide-continue" type="button" data-guide-next><span>Continue</span><ArrowRight size={17} aria-hidden="true" /></button>
            <Show when={props.live}>
              <form method="post" action="/sign-in" target="_blank" rel="noopener" data-guide-sign-in hidden>
                <button class="guide-continue" type="submit">Open Permesi <ArrowUpRight size={17} aria-hidden="true" /></button>
              </form>
              <button class="secondary" type="button" data-guide-retry hidden>Open sign-in again</button>
            </Show>
            <a class="guide-continue" href={props.live ? "/done" : "/example/"} data-guide-finish hidden>
              {props.live ? "View your lab session" : "View example identity"}<ArrowRight size={17} aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
