import { createComponent } from "solid-js";
import { renderToString } from "solid-js/web";
import { authCookiePrefix, callbackPath, discoveryPath, scopes, type Auth } from "./auth";
import { liveMessages, readTrace, traceCallback } from "./flow-trace";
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
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'",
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

function withAuthCookies(response: Response, authResponse?: Response) {
  for (const cookie of authResponse?.headers.getSetCookie() ?? []) response.headers.append("Set-Cookie", cookie);
  return response;
}

function redirect(location: string, authResponse?: Response) {
  return withAuthCookies(reply(303, null, { Location: location }), authResponse);
}

function callbackRedirect(location: string, authResponse?: Response) {
  const response = redirect(location, authResponse);
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

export function createLab({ origin, issuer, auth, store }: {
  origin: string; issuer: string; auth: Auth; store: LabStore;
}) {
  async function connectionFor(headers: Headers) {
    const session = await auth.api.getSession({ headers });
    if (!session) return;
    const subject = await store.subjectFor(session.user.id);
    if (typeof subject !== "string") return;
    const { name, contactEmail, contactEmailVerified } = session.user;
    const identity: Identity = { name, email: contactEmail ?? undefined, emailVerified: contactEmailVerified === true, subject };
    return { identity, expiresAt: new Date(session.session.expiresAt).toISOString(), trace: readTrace(session.session.flowTrace) };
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

  async function publicSigningKeys(discovery: string | undefined): Promise<string | undefined> {
    if (!discovery) return;
    try {
      const { jwks_uri } = JSON.parse(discovery) as { jwks_uri?: string };
      const url = URL.parse(jwks_uri ?? "");
      if (url?.origin !== issuer) return;
      const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(2_000) });
      if (!response.ok) return;
      const document = await response.json() as { keys?: unknown } | null;
      if (Array.isArray(document?.keys)) return JSON.stringify(document, null, 2);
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
      const connection = await connectionFor(request.headers);
      if (!connection) return reply(401);
      if (url.searchParams.get("details") !== "1") return reply(204);
      const discovery = await publicDiscovery();
      const messages = liveMessages(connection.expiresAt, connection.trace, discovery, await publicSigningKeys(discovery));
      return reply(200, JSON.stringify(messages), { "Content-Type": "application/json; charset=utf-8" });
    }
    if (method === "GET" && pathname === callbackPath) {
      // Only Better Auth receives the query. Forward cookies and a fixed destination.
      const result = await traceCallback(url, () => auth.handler(new Request(origin + callbackPath + url.search, { headers: request.headers })));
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
        const response = redirect(result.ok ? "/" : failure, result);
        if (result.ok) {
          for (const cookie of ["state", "oauth_state"]) {
            response.headers.append("Set-Cookie", `__Secure-${authCookiePrefix}.${cookie}=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax`);
          }
        }
        return response;
      }
      const guided = url.searchParams.get("walkthrough") === "1";
      const result = await authPost("/api/auth/sign-in/social", request, {
        provider: "permesi",
        callbackURL: origin + (guided ? walkthrough : done),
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
      if (guided && url.searchParams.get("prepare") === "1") {
        if (!validRedirect) return reply(502);
        return withAuthCookies(reply(200, JSON.stringify({ url: authorization.href }), {
          "Content-Type": "application/json; charset=utf-8",
        }), result);
      }
      return redirect(validRedirect ? authorization.href : failure, result);
    }
    if (method === "GET" && pathname === failure) return page({ issuer, error: true, discovery: await publicDiscovery() });
    if (method === "GET" && (pathname === "/" || pathname === done || pathname === walkthrough)) {
      const connection = await connectionFor(request.headers);
      if (connection) {
        if (pathname === "/") return redirect(done);
        const resume = pathname === walkthrough;
        const discovery = resume ? await publicDiscovery() : undefined;
        const { identity, expiresAt, trace } = connection;
        return page({ issuer, identity, resume, discovery, expiresAt, liveMessages: liveMessages(expiresAt, trace, discovery, await publicSigningKeys(discovery)) });
      }
      if (pathname !== "/") return redirect("/");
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
