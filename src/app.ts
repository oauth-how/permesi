import { createComponent } from "solid-js";
import { renderToString } from "solid-js/web";
import { callbackPath, discoveryPath, scopes, type Auth } from "./auth";
import { Lesson, type Identity, type SignInProvider } from "./lesson";

const done = "/done";
const walkthrough = "/walkthrough";
const failure = "/sign-in-error";
const labPaths = new Set(["/", done, walkthrough, failure, "/sign-in", "/sign-out", "/session-status", callbackPath]);

export type LabStore = {
  // Record the issuer and client on first use. Return false when the database belongs to another pair.
  claimRegistration(issuer: string, clientId: string): Promise<boolean>;
  subjectFor(userId: string): Promise<unknown>;
};

export const pageHeaders = {
  // Keep Cloudflare from rewriting pages, such as replacing the email with "[email protected]".
  "Cache-Control": "no-store, no-transform",
  "Referrer-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'",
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

export function createLab({ origin, issuer, auth, store }: {
  origin: string; issuer: string; auth: Auth; store: LabStore;
}) {
  async function identityFor(headers: Headers): Promise<Identity | undefined> {
    const session = await auth.api.getSession({ headers });
    if (!session) return;
    const subject = await store.subjectFor(session.user.id);
    if (typeof subject !== "string") return;
    const { name, contactEmail, contactEmailVerified } = session.user;
    return { name, email: contactEmail ?? undefined, emailVerified: contactEmailVerified === true, subject };
  }

  // Permesi publishes the providers its operators turned on. The lesson works without the list.
  async function signInProviders(): Promise<SignInProvider[] | undefined> {
    try {
      const response = await fetch(issuer + "/v1/auth/providers", { signal: AbortSignal.timeout(2_000) });
      if (!response.ok) return;
      const { providers } = await response.json() as { providers?: SignInProvider[] };
      if (Array.isArray(providers) && providers.every((entry) =>
        typeof entry?.provider === "string" && typeof entry.name === "string"
      )) return providers;
    } catch {
      return;
    }
  }

  async function publicDiscovery(): Promise<string | undefined> {
    try {
      const response = await fetch(issuer + discoveryPath, { signal: AbortSignal.timeout(2_000) });
      if (!response.ok) return;
      const document = await response.json() as { issuer?: unknown } | null;
      if (document?.issuer === issuer) return JSON.stringify(document, null, 2);
    } catch {
      return;
    }
  }

  function authPost(path: string, request: Request, body: object) {
    const headers = new Headers(request.headers);
    headers.delete("content-length");
    headers.set("content-type", "application/json");
    return auth.handler(new Request(origin + path, { method: "POST", headers, body: JSON.stringify(body) }));
  }

  async function route(request: Request) {
    const url = new URL(request.url);
    if (url.origin !== origin) return reply(400);
    const { pathname } = url;
    const { method } = request;
    if (method === "GET" && pathname === "/session-status") {
      return reply(await identityFor(request.headers) ? 204 : 401);
    }
    if (method === "GET" && pathname === callbackPath) {
      // Only Better Auth receives the query. Forward cookies and a fixed destination.
      const result = await auth.handler(new Request(origin + callbackPath + url.search, { headers: request.headers }));
      const location = result.headers.get("location");
      const destination = result.status >= 300 && result.status < 400
        ? [done, walkthrough].find((path) => location === origin + path)
        : undefined;
      return callbackRedirect(destination ?? failure, result);
    }
    if (method === "POST" && (pathname === "/sign-in" || pathname === "/sign-out")) {
      if (request.headers.get("origin") !== origin) return reply(403);
      if (pathname === "/sign-out") {
        const result = await authPost("/api/auth/sign-out", request, {});
        return redirect(result.ok ? "/" : failure, result);
      }
      const result = await authPost("/api/auth/sign-in/social", request, {
        provider: "permesi",
        callbackURL: origin + (url.searchParams.get("walkthrough") === "1" ? walkthrough : done),
        errorCallbackURL: origin + failure,
        disableRedirect: true,
      });
      const action = result.ok ? await result.json() as { url?: string } : null;
      const authorization = URL.parse(action?.url ?? "");
      const parameters = authorization?.searchParams;
      const validRedirect = authorization?.origin === issuer &&
        parameters?.get("response_type") === "code" &&
        parameters.get("redirect_uri") === origin + callbackPath &&
        parameters.get("code_challenge_method") === "S256" &&
        parameters.get("scope") === scopes.map(({ name }) => name).join(" ") &&
        parameters.has("state") && parameters.has("nonce");
      return redirect(validRedirect ? authorization.href : failure, result);
    }
    if (method === "GET" && pathname === failure) return page({ issuer, error: true, discovery: await publicDiscovery() });
    if (method === "GET" && (pathname === "/" || pathname === done || pathname === walkthrough)) {
      const identity = await identityFor(request.headers);
      if (pathname === "/" && identity) return redirect(done);
      if (pathname !== "/" && !identity) return redirect("/");
      if (pathname === walkthrough) return page({ issuer, identity, resume: true, discovery: await publicDiscovery() });
      if (identity) return page({ issuer, identity });
      const [providers, discovery] = await Promise.all([signInProviders(), publicDiscovery()]);
      return page({ issuer, providers, discovery });
    }
    return reply(404);
  }

  return async (request: Request) => {
    try {
      return await route(request);
    } catch {
      if (request.method === "GET" && new URL(request.url).pathname === callbackPath) return callbackRedirect(failure);
      return reply(500, "The lab could not complete the request.", { "Content-Type": "text/plain; charset=utf-8" });
    }
  };
}
