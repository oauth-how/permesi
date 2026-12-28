import { createComponent } from "solid-js";
import { renderToString } from "solid-js/web";
import type { Auth } from "./auth";
import { Lesson, type Identity } from "./lesson";
import { callbackPath, providerById, providers, scopeNames, signInPath, type Provider, type ProviderId } from "./providers";

const done = "/done";
const failure = "/sign-in-error";
const callbacks = new Map(providers.map((provider) => [callbackPath(provider.id), provider]));
const signIns = new Map(providers.map((provider) => [signInPath(provider.id), provider]));
const labPaths = new Set(["/", done, failure, "/sign-out", ...callbacks.keys(), ...signIns.keys()]);

export type LabStore = {
  // Record the issuer and client on first use. Return false when the database belongs to another pair.
  claimRegistration(issuer: string, clientId: string): Promise<boolean>;
  // Every lab user has exactly one linked account.
  accountFor(userId: string): Promise<Record<string, unknown> | null | undefined>;
};

export const pageHeaders = {
  // Keep Cloudflare from rewriting pages, such as replacing the email with "[email protected]".
  "Cache-Control": "no-store, no-transform",
  "Referrer-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; style-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'",
};

export const isLabPath = (pathname: string) => labPaths.has(pathname);

export function lessonHtml(props: Parameters<typeof Lesson>[0]) {
  return "<!doctype html>" + renderToString(() => createComponent(Lesson, props));
}

function reply(status: number, body: string | null = null, headers: Record<string, string> = {}) {
  return new Response(body, { status, headers: { ...pageHeaders, ...headers } });
}

function page(props: Parameters<typeof Lesson>[0]) {
  return reply(props.error ? 400 : 200, lessonHtml(props), { "Content-Type": "text/html; charset=utf-8" });
}

function redirect(location: string, authResponse?: Response) {
  const response = reply(303, null, { Location: location });
  for (const cookie of authResponse?.headers.getSetCookie() ?? []) response.headers.append("Set-Cookie", cookie);
  return response;
}

function callbackRedirect(location: string, authResponse?: Response) {
  const response = redirect(location, authResponse);
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

export function createLab({ origin, issuer, google, github, auth, store }: {
  origin: string; issuer: string; google?: object | undefined; github?: object | undefined; auth: Auth; store: LabStore;
}) {
  // Where each configured provider may send the browser. A provider without a client has no entry.
  const authorizationOrigins = new Map<ProviderId, string>([["permesi", issuer]]);
  if (google) authorizationOrigins.set("google", "https://accounts.google.com");
  if (github) authorizationOrigins.set("github", "https://github.com");
  const available = [...authorizationOrigins.keys()];

  async function identityFor(headers: Headers): Promise<Identity | undefined> {
    const session = await auth.api.getSession({ headers });
    if (!session) return;
    const account = await store.accountFor(session.user.id);
    const provider = providerById(account?.providerId);
    if (!provider || typeof account?.accountId !== "string") return;
    const { name, contactEmail, contactEmailVerified } = session.user;
    return {
      provider: provider.id, name, subject: account.accountId,
      email: contactEmail ?? undefined, emailVerified: contactEmailVerified === true,
    };
  }

  function authPost(path: string, request: Request, body: object) {
    const headers = new Headers(request.headers);
    headers.delete("content-length");
    headers.set("content-type", "application/json");
    return auth.handler(new Request(origin + path, { method: "POST", headers, body: JSON.stringify(body) }));
  }

  async function startSignIn(provider: Provider, request: Request) {
    const result = await authPost("/api/auth/sign-in/social", request, {
      provider: provider.id,
      callbackURL: origin + done,
      errorCallbackURL: origin + failure,
      disableRedirect: true,
    });
    const action = result.ok ? await result.json() as { url?: string } : null;
    const authorization = URL.parse(action?.url ?? "");
    const parameters = authorization?.searchParams;
    const validRedirect = authorization && parameters &&
      authorization.origin === authorizationOrigins.get(provider.id) &&
      parameters.get("response_type") === "code" &&
      parameters.get("redirect_uri") === origin + callbackPath(provider.id) &&
      parameters.get("code_challenge_method") === "S256" &&
      parameters.get("scope") === scopeNames(provider).join(" ") &&
      parameters.has("state") && parameters.has("nonce") === (provider.protocol === "OpenID Connect");
    return redirect(validRedirect ? authorization.href : failure, result);
  }

  async function route(request: Request) {
    const url = new URL(request.url);
    if (url.origin !== origin) return reply(400);
    const { pathname } = url;
    const { method } = request;
    const requested = callbacks.get(pathname) ?? signIns.get(pathname);
    if (requested && !authorizationOrigins.has(requested.id)) return reply(404);
    if (method === "GET" && callbacks.has(pathname)) {
      // Only Better Auth receives the query. Forward cookies and a fixed destination.
      const result = await auth.handler(new Request(origin + pathname + url.search, { headers: request.headers }));
      const succeeded = result.status >= 300 && result.status < 400 &&
        result.headers.get("location") === origin + done;
      return callbackRedirect(succeeded ? done : failure, result);
    }
    if (method === "POST" && (signIns.has(pathname) || pathname === "/sign-out")) {
      if (request.headers.get("origin") !== origin) return reply(403);
      if (pathname === "/sign-out") {
        const result = await authPost("/api/auth/sign-out", request, {});
        return redirect(result.ok ? "/" : failure, result);
      }
      return startSignIn(signIns.get(pathname)!, request);
    }
    if (method === "GET" && pathname === failure) return page({ issuer, available, error: true });
    if (method === "GET" && (pathname === "/" || pathname === done)) {
      const identity = await identityFor(request.headers);
      if (pathname === "/" && identity) return redirect(done);
      if (pathname === done && !identity) return redirect("/");
      return page({ issuer, available, identity });
    }
    return reply(404);
  }

  return async (request: Request) => {
    try {
      return await route(request);
    } catch {
      if (request.method === "GET" && callbacks.has(new URL(request.url).pathname)) return callbackRedirect(failure);
      return reply(500, "The lab could not complete the request.", { "Content-Type": "text/plain; charset=utf-8" });
    }
  };
}
