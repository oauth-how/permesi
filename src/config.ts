export class ConfigurationError extends Error {}

function required(name: string) {
  const value = process.env[name];
  if (!value?.trim()) throw new ConfigurationError(`Set ${name} before starting the lab.`);
  return value;
}

function httpsOrigin(name: string) {
  const value = required(name);
  const url = URL.parse(value);
  if (!url || url.protocol !== "https:" || ![url.origin, url.origin + "/"].includes(value)) {
    throw new ConfigurationError(`${name} must be an HTTPS origin without a path, query, or fragment.`);
  }
  return url.origin;
}

export function loadConfig() {
  const origin = httpsOrigin("LAB_ORIGIN");
  const issuer = httpsOrigin("PERMESI_ISSUER");
  const secret = required("BETTER_AUTH_SECRET");
  const certPath = process.env.LAB_TLS_CERT;
  const keyPath = process.env.LAB_TLS_KEY;
  const port = Number(process.env.LAB_PORT ?? (new URL(origin).port || 3000));
  if (secret.length < 32) throw new ConfigurationError("BETTER_AUTH_SECRET must be at least 32 characters.");
  if (Boolean(certPath) !== Boolean(keyPath)) {
    throw new ConfigurationError("Set LAB_TLS_CERT and LAB_TLS_KEY together for direct HTTPS.");
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ConfigurationError("LAB_PORT must be an integer from 1 to 65535.");
  }
  return {
    origin, issuer, secret, port,
    tls: certPath && keyPath ? { certPath, keyPath } : null,
    host: process.env.LAB_HOST || "127.0.0.1",
    databasePath: process.env.LAB_DATABASE || ".local/lab.sqlite",
    clientId: required("PERMESI_CLIENT_ID"),
    clientSecret: required("PERMESI_CLIENT_SECRET"),
  };
}
