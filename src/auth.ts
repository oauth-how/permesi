import { betterAuth, type BetterAuthOptions } from "better-auth";
import { genericOAuth } from "better-auth/plugins/generic-oauth";
import { recordExchange, sessionTrace } from "./flow-trace";

export const callbackPath = "/api/auth/callback/permesi";
export const discoveryPath = "/.well-known/openid-configuration";
export const authCookiePrefix = "permesi-lab";
export const scopes = [
  { name: "openid", description: "Start an OpenID Connect sign-in and request an ID token." },
  { name: "profile", description: "Request basic profile claims, such as a display name." },
  { name: "email", description: "Request your email address and its verification status." },
];

export type AuthDatabase = NonNullable<BetterAuthOptions["database"]>;
export type Auth = Awaited<ReturnType<typeof createAuth>>;

type AuthConfig = {
  origin: string;
  issuer: string;
  clientId: string;
  clientSecret: string;
  secret: string;
};

export async function createAuth(config: AuthConfig, database: AuthDatabase) {
  // Keep the linked subject, but discard provider credentials before either database write.
  const discardTokens = async () => ({
    data: {
      accessToken: null, refreshToken: null, idToken: null,
      accessTokenExpiresAt: null, refreshTokenExpiresAt: null,
    },
  });
  const options = {
    appName: "Permesi Lab",
    baseURL: config.origin,
    secret: config.secret,
    database,
    logger: { disabled: true },
    onAPIError: { errorURL: config.origin + "/sign-in-error", onError: () => {} },
    advanced: { cookiePrefix: authCookiePrefix, useSecureCookies: true, ipAddress: { disableIpTracking: true } },
    session: {
      expiresIn: 60 * 60, disableSessionRefresh: true,
      additionalFields: { flowTrace: { type: "string", required: false, input: false } },
    },
    account: {
      accountLinking: { enabled: false },
      storeAccountCookie: false,
    },
    databaseHooks: {
      account: { create: { before: discardTokens }, update: { before: discardTokens } },
      session: { create: { before: async () => {
        const flowTrace = sessionTrace();
        if (flowTrace) return { data: { flowTrace } };
      } } },
    },
    user: {
      additionalFields: {
        contactEmail: { type: "string", required: false },
        contactEmailVerified: { type: "boolean", required: false },
      },
    },
    plugins: [
      genericOAuth({
        config: [{
          providerId: "permesi",
          name: "Permesi",
          discoveryUrl: config.issuer + discoveryPath,
          requireIdTokenVerification: true,
          clientId: config.clientId,
          clientSecret: config.clientSecret,
          tokenEndpointAuth: { method: "client_secret_basic" },
          scopes: scopes.map(({ name }) => name),
          redirectURI: config.origin + callbackPath,
          pkce: true,
          prompt: "consent",
          disableProviderLogout: true,
          overrideUserInfo: true,
          // Better Auth needs a unique email per user, but an address can move to somebody else.
          // Key each lab user by the permanent subject, and keep the shared address as an attribute.
          mapProfileToUser: (profile) => ({
            image: undefined,
            email: `${profile.sub}@permesi.invalid`,
            emailVerified: false,
            contactEmail: typeof profile.email === "string" ? profile.email : null,
            contactEmailVerified: profile.emailVerified === true,
          }),
          accountSubject: ({ tokens, profile }) => {
            // Generic OAuth verifies the ID token and matches its subject to UserInfo
            // before this hook. An ID-token profile would carry its required iss claim.
            if (!tokens.idToken || !tokens.accessToken ||
                typeof profile?.sub !== "string" || !profile.sub || "iss" in profile) {
              throw new Error("The lesson requires an ID token and a matching UserInfo response.");
            }
            recordExchange({ ...tokens, idToken: tokens.idToken, accessToken: tokens.accessToken }, profile);
            return profile.sub;
          },
        }],
      }),
    ],
  } satisfies BetterAuthOptions;

  const auth = betterAuth(options);
  const context = await auth.$context;
  if (!context.socialProviders.some((provider) =>
    provider.id === "permesi" && provider.issuer === config.issuer &&
    provider.idToken && provider.requiresIdTokenNonce
  )) {
    throw new Error("Permesi discovery did not register the configured issuer with ID-token verification.");
  }
  return auth;
}
