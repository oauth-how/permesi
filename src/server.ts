import { readFileSync, mkdirSync } from "node:fs";
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer as httpServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createServer as httpsServer } from "node:https";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fromNodeHeaders } from "better-auth/node";
import { getMigrations } from "better-auth/db/migration";
import { createLab, lessonHtml, pageHeaders, type LabStore } from "./app";
import { createAuth } from "./auth";
import { ConfigurationError, loadConfig } from "./config";
import { examplePath, providers } from "./providers";
import "./styles.css";

function page(response: ServerResponse, props: Parameters<typeof lessonHtml>[0]) {
  response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(lessonHtml(props));
}

function setPageHeaders(response: ServerResponse) {
  for (const [name, value] of Object.entries(pageHeaders)) response.setHeader(name, value);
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
    const example = providers.find(({ id }) => examplePath(id) === url.pathname.replace(/\/?$/, "/"));
    if (example) return page(response, { example: example.id });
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
  await mkdir(output, { recursive: true });
  await Promise.all([
    writeFile(new URL("index.html", output), lessonHtml({})),
    ...providers.map(async ({ id }) => {
      const directory = new URL("." + examplePath(id), output);
      await mkdir(directory, { recursive: true });
      await writeFile(new URL("index.html", directory), lessonHtml({ example: id }));
    }),
    cp(new URL("./assets/", import.meta.url), new URL("assets/", output), { recursive: true }),
    // Fonts and styles never need the Function.
    writeFile(new URL("_routes.json", output), JSON.stringify({ version: 1, include: ["/*"], exclude: ["/assets/*"] })),
  ]);
  console.log("Static preview is ready in dist/preview.");
}

function sqliteStore(database: DatabaseSync): LabStore {
  database.exec(`CREATE TABLE IF NOT EXISTS permesi_registration (
    id INTEGER PRIMARY KEY CHECK (id = 1), issuer TEXT NOT NULL, clientId TEXT NOT NULL
  )`);
  return {
    async claimRegistration(issuer, clientId) {
      database.prepare("INSERT OR IGNORE INTO permesi_registration VALUES (1, ?, ?)").run(issuer, clientId);
      const row = database.prepare("SELECT issuer, clientId FROM permesi_registration WHERE id = 1").get();
      return row?.issuer === issuer && row.clientId === clientId;
    },
    async accountFor(userId) {
      return database.prepare('SELECT "providerId", "accountId" FROM account WHERE "userId" = ?').get(userId);
    },
  };
}

async function main() {
  const config = loadConfig(process.env);
  const { origin, issuer, clientId, databasePath } = config;
  process.umask(0o077);
  mkdirSync(dirname(databasePath), { recursive: true });
  const database = new DatabaseSync(databasePath);
  const store = sqliteStore(database);
  if (!await store.claimRegistration(issuer, clientId)) {
    throw new ConfigurationError("Set LAB_DATABASE to a separate file for this issuer and client.");
  }

  const auth = await createAuth(config, database).then(async (auth) => {
    await (await getMigrations(auth.options)).runMigrations();
    return auth;
  }).catch(() => {
    throw new ConfigurationError("Could not initialize Better Auth. Check the issuer, TLS trust, and SQLite access.");
  });
  const lab = createLab({ ...config, auth, store });

  async function respond(request: IncomingMessage, response: ServerResponse) {
    setPageHeaders(response);
    const url = URL.parse(request.url ?? "/", origin);
    if (!url || url.origin !== origin) {
      response.writeHead(400).end();
      return;
    }
    const { method } = request;
    if (method === "GET" && await serveAsset(response, url.pathname)) return;
    if (method !== "GET" && method !== "POST") {
      response.writeHead(404).end();
      return;
    }
    // The lab forms have no fields, so request bodies are never read.
    const result = await lab(new Request(url, { method, headers: fromNodeHeaders(request.headers) }));
    const cookies = result.headers.getSetCookie();
    for (const [name, value] of result.headers) if (name !== "set-cookie") response.setHeader(name, value);
    if (cookies.length) response.setHeader("Set-Cookie", cookies);
    response.writeHead(result.status).end(await result.text());
  }

  const handler = (request: IncomingMessage, response: ServerResponse) => {
    void respond(request, response).catch(() => {
      if (response.headersSent) return response.destroy();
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
