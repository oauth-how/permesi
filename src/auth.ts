import { betterAuth, type BetterAuthOptions } from "better-auth";
import { genericOAuth, type GenericOAuthConfig, type GenericOAuthUserInfo } from "better-auth/plugins/generic-oauth";
import { callbackPath, providerById, scopeNames, type ProviderId } from "./providers";

export type AuthDatabase = NonNullable<BetterAuthOptions["database"]>;
export type Auth = Awaited<ReturnType<typeof createAuth>>;

type Client = { clientId: string; clientSecret: string };
type AuthConfig = Client & {
  origin: string;
  issuer: string;
  secret: string;
  google?: Client | undefined;
  github?: Client | undefined;
};

const googleIssuer = "https://accounts.google.com";

async function githubProfile(accessToken: string | undefined): Promise<GenericOAuthUserInfo | null> {
  if (!accessToken) return null;
  const read = async (path: string): Promise<unknown> => {
    const response = await fetch("https://api.github.com" + path, {
      headers: {
        Accept: "application/vnd.github+json", Authorization: `Bearer ${accessToken}`, "User-Agent": "permesi-lab",
      },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error("GitHub did not return the requested account data.");
    return response.json();
  };
  const [user, emails] = await Promise.all([read("/user"), read("/user/emails")]) as [
    { id?: unknown; login?: string; name?: string | null },
    { email: string; primary: boolean; verified: boolean }[],
  ];
  // The number is permanent. A login name can be given to somebody else.
  if (typeof user.id !== "number") return null;
  const primary = emails.find((entry) => entry.primary);
  return {
    id: user.id, name: user.name || user.login || "",
    email: primary?.email, emailVerified: primary?.verified ?? false,
  };
}

function providerConfigs(config: AuthConfig): GenericOAuthConfig[] {
  const shared = (id: ProviderId, client: Client) => {
    const provider = providerById(id)!;
    return {
      providerId: id,
      name: provider.name,
      clientId: client.clientId,
      clientSecret: client.clientSecret,
      scopes: scopeNames(provider),
      redirectURI: config.origin + callbackPath(id),
      pkce: true,
      disableProviderLogout: true,
      overrideUserInfo: true,
      // Better Auth needs a unique email per user. Two providers can report the same address, and matching
      // on it would let one provider answer for the other. Key each lab user by provider and subject instead.
      mapProfileToUser: (profile: GenericOAuthUserInfo) => ({
        image: undefined,
        email: `${profile.sub ?? profile.id}@${id}.invalid`,
        emailVerified: false,
        contactEmail: typeof profile.email === "string" ? profile.email : null,
        contactEmailVerified: profile.emailVerified === true,
      }),
    };
  };
  const configs: GenericOAuthConfig[] = [{
    ...shared("permesi", config),
    discoveryUrl: config.issuer + "/.well-known/openid-configuration",
    requireIdTokenVerification: true,
    tokenEndpointAuth: { method: "client_secret_basic" },
    prompt: "consent",
    accountSubject: ({ tokens, profile }) => {
      // Generic OAuth verifies the ID token and matches its subject to UserInfo
      // before this hook. An ID-token profile would carry its required iss claim.
      if (!tokens.idToken || !tokens.accessToken ||
          typeof profile?.sub !== "string" || !profile.sub || "iss" in profile) {
        throw new Error("The lesson requires an ID token and a matching UserInfo response.");
      }
      return profile.sub;
    },
  }];
  if (config.google) configs.push({
    ...shared("google", config.google),
    discoveryUrl: googleIssuer + "/.well-known/openid-configuration",
    requireIdTokenVerification: true,
    tokenEndpointAuth: { method: "client_secret_basic" },
    prompt: "select_account",
    accountSubject: ({ tokens, profile }) => {
      // Google puts the email in the verified ID token, so Generic OAuth uses its claims and skips UserInfo.
      if (!tokens.idToken || typeof profile?.sub !== "string" || !profile.sub || profile.iss !== googleIssuer) {
        throw new Error("The lesson requires the claims of a verified Google ID token.");
      }
      return profile.sub;
    },
  });
  if (config.github) configs.push({
    ...shared("github", config.github),
    authorizationUrl: "https://github.com/login/oauth/authorize",
    tokenUrl: "https://github.com/login/oauth/access_token",
    tokenEndpointAuth: { method: "client_secret_post" },
    prompt: "select_account",
    getUserInfo: (tokens) => githubProfile(tokens.accessToken),
  });
  return configs;
}

export async function createAuth(config: AuthConfig, database: AuthDatabase) {
  // Keep the linked subject, but discard provider credentials before either database write.
  const discardTokens = async () => ({
    data: {
      accessToken: null, refreshToken: null, idToken: null,
      accessTokenExpiresAt: null, refreshTokenExpiresAt: null,
    },
  });
  const configs = providerConfigs(config);
  const options = {
    appName: "Permesi Lab",
    baseURL: config.origin,
    secret: config.secret,
    database,
    logger: { disabled: true },
    onAPIError: { errorURL: config.origin + "/sign-in-error", onError: () => {} },
    advanced: { cookiePrefix: "permesi-lab", useSecureCookies: true, ipAddress: { disableIpTracking: true } },
    session: { expiresIn: 60 * 60, disableSessionRefresh: true },
    account: {
      accountLinking: { enabled: false },
      storeAccountCookie: false,
    },
    databaseHooks: { account: { create: { before: discardTokens }, update: { before: discardTokens } } },
    user: {
      additionalFields: {
        contactEmail: { type: "string", required: false },
        contactEmailVerified: { type: "boolean", required: false },
      },
    },
    plugins: [genericOAuth({ config: configs })],
  } satisfies BetterAuthOptions;

  const auth = betterAuth(options);
  const context = await auth.$context;
  const expected = [["permesi", config.issuer], ...(config.google ? [["google", googleIssuer]] : [])];
  for (const [id, issuer] of expected) {
    if (!context.socialProviders.some((provider) =>
      provider.id === id && provider.issuer === issuer && provider.idToken && provider.requiresIdTokenNonce
    )) {
      throw new Error("Discovery did not register the expected issuer with ID-token verification.");
    }
  }
  return auth;
}
