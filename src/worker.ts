import { createLab, isLabPath, type LabStore } from "./app";
import { createAuth, type AuthDatabase } from "./auth";
import { ConfigurationError, loadAuthConfig } from "./config";

type Statement = {
  bind(...values: unknown[]): Statement;
  first(): Promise<Record<string, unknown> | null>;
  run(): Promise<unknown>;
};
type Env = {
  ASSETS: { fetch(request: Request): Promise<Response> };
  DB?: { prepare(sql: string): Statement };
} & Record<string, unknown>;

function d1Store(database: NonNullable<Env["DB"]>): LabStore {
  return {
    async claimRegistration(issuer, clientId) {
      await database.prepare("INSERT OR IGNORE INTO permesi_registration VALUES (1, ?, ?)").bind(issuer, clientId).run();
      const row = await database.prepare("SELECT issuer, clientId FROM permesi_registration WHERE id = 1").first();
      return row?.issuer === issuer && row.clientId === clientId;
    },
    async subjectFor(userId) {
      const row = await database.prepare('SELECT "accountId" FROM account WHERE "userId" = ? AND "providerId" = ?')
        .bind(userId, "permesi").first();
      return row?.accountId;
    },
  };
}

function settings(env: Env) {
  try {
    if (!env.DB) throw new ConfigurationError("Add the D1 binding DB to enable live sign-in.");
    return { ...loadAuthConfig(env as Record<string, string | undefined>), database: env.DB };
  } catch (error) {
    if (!(error instanceof ConfigurationError)) throw error;
    console.warn("Serving the static preview. " + error.message);
    return null;
  }
}

async function staticPage(request: Request, env: Env) {
  const asset = await env.ASSETS.fetch(request);
  const response = new Response(asset.body, asset);
  // Match the live pages, so Cloudflare leaves the example email alone.
  response.headers.append("Cache-Control", "no-transform");
  return response;
}

// Reuse a completed setup within an isolate. Requests never share a pending or failed one.
let lab: ReturnType<typeof createLab> | undefined;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!isLabPath(url.pathname)) return staticPage(request, env);
    const config = settings(env);
    // Deployments without live settings, and preview hostnames, keep the static lesson.
    if (!config || url.origin !== config.origin) return staticPage(request, env);
    if (!lab) {
      try {
        const store = d1Store(config.database);
        if (!await store.claimRegistration(config.issuer, config.clientId)) {
          throw new ConfigurationError("Use a separate D1 database for this issuer and client.");
        }
        const auth = await createAuth(config, config.database as AuthDatabase);
        lab = createLab({ ...config, auth, store });
      } catch (error) {
        console.error(error instanceof ConfigurationError
          ? error.message : "Could not start live sign-in. Check the D1 migration and the issuer.");
        return new Response("Live sign-in is temporarily unavailable.", {
          status: 503, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
        });
      }
    }
    return lab(request);
  },
};
