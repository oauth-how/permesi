import { AsyncLocalStorage } from "node:async_hooks";
import { Buffer } from "node:buffer";

type Payload = Record<string, string | number | boolean | string[]>;

export type FlowTrace = {
  callback: Payload;
  tokenResponse?: Payload;
  idHeader?: Payload;
  idClaims?: Payload;
  accessClaims?: Payload;
  userInfo?: Payload;
};

export type LiveMessages = Partial<Record<"callback" | "tokenRequest" | "tokenResponse" | "idHeader" | "idClaims" | "accessClaims" | "userInfoRequest" | "userInfo" | "jwks" | "session", string>>;

const currentTrace = new AsyncLocalStorage<FlowTrace>();

export function traceCallback(url: URL, run: () => Promise<Response>) {
  const issuer = url.searchParams.get("iss");
  return currentTrace.run({
    callback: {
      redirect_uri: url.origin + url.pathname,
      ...(url.searchParams.has("code") && { code: "[received and exchanged]" }),
      ...(url.searchParams.has("state") && { state: "[matched to the authorization request]" }),
      ...(issuer && { iss: issuer }),
    },
  }, run);
}

// Only fields selected for the lesson are retained. No bearer strings or client credentials enter the trace.
function selectFields(value: unknown, keys: string[]): Payload {
  if (!value || typeof value !== "object") return {};
  const source = value as Record<string, unknown>;
  const selected: Payload = {};
  for (const key of keys) {
    const field = source[key];
    if (typeof field === "string" || typeof field === "number" || typeof field === "boolean") selected[key] = field;
    else if (Array.isArray(field) && field.every((item) => typeof item === "string")) selected[key] = field;
  }
  return selected;
}

function jwtFields(token: string, segment: number, keys: string[]) {
  try {
    return selectFields(JSON.parse(Buffer.from(token.split(".")[segment] ?? "", "base64url").toString("utf8")), keys);
  } catch {
    return {};
  }
}

export function recordExchange(tokens: {
  accessToken: string; idToken: string; refreshToken?: string | undefined; raw?: unknown;
}, profile: unknown) {
  const trace = currentTrace.getStore();
  if (!trace) return;
  trace.tokenResponse = {
    ...selectFields(tokens.raw, ["token_type", "expires_in", "scope"]),
    access_token: "[received]", id_token: "[received and verified]",
    ...(tokens.refreshToken && { refresh_token: "[received]" }),
  };
  trace.idHeader = jwtFields(tokens.idToken, 0, ["alg", "kid", "typ"]);
  trace.idClaims = jwtFields(tokens.idToken, 1, ["iss", "sub", "aud", "iat", "exp", "auth_time"]);
  trace.accessClaims = jwtFields(tokens.accessToken, 1, ["iss", "sub", "aud", "iat", "exp", "scope"]);
  trace.userInfo = selectFields(profile, ["sub", "name", "email", "email_verified", "profile", "picture", "website"]);
}

export function sessionTrace() {
  const trace = currentTrace.getStore();
  if (trace?.tokenResponse) return JSON.stringify(trace);
}

export function readTrace(value: string | null | undefined): FlowTrace | undefined {
  if (!value) return;
  try { return JSON.parse(value) as FlowTrace; } catch { return; }
}

export function liveMessages(expiresAt: string, trace?: FlowTrace, discovery?: string, jwks?: string): LiveMessages {
  const json = (value: unknown) => JSON.stringify(value, null, 2);
  const session = json({ status: "connected", expires_at: expiresAt });
  if (!trace) return { session };
  const metadata = discovery ? JSON.parse(discovery) as { token_endpoint?: string; userinfo_endpoint?: string } : undefined;
  return {
    callback: json(trace.callback),
    tokenRequest: json({
      method: "POST", endpoint: metadata?.token_endpoint, authentication: "client_secret_basic",
      content_type: "application/x-www-form-urlencoded",
      body: {
        grant_type: "authorization_code", redirect_uri: trace.callback.redirect_uri,
        code: "[authorization code from the callback]", code_verifier: "[held by the lab]",
      },
    }),
    tokenResponse: trace.tokenResponse && json(trace.tokenResponse),
    idHeader: trace.idHeader && json(trace.idHeader),
    idClaims: trace.idClaims && json(trace.idClaims),
    accessClaims: trace.accessClaims && json(trace.accessClaims),
    userInfoRequest: metadata?.userinfo_endpoint && json({
      method: "GET", endpoint: metadata.userinfo_endpoint, authorization: "Bearer [access token held by the lab]",
    }),
    userInfo: trace.userInfo && json(trace.userInfo),
    jwks,
    session,
  };
}
