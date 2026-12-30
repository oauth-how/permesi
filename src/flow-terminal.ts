import { discoveryPath, scopes } from "./auth";
import { exampleBasic } from "./flow-example";

export function discoveryCommand(tool: "curl" | "xh", issuer = "https://auth.permesi.dev") {
  const quotedIssuer = "'" + issuer.replaceAll("'", "'\\''") + "'";
  const command = tool === "curl" ? "curl --fail-with-body --silent --show-error" : "xh --ignore-stdin --body GET";
  return String.raw`ISSUER=${quotedIssuer}
DISCOVERY=$(${command} "$ISSUER${discoveryPath}")
printf '%s\n' "$DISCOVERY" | jq '{issuer, authorization_endpoint,
  token_endpoint, userinfo_endpoint, jwks_uri, token_endpoint_auth_methods_supported}'`;
}

const scope = scopes.map(({ name }) => name).join(" ");

export const authorizationCommand = String.raw`CLIENT_ID='your test app client ID'
REDIRECT_URI='https://your-test-app.example/callback'
AUTHORIZATION_ENDPOINT=$(printf '%s\n' "$DISCOVERY" | jq -er '.authorization_endpoint')
CODE_VERIFIER=$(openssl rand -hex 32)
CODE_CHALLENGE=$(printf '%s' "$CODE_VERIFIER" | openssl dgst -sha256 -binary \
  | openssl base64 -A | tr '+/' '-_' | tr -d '=')
STATE=$(openssl rand -hex 16)
NONCE=$(openssl rand -hex 16)

jq -nr --arg endpoint "$AUTHORIZATION_ENDPOINT" --arg id "$CLIENT_ID" \
  --arg redirect "$REDIRECT_URI" --arg state "$STATE" --arg nonce "$NONCE" \
  --arg challenge "$CODE_CHALLENGE" --arg scope '${scope}' '
    $endpoint + "?" + ({response_type: "code", client_id: $id,
      redirect_uri: $redirect, scope: $scope, state: $state, nonce: $nonce,
      code_challenge: $challenge, code_challenge_method: "S256", prompt: "consent"}
      | to_entries | map(.key + "=" + (.value | @uri)) | join("&"))'`;

export const callbackCommand = String.raw`printf 'Expected state: %s\n' "$STATE"
printf 'If state matches, paste the code from your callback: '
IFS= read -rs CODE
printf '\n'`;

export const basicDecodeCommand = String.raw`printf '%s' '${exampleBasic.encoded}' | openssl base64 -d -A
printf '\n'`;

const readTokenEndpoint = String.raw`TOKEN_ENDPOINT=$(printf '%s\n' "$DISCOVERY" | jq -er '.token_endpoint')`;

export const tokenCurlCommand = String.raw`${readTokenEndpoint}
TOKEN_RESPONSE=$(curl --fail-with-body --silent --show-error --basic \
  --user "$CLIENT_ID" \
  --data-urlencode 'grant_type=authorization_code' \
  --data-urlencode "code=$CODE" \
  --data-urlencode "redirect_uri=$REDIRECT_URI" \
  --data-urlencode "code_verifier=$CODE_VERIFIER" \
  "$TOKEN_ENDPOINT")`;

export const tokenXhCommand = String.raw`${readTokenEndpoint}
TOKEN_RESPONSE=$(xh --ignore-stdin --body --form --auth-type basic --auth "$CLIENT_ID" \
  POST "$TOKEN_ENDPOINT" grant_type=authorization_code \
  "code=$CODE" "redirect_uri=$REDIRECT_URI" "code_verifier=$CODE_VERIFIER")`;

export const tokenResponseCommand = String.raw`printf '%s\n' "$TOKEN_RESPONSE" | jq '
  if has("error") then {error}
  else {token_type, expires_in, scope,
    received_id_token: has("id_token"), received_access_token: has("access_token")}
  end'`;

export const userInfoCommand = String.raw`USERINFO_ENDPOINT=$(printf '%s\n' "$DISCOVERY" | jq -er '.userinfo_endpoint')
ACCESS_TOKEN=$(printf '%s\n' "$TOKEN_RESPONSE" | jq -er '.access_token') &&
  curl --fail-with-body --silent --show-error \
    --header "Authorization: Bearer $ACCESS_TOKEN" "$USERINFO_ENDPOINT"`;

export const jwksCommand = String.raw`JWKS_URI=$(printf '%s\n' "$DISCOVERY" | jq -er '.jwks_uri')
xh --ignore-stdin --body GET "$JWKS_URI" | jq '.keys[] | {kid, kty, alg}'`;
