import { readFileSync, mkdirSync } from "node:fs";
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer as httpServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createServer as httpsServer } from "node:https";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fromNodeHeaders } from "better-auth/node";
import { createComponent } from "solid-js";
import { renderToString } from "solid-js/web";
import { callbackPath, createAuth, scopes } from "./auth";
import { ConfigurationError, loadConfig } from "./config";
import { Lesson, type Identity } from "./lesson";
import "./styles.css";

const done = "/done";
const failure = "/sign-in-error";

function redirect(response: ServerResponse, location: string, authResponse?: Response) {
  const cookies = authResponse?.headers.getSetCookie();
  if (cookies?.length) response.setHeader("Set-Cookie", cookies);
  response.writeHead(303, { Location: location }).end();
}

function lessonHtml(props: Parameters<typeof Lesson>[0]) {
  return "<!doctype html>" + renderToString(() => createComponent(Lesson, props));
}

function page(response: ServerResponse, props: Parameters<typeof Lesson>[0]) {
  const html = lessonHtml(props);
  response.writeHead(props.error ? 400 : 200, { "Content-Type": "text/html; charset=utf-8" });
  response.end(html);
}

function setPageHeaders(response: ServerResponse) {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Referrer-Policy", "same-origin");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'");
}

async function serveAsset(response: ServerResponse, pathname: string) {
  if (!/^\/assets\/[a-zA-Z0-9_-]+\.(css|woff2)$/.test(pathname)) return false;
  const asset = await readFile(new URL("." + pathname, import.meta.url)).catch(() => null);
  if (!asset) {
    response.writeHead(404).end();
    return true;
  }
  response.writeHead(200, {
    "Cache-Control": "public, max-age=3600",
    "Content-Type": pathname.endsWith(".css") ? "text/css; charset=utf-8" : "font/woff2",
  }).end(asset);
  return true;
}

async function listen(
  server: ReturnType<typeof httpServer> | ReturnType<typeof httpsServer>,
  port: number,
  host: string,
) {
  server.on("clientError", (_error, socket) => { socket.destroy(); });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, resolve);
  });
}

async function preview() {
  const host = "127.0.0.1";
  const port = 4173;
  const origin = `http://${host}:${port}`;
  const server = httpServer((request, response) => {
    setPageHeaders(response);
    const url = URL.parse(request.url ?? "/", origin);
    if (request.method !== "GET" || url?.origin !== origin) {
      return response.writeHead(404).end();
    }
    if (url.pathname === "/") return page(response, {});
    if (url.pathname === "/example" || url.pathname === "/example/") return page(response, { example: true });
    void serveAsset(response, url.pathname).then((served) => {
      if (!served) response.writeHead(404).end();
    });
  });
  await listen(server, port, host).catch(() => {
    throw new ConfigurationError(`Could not start the preview at ${origin}. Check whether port ${port} is in use.`);
  });
  console.log(`Permesi Lab preview is ready at ${origin}`);
}

async function exportPreview() {
  const output = new URL("./preview/", import.meta.url);
  const example = new URL("example/", output);
  await mkdir(example, { recursive: true });
  await Promise.all([
    writeFile(new URL("index.html", output), lessonHtml({})),
    writeFile(new URL("index.html", example), lessonHtml({ example: true })),
    cp(new URL("./assets/", import.meta.url), new URL("assets/", output), { recursive: true }),
  ]);
  console.log("Static preview is ready in dist/preview.");
}

async function main() {
  const config = loadConfig();
  const { origin, issuer, clientId, databasePath } = config;
  process.umask(0o077);
  mkdirSync(dirname(databasePath), { recursive: true });
  const database = new DatabaseSync(databasePath);
  database.exec(`CREATE TABLE IF NOT EXISTS lab_registration (
    id INTEGER PRIMARY KEY CHECK (id = 1), issuer TEXT NOT NULL, clientId TEXT NOT NULL
  )`);
  database.prepare("INSERT OR IGNORE INTO lab_registration VALUES (1, ?, ?)").run(issuer, clientId);
  const registration = database.prepare("SELECT issuer, clientId FROM lab_registration WHERE id = 1").get();
  if (registration?.issuer !== issuer || registration.clientId !== clientId) {
    throw new ConfigurationError("Set LAB_DATABASE to a separate file for this issuer and client.");
  }

  const auth = await createAuth(config, database).catch(() => {
    throw new ConfigurationError("Could not initialize Better Auth. Check the issuer, TLS trust, and SQLite access.");
  });
  const subjectFor = database.prepare('SELECT "accountId" FROM account WHERE "userId" = ? AND "providerId" = ?');

  async function identityFor(headers: Headers): Promise<Identity | undefined> {
    const session = await auth.api.getSession({ headers });
    if (!session) return;
    const account = subjectFor.get(session.user.id, "permesi");
    if (typeof account?.accountId !== "string") return;
    const { name, email, emailVerified } = session.user;
    return { name, email, emailVerified, subject: account.accountId };
  }

  function authPost(path: string, request: IncomingMessage, body: object) {
    const headers = fromNodeHeaders(request.headers);
    headers.delete("content-length");
    headers.set("content-type", "application/json");
    return auth.handler(new Request(origin + path, {
      method: "POST", headers, body: JSON.stringify(body),
    }));
  }

  async function route(request: IncomingMessage, response: ServerResponse) {
    setPageHeaders(response);

    const url = URL.parse(request.url ?? "/", origin);
    if (!url || url.origin !== origin) {
      response.writeHead(400).end();
      return;
    }
    const { pathname } = url;
    const method = request.method;
    if (method === "GET" && await serveAsset(response, pathname)) return;
    if (method === "GET" && pathname === callbackPath) {
      response.setHeader("Referrer-Policy", "no-referrer");
      // Only Better Auth receives the query. Forward cookies and a fixed destination.
      const result = await auth.handler(new Request(origin + callbackPath + url.search, {
        headers: fromNodeHeaders(request.headers),
      }));
      const succeeded = result.status >= 300 && result.status < 400 &&
        result.headers.get("location") === origin + done;
      return redirect(response, succeeded ? done : failure, result);
    }
    if (method === "POST" && (pathname === "/sign-in" || pathname === "/sign-out")) {
      if (request.headers.origin !== origin) return response.writeHead(403).end();
      if (pathname === "/sign-out") {
        const result = await authPost("/api/auth/sign-out", request, {});
        return redirect(response, result.ok ? "/" : failure, result);
      }
      const result = await authPost("/api/auth/sign-in/social", request, {
        provider: "permesi",
        callbackURL: origin + done,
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
      return redirect(response, validRedirect ? authorization.href : failure, result);
    }
    if (method === "GET" && pathname === failure) {
      return page(response, { issuer, error: true });
    }
    if (method === "GET" && (pathname === "/" || pathname === done)) {
      const identity = await identityFor(fromNodeHeaders(request.headers));
      if (pathname === "/" && identity) return redirect(response, done);
      if (pathname === done && !identity) return redirect(response, "/");
      return page(response, { issuer, identity });
    }
    response.writeHead(404).end();
  }

  const handler = (request: IncomingMessage, response: ServerResponse) => {
    void route(request, response).catch(() => {
      if (response.headersSent) return response.destroy();
      if (request.method === "GET" && request.url?.split("?", 1)[0] === callbackPath) {
        return redirect(response, failure);
      }
      response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("The lab could not complete the request.");
    });
  };
  const server = config.tls
    ? httpsServer({ cert: readFileSync(config.tls.certPath), key: readFileSync(config.tls.keyPath) }, handler)
    : httpServer(handler);
  await listen(server, config.port, config.host);
  console.log("Permesi Lab is ready.");
}

const entrypoint = process.argv[2];
const start = entrypoint === "--export-preview" ? exportPreview : entrypoint === "--preview" ? preview : main;
start().catch((error: unknown) => {
  console.error(error instanceof ConfigurationError ? error.message : "Could not start the lab. Check the bind address, TLS files, and SQLite path.");
  process.exitCode = 1;
});
