export type ProviderId = "permesi" | "google" | "github";
type Scope = { name: string; description: string };

export type Provider = {
  id: ProviderId;
  name: string;
  protocol: "OpenID Connect" | "OAuth 2.0";
  summary: string;
  scopes: Scope[];
};

const openid = { name: "openid", description: "Start an OpenID Connect sign-in and request an ID token." };
const profile = { name: "profile", description: "Request basic profile claims, such as a display name." };
const email = { name: "email", description: "Request your email address and its verification status." };

export const providers: Provider[] = [
  {
    id: "permesi", name: "Permesi", protocol: "OpenID Connect", scopes: [openid, profile, email],
    summary: "The ID token proves who signed in. Your name and email come from UserInfo.",
  },
  {
    id: "google", name: "Google", protocol: "OpenID Connect", scopes: [openid, profile, email],
    summary: "The same flow as Permesi, but the ID token already carries your name and email.",
  },
  {
    id: "github", name: "GitHub", protocol: "OAuth 2.0",
    scopes: [
      { name: "read:user", description: "Read your profile, including your permanent account number." },
      { name: "user:email", description: "Read your email addresses and their verification status." },
    ],
    summary: "No ID token and no nonce. The lab asks GitHub’s API whose access token it received.",
  },
];

export const providerById = (id: unknown) => providers.find((provider) => provider.id === id);
export const callbackPath = (id: ProviderId) => `/api/auth/callback/${id}`;
export const signInPath = (id: ProviderId) => `/sign-in/${id}`;
export const examplePath = (id: ProviderId) => id === "permesi" ? "/example/" : `/example/${id}/`;
export const scopeNames = (provider: Provider) => provider.scopes.map(({ name }) => name);
