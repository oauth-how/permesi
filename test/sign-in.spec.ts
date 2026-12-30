import { expect, test } from "@playwright/test";

const callbackPath = "/api/auth/callback/permesi";

test("real Permesi sign-in, redacted timeline, and lab sign-out", async ({ page, context }) => {
  let phase = "reading test configuration";
  try {
    const lab = new URL(process.env.LAB_ORIGIN ?? "").origin;
    const issuer = new URL(process.env.PERMESI_ISSUER ?? "").origin;
    const email = process.env.PERMESI_TEST_EMAIL;
    const password = process.env.PERMESI_TEST_PASSWORD;
    const clientSecret = process.env.PERMESI_CLIENT_SECRET;
    const sessionSecret = process.env.BETTER_AUTH_SECRET;
    if (!email || !password || !clientSecret || !sessionSecret) throw new Error();

    const sensitive = new Set([password, clientSecret, sessionSecret]);
    const callbacks: URL[] = [];
    const authorizations: URL[] = [];
    context.on("request", (request) => {
      const url = new URL(request.url());
      if (url.origin === issuer && url.searchParams.get("response_type") === "code") {
        authorizations.push(url);
        for (const key of ["state", "nonce", "code_challenge"]) {
          const value = url.searchParams.get(key);
          if (value) sensitive.add(value);
        }
      }
      if (url.origin === lab && url.pathname === callbackPath) {
        callbacks.push(url);
        for (const value of url.searchParams.values()) {
          if (value && value !== issuer) sensitive.add(value);
        }
      }
    });

    phase = "checking that a failed callback only returns a clean error location";
    const marker = "private-callback-test-marker";
    const invalid = await page.request.get(lab + callbackPath + "?error_description=" + marker, {
      maxRedirects: 0,
    });
    expect(invalid.status()).toBe(303);
    expect(invalid.headers().location).toBe("/sign-in-error");
    expect(invalid.headers()["referrer-policy"]).toBe("no-referrer");
    expect((await invalid.text()).includes(marker)).toBe(false);

    phase = "opening the lesson and inspecting the requested scopes";
    await page.goto(lab);
    await expect(page.getByRole("heading", { name: "Sign in with OpenID Connect" })).toBeVisible();
    for (const scope of ["openid", "profile", "email"]) {
      await expect(page.locator("dt code").getByText(scope, { exact: true })).toBeVisible();
    }
    async function openSignIn() {
      await page.getByRole("button", { name: "Start flow" }).click();
      await expect(page.getByRole("heading", { name: "Find Permesi’s endpoints" })).toBeVisible();
      await expect(page.getByText("Live metadata from Permesi", { exact: true })).toBeVisible();
      const discovery = await page.locator('pre[aria-label="Discovery response"]').textContent();
      expect(JSON.parse(discovery ?? "").issuer).toBe(issuer);
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      const liveRequest = page.locator('pre[aria-label="Live authorization request"]');
      const open = page.getByRole("link", { name: "Open Permesi", exact: true });
      await expect(page.locator('pre[aria-label="Live decoded request parameters"]')).toBeVisible();
      await page.getByText("Live authorization request", { exact: true }).click();
      await expect(liveRequest).toBeVisible();
      await expect(liveRequest.locator(".syntax-command")).toHaveText("GET");
      const address = (await liveRequest.textContent())?.slice(4);
      expect(Boolean(address && address === await open.getAttribute("href"))).toBe(true);
      expect(new URL(address ?? "").origin).toBe(issuer);
      const previousRequests = authorizations.length;
      const opened = context.waitForEvent("page");
      await open.click();
      await expect.poll(() => authorizations.slice(previousRequests).some(({ href }) => href === address)).toBe(true);
      await expect(page.getByRole("heading", { name: "Return to the lab with a code" })).toBeVisible();
      return opened;
    }

    phase = "signing in on the real Permesi login screen";
    let signIn = await openSignIn();
    await signIn.locator("#email").fill(email);
    for (const cookie of await context.cookies(lab)) sensitive.add(cookie.value);
    await signIn.getByRole("button", { name: "Use password instead" }).click();
    await signIn.locator("#password").fill(password);
    await signIn.getByRole("button", { name: "Continue with password" }).click();

    for (let run = 1; run <= 2; run++) {
      phase = "approving the requested scopes on Permesi";
      const consent = signIn.locator('form[action="/authorize/consent"]');
      await expect(consent).toBeVisible();
      expect(new URL(signIn.url()).origin).toBe(issuer);
      await expect(consent.locator("button[value=allow]")).toBeVisible();

      phase = "completing the callback and checking the identity and timeline";
      await consent.locator("button[value=allow]").click();
      await signIn.waitForURL(lab + "/walkthrough");
      await expect(signIn.getByRole("heading", { name: "Return to the lab with a code" })).toBeVisible();
      await expect(signIn.getByRole("button", { name: "Continue to token request" })).toBeVisible();
      await expect(signIn.locator('pre[aria-label="Callback parameters"]')).toBeVisible();
      await page.bringToFront();
      await signIn.close();
      await page.getByRole("button", { name: "Continue to token request" }).click();
      for (const step of ["Exchange the code for tokens", "Read the token response"]) {
        await expect(page.getByRole("heading", { name: step })).toBeVisible();
        await page.getByRole("button", { name: "Continue", exact: true }).click();
      }
      await page.reload();
      await expect(page.getByRole("heading", { name: "Verify the identity and open a session" })).toBeVisible();
      await expect(page.locator('pre[aria-label="UserInfo response"]').first()).toBeVisible();
      await page.getByRole("link", { name: "View your lab session" }).click();
      await page.waitForURL(lab + "/done");
      await expect(page.getByRole("heading", { name: "Signed in to the lab" })).toBeVisible();
      await expect(page.getByText(email, { exact: false })).toBeVisible();
      const timeline = page.getByRole("list", { name: "Completed sign-in steps" });
      await expect(timeline.getByRole("listitem")).toHaveCount(6);
      await expect(timeline.getByText("Confirmed by lab")).toHaveCount(5);
      await expect(timeline.getByText("Provider explanation")).toHaveCount(1);
      for (const title of ["Discovery", "Authorization request", "Login and consent", "Callback", "Token exchange", "Identity verification"]) {
        await expect(timeline.getByRole("heading", { name: title, exact: true })).toBeVisible();
      }

      phase = "checking the actual authorization parameters";
      const auth = authorizations.at(-1)?.searchParams;
      expect(auth?.get("scope")).toBe("openid profile email");
      expect(auth?.get("redirect_uri")).toBe(lab + callbackPath);
      expect(auth?.get("code_challenge_method")).toBe("S256");
      expect(Boolean(auth?.get("nonce") && auth.get("state"))).toBe(true);
      expect(callbacks.length).toBe(run);
      expect(Boolean(callbacks.at(-1)?.searchParams.get("code"))).toBe(true);

      phase = "checking the rendered document for credentials";
      for (const cookie of await context.cookies()) sensitive.add(cookie.value);
      const html = await page.content();
      for (const value of sensitive) {
        if (value.length >= 6) expect(html.includes(value) || html.includes(encodeURIComponent(value))).toBe(false);
      }
      expect(/(?:\b(?:code|state|nonce)=|\b(?:client_secret|access_token|id_token|refresh_token|set-cookie)["']?\s*:|\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)/i.test(html)).toBe(false);

      phase = "signing out and confirming that the trace is private";
      await page.getByRole("button", { name: "Sign out and start over" }).click();
      await page.waitForURL(lab + "/");
      await page.goto(lab + "/done");
      await page.waitForURL(lab + "/");
      await expect(page.getByRole("heading", { name: "Signed in to the lab" })).toHaveCount(0);
      await expect(page.getByRole("list", { name: "Sign-in preview" })).toBeVisible();
      if (run === 1) signIn = await openSignIn();
    }
  } catch {
    // Playwright errors can include live navigation URLs or locator input values.
    // Report just the fixed phase, with traces, screenshots, and video disabled.
    throw new Error("Browser smoke test failed while " + phase + ".");
  }
});
