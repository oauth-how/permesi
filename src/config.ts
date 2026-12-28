export class ConfigurationError extends Error {}

type Environment = Record<string, string | undefined>;

function required(env: Environment, name: string) {
  const value = env[name];
  if (!value?.trim()) throw new ConfigurationError(`Set ${name} before starting the lab.`);
  return value;
}

function httpsOrigin(env: Environment, name: string) {
  const value = required(env, name);
  const url = URL.parse(value);
  if (!url || url.protocol !== "https:" || ![url.origin, url.origin + "/"].includes(value)) {
    throw new ConfigurationError(`${name} must be an HTTPS origin without a path, query, or fragment.`);
  }
  return url.origin;
}

// Google and GitHub are optional, but a half-finished registration is a mistake.
function optionalClient(env: Environment, prefix: string) {
  if (!env[prefix + "_CLIENT_ID"]?.trim() && !env[prefix + "_CLIENT_SECRET"]?.trim()) return undefined;
  return {
    clientId: required(env, prefix + "_CLIENT_ID"),
    clientSecret: required(env, prefix + "_CLIENT_SECRET"),
  };
}

export function loadAuthConfig(env: Environment) {
  const origin = httpsOrigin(env, "LAB_ORIGIN");
  const issuer = httpsOrigin(env, "PERMESI_ISSUER");
  const secret = required(env, "BETTER_AUTH_SECRET");
  if (secret.length < 32) throw new ConfigurationError("BETTER_AUTH_SECRET must be at least 32 characters.");
  return {
    origin, issuer, secret,
    clientId: required(env, "PERMESI_CLIENT_ID"),
    clientSecret: required(env, "PERMESI_CLIENT_SECRET"),
    google: optionalClient(env, "GOOGLE"),
    github: optionalClient(env, "GITHUB"),
  };
}

export function loadConfig(env: Environment) {
  const auth = loadAuthConfig(env);
  const certPath = env.LAB_TLS_CERT;
  const keyPath = env.LAB_TLS_KEY;
  const port = Number(env.LAB_PORT ?? (new URL(auth.origin).port || 3000));
  if (Boolean(certPath) !== Boolean(keyPath)) {
    throw new ConfigurationError("Set LAB_TLS_CERT and LAB_TLS_KEY together for direct HTTPS.");
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ConfigurationError("LAB_PORT must be an integer from 1 to 65535.");
  }
  return {
    ...auth, port,
    tls: certPath && keyPath ? { certPath, keyPath } : null,
    host: env.LAB_HOST || "127.0.0.1",
    databasePath: env.LAB_DATABASE || ".local/lab.sqlite",
  };
}
