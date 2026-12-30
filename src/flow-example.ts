import { callbackPath, scopes } from "./auth";

// One fictional run. The verifier reproduces the challenge, and the sample public key verifies the JWT signature.
// The token's issuer is reserved for examples and the timestamps are fixed to the time of the sample run.
const issuer = "https://issuer.example.test";
const clientId = "10000000-0000-4000-8000-000000000001";
const subject = "10000000-0000-4000-8000-000000000002";
export const exampleIdentity = { subject, name: "Alex Example", email: "alex@example.test", emailVerified: true };
const redirectUri = "https://lab.example.test" + callbackPath;
const verifier = "sample-verifier-for-oidc-exercise-A5GBKkWqTx";
const challenge = "4GdH20JfDdY_r7sP-6GjqBlhkmu03ud_i-wovpp9ZhU";
const scope = scopes.map(({ name }) => name).join(" ");
const code = "example-one-time-code";
const state = "example-state";
const nonce = "example-nonce";
const accessTokenParts = [
  "eyJhbGciOiJSUzI1NiIsImtpZCI6Imxlc3Nvbi0xIiwidHlwIjoiYXQrand0In0",
  "eyJpc3MiOiJodHRwczovL2lzc3Vlci5leGFtcGxlLnRlc3QiLCJzdWIiOiIxMDAwMDAwMC0wMDAwLTQwMDAtODAwMC0wMDAwMDAwMDAwMDIiLCJpYXQiOjE3NjAwMDAwMDAsImV4cCI6MTc2MDAwMDMwMCwiYXVkIjoiaHR0cHM6Ly9pc3N1ZXIuZXhhbXBsZS50ZXN0L3VzZXJpbmZvIiwianRpIjoiMTAwMDAwMDAtMDAwMC00MDAwLTgwMDAtMDAwMDAwMDAwMDAzIiwiY2xpZW50X2lkIjoiMTAwMDAwMDAtMDAwMC00MDAwLTgwMDAtMDAwMDAwMDAwMDAxIiwic2NvcGUiOiJvcGVuaWQgcHJvZmlsZSBlbWFpbCIsInByaW5jaXBhbF9raW5kIjoidXNlciIsImFwcGxpY2F0aW9uX2lkIjoiMTAwMDAwMDAtMDAwMC00MDAwLTgwMDAtMDAwMDAwMDAwMDA0IiwiZ3JhbnRfaWQiOiIxMDAwMDAwMC0wMDAwLTQwMDAtODAwMC0wMDAwMDAwMDAwMDUifQ",
  "ok3ebGTuwMCSVFWUDK4dSQV4FAAVS7bJ4iBvwRdSx5IGEymdEB7ZTamyoL6JYFvEb1hgmo9fGtx0AcC8hWIFn2e7k8S0WDba7cCCkPpbxIscAsTmMstOlhQOnR8rEvajQiSOaV3vig7k9AtusRpZnmeIhv7SYl6wTEHqgt8-54UBfr3BeGQehy1Odw3BXoicdXtF0IBR_za0wmF0n7UYfEGS-1U50fBAXgEEh9MZZlqxZLRwH5FcP5dtz2UiuQGhEwlLx94S-g-0eNvcOpIrJ8wJvVlAT2FBJmAZ6kPpJY2TkpzzSGA246s95dlYGpyad0HwZITlJ_q9_Xe0uxlSxA",
] as const;
const idTokenParts = [
  "eyJhbGciOiJSUzI1NiIsImtpZCI6Imxlc3Nvbi0xIiwidHlwIjoiSldUIn0",
  "eyJpc3MiOiJodHRwczovL2lzc3Vlci5leGFtcGxlLnRlc3QiLCJzdWIiOiIxMDAwMDAwMC0wMDAwLTQwMDAtODAwMC0wMDAwMDAwMDAwMDIiLCJpYXQiOjE3NjAwMDAwMDAsImV4cCI6MTc2MDAwMDMwMCwiYXVkIjoiMTAwMDAwMDAtMDAwMC00MDAwLTgwMDAtMDAwMDAwMDAwMDAxIiwiYXV0aF90aW1lIjoxNzU5OTk5OTk1LCJub25jZSI6ImV4YW1wbGUtbm9uY2UiLCJhdF9oYXNoIjoiYkFsS21yalRoc29iTTdqRDA2ZTN2ZyJ9",
  "HvGiL2UltxRuNANY5Lzpi1lNAk8l-JMqTFA0jSOwRKR7F1dvn8MpGRLqi9xw5fQm31TbOeVtlDwBEPubrubosUqymPMzVOuC8uBSm02iWNbvH4tsJOeYpnaPDa-oJqQ73gIJiEFie8w1fUglBWmDofH9v7dZKCaP0jzwr_QDPyB3Pb-V2R4-j-rTwKga3VgOIe8WVYFuRmbor9XQvrVnn_scyLy14qzXRwLI19snvWIzZoaOHTqvOQ-jILClLJzKVOLJYsHxU1EZYvqrdYGI8e4knYlGxIkgy3Dyezve8ZiWkQiwH5dccTu9BN627JTJOBqrxUC8TjMtC5fOTNAtKw",
] as const;
const accessToken = accessTokenParts.join(".");
const idToken = idTokenParts.join(".");

const jwks = {
  keys: [{
    kty: "RSA", kid: "lesson-1", alg: "RS256", use: "sig", e: "AQAB",
    n: "xwJ4XQ4-F51WNlAywsWeQmfUgUom8vBHVWkZ7N5MZ6_5Kit5Up4THmvQJLyoUWldwZYTJiCksV0jE7av81ACeafNtg2RuVjGtII7ndxClzUf6RH2gShYvdxVZlI395e0Jod3g6gIgifO9phgpf41YCbuBAgh8NVtT6uA1Y1gVXAoPjtCGHCCrHA9pjvc_ihOZUhev26Zr7lFoos7tEN_sJasWPM8ylXOQrFt83iqL34Cf_TNi61OfQySytYFIrX2vIcgIiGtivA8N4tJS3X6QewBIUXwEa8HQiqNa9-IWmqhdl9JgJKgJrrUwybEqW5_To9jTBbApKVqVofyNwuDDw",
  }],
};

const decodeSegment = (segment: string) => atob(segment.replace(/-/g, "+").replace(/_/g, "/"));
const json = (value: unknown) => JSON.stringify(value, null, 2);
const authorize = new URLSearchParams({
  response_type: "code", client_id: clientId, redirect_uri: redirectUri,
  scope, state, nonce, code_challenge: challenge, code_challenge_method: "S256", prompt: "consent",
});
const tokenRequest = new URLSearchParams({
  grant_type: "authorization_code", code, redirect_uri: redirectUri, code_verifier: verifier,
});
const basicPair = clientId + ":example-secret";
export const exampleBasic = { pair: basicPair, encoded: btoa(basicPair) };
export const exampleTokenCommand = String.raw`xh --offline --ignore-stdin --print=HB --form --auth-type basic \
  --auth '${basicPair}' POST '${issuer}/token' \
  grant_type=authorization_code \
  'code=${code}' \
  'redirect_uri=${redirectUri}' \
  'code_verifier=${verifier}'`;

export const messages = {
  discovery: json({
    issuer, authorization_endpoint: issuer + "/authorize", token_endpoint: issuer + "/token",
    revocation_endpoint: issuer + "/revoke", introspection_endpoint: issuer + "/introspect",
    userinfo_endpoint: issuer + "/userinfo", jwks_uri: issuer + "/.well-known/jwks.json",
    scopes_supported: ["openid", "profile", "email", "offline_access"],
    claims_supported: ["sub", "iss", "aud", "exp", "iat", "auth_time", "nonce", "at_hash", "name", "profile", "picture", "website", "email", "email_verified"],
    response_types_supported: ["code"], response_modes_supported: ["query"], subject_types_supported: ["public"],
    id_token_signing_alg_values_supported: ["RS256"], code_challenge_methods_supported: ["S256"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    token_endpoint_auth_methods_supported: ["client_secret_basic", "none"],
    revocation_endpoint_auth_methods_supported: ["client_secret_basic", "none"],
    introspection_endpoint_auth_methods_supported: ["client_secret_basic"],
    authorization_response_iss_parameter_supported: true,
    backchannel_logout_supported: true, backchannel_logout_session_supported: false,
    request_parameter_supported: false, request_uri_parameter_supported: false, claims_parameter_supported: false,
  }),
  authorize: `GET ${issuer}/authorize?${authorize}`,
  authorizeParameters: json(Object.fromEntries(authorize)),
  callback: `HTTP/1.1 303 See Other\nLocation: ${redirectUri}?${new URLSearchParams({ code, state, iss: issuer })}`,
  tokenRequest: `POST /token HTTP/1.1\nHost: issuer.example.test\nContent-Type: application/x-www-form-urlencoded\nAuthorization: Basic ${exampleBasic.encoded}\n\n${tokenRequest}`,
  tokenRequestParameters: json(Object.fromEntries(tokenRequest)),
  tokenResponse: json({ token_type: "Bearer", expires_in: 300, access_token: accessToken, id_token: idToken, scope }),
  idTokenHeader: json(JSON.parse(decodeSegment(idTokenParts[0]))),
  idTokenClaims: json(JSON.parse(decodeSegment(idTokenParts[1]))),
  accessTokenClaims: json(JSON.parse(decodeSegment(accessTokenParts[1]))),
  jwks: json(jwks),
  userInfoRequest: `GET /userinfo HTTP/1.1\nHost: issuer.example.test\nAuthorization: Bearer ${accessToken}`,
  userInfoResponse: json({ sub: subject, name: exampleIdentity.name, email: exampleIdentity.email, email_verified: exampleIdentity.emailVerified }),
  session: "HTTP/1.1 303 See Other\nLocation: /done\nSet-Cookie: __Secure-permesi-lab.session_token=example-lab-session; Max-Age=3600; Path=/; HttpOnly; Secure; SameSite=Lax",
};
