import { colorCode } from "./code-syntax.js";

for (const code of document.querySelectorAll("code[data-syntax]")) colorCode(code);

const guide = document.querySelector("[data-guide]");

if (guide) {
  const live = guide.dataset.guide === "live";
  const intro = guide.querySelector("[data-guide-intro]");
  const player = guide.querySelector("[data-guide-player]");
  const track = guide.querySelector("[data-guide-track]");
  const scenes = [...guide.querySelectorAll("[data-guide-scene]")];
  const status = guide.querySelector("[data-guide-status]");
  const returnStatus = guide.querySelector("[data-guide-return-status]");
  const next = guide.querySelector("[data-guide-next]");
  const back = guide.querySelector("[data-guide-back]");
  const finish = guide.querySelector("[data-guide-finish]");
  const signIn = guide.querySelector("[data-guide-sign-in]");
  const prepareAgain = guide.querySelector("[data-guide-prepare-again]");
  const retry = guide.querySelector("[data-guide-retry]");
  const authorizationStatus = guide.querySelector("[data-guide-auth-status]");
  const authorizationRequest = guide.querySelector("[data-guide-auth-request]");
  const checkpoints = ["discovery", "authorization", "callback", "token-request", "token-response", "identity"];
  // Leave time for the learner to sign in before Better Auth's state cookie expires.
  const reviewWindow = 2 * 60 * 1000;
  let current = 0;
  let signedIn = guide.dataset.guideResume === "true";
  let preparedAt = 0;
  let preparing = false;
  let authorizationOpened = false;
  let checking = false;
  let recheck = false;

  function saveCheckpoint() {
    history.replaceState(null, "", `/walkthrough#${checkpoints[current]}`);
  }

  function showLiveMessages(messages) {
    for (const stage of guide.querySelectorAll("[data-guide-live-stage]")) {
      let found = false;
      for (const field of stage.querySelectorAll("[data-guide-trace-field]")) {
        const value = messages[field.dataset.guideTraceField];
        field.hidden = typeof value !== "string";
        if (!field.hidden) {
          found = true;
          colorCode(field.querySelector("code"), value);
        }
      }
      const missing = stage.querySelector("[data-guide-trace-missing]");
      missing.hidden = found;
      if (!found) missing.textContent = "Start a new sign-in to capture this step.";
    }
    document.querySelector("[data-lab-connected]").hidden = false;
  }

  function updateControls() {
    const openSignIn = live && current === 1 && !signedIn && !authorizationOpened;
    const callback = live && current === 2;
    const checkSignIn = callback && !signedIn;
    const last = current === scenes.length - 1;
    back.hidden = current === 0;
    if (signIn) signIn.hidden = !openSignIn || !preparedAt;
    if (prepareAgain) prepareAgain.hidden = !openSignIn || preparing || Boolean(preparedAt);
    if (retry) retry.hidden = !checkSignIn;
    next.hidden = openSignIn || last;
    next.querySelector("span").textContent = callback
      ? signedIn ? "Continue to token request" : "Check sign-in"
      : "Continue";
    finish.hidden = !last;
    if (returnStatus && callback) {
      returnStatus.textContent = signedIn
        ? "Signed in with Permesi. Next, see how the lab exchanges the code for tokens."
        : "Finish signing in in the Permesi tab. This step updates when you return.";
    }
  }

  async function prepareAuthorization() {
    if (preparing) return;
    preparing = true;
    preparedAt = 0;
    signIn.removeAttribute("href");
    authorizationRequest.hidden = true;
    authorizationStatus.textContent = "Preparing the live authorization request…";
    updateControls();
    try {
      const response = await fetch("/sign-in?walkthrough=1&prepare=1", { method: "POST", redirect: "error" });
      if (!response.ok) throw new Error();
      const { url } = await response.json();
      const authorization = new URL(url);
      signIn.href = authorization.href;
      colorCode(document.getElementById("live-authorization-url"), `GET ${authorization.href}`);
      colorCode(document.getElementById("live-authorization-parameters"), JSON.stringify(Object.fromEntries(authorization.searchParams), null, 2));
      preparedAt = Date.now();
      authorizationRequest.hidden = false;
      authorizationStatus.textContent = "";
    } catch {
      authorizationStatus.textContent = "The lab couldn’t prepare the authorization request. Try again.";
    } finally {
      preparing = false;
      updateControls();
    }
  }

  function showStep(index) {
    current = index;
    scenes.forEach((scene, i) => { scene.hidden = i !== index; });
    Array.from(track.children).forEach((item, i) => {
      if (i === index) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
    track.dataset.current = index;
    status.textContent = "";
    updateControls();
    if (live && index === 1 && !preparedAt) {
      if (signedIn) authorizationStatus.textContent = "The live request was shown in the tab that opened Permesi.";
      else void prepareAuthorization();
    }
    if (signedIn) saveCheckpoint();
    scenes[index].querySelector("h2").focus({ preventScroll: true });
    player.scrollIntoView({ block: "start" });
  }

  function openGuide(index) {
    intro.hidden = true;
    player.hidden = false;
    document.getElementById("timeline").hidden = true;
    showStep(index);
  }

  guide.querySelector("[data-guide-start]").addEventListener("click", () => openGuide(0));

  back.addEventListener("click", () => showStep(current - 1));
  signIn?.addEventListener("click", (event) => {
    if (Date.now() - preparedAt >= reviewWindow) {
      event.preventDefault();
      void prepareAuthorization();
      return;
    }
    authorizationOpened = true;
    showStep(2);
  });
  prepareAgain?.addEventListener("click", () => void prepareAuthorization());
  retry?.addEventListener("click", () => {
    preparedAt = 0;
    authorizationOpened = false;
    showStep(1);
  });

  async function checkSession(manual = false) {
    if (!live || current !== 2 || signedIn) return;
    if (checking) {
      recheck ||= !manual;
      return;
    }
    checking = true;
    if (manual) {
      next.disabled = true;
      status.textContent = "Checking for a lab session…";
    }
    try {
      const response = await fetch("/session-status?details=1", { cache: "no-store" });
      if (response.ok) {
        showLiveMessages(await response.json());
        signedIn = true;
        status.textContent = "";
        updateControls();
        saveCheckpoint();
      } else if (manual && current === 2) {
        status.textContent = response.status === 401
          ? "A lab session hasn’t arrived yet. Finish signing in in the other tab or start a new sign-in."
          : "The lab couldn’t check your session. Try again.";
      }
    } catch {
      if (manual && current === 2) status.textContent = "The lab couldn’t check your session. Try again.";
    } finally {
      next.disabled = false;
      checking = false;
      if (recheck) {
        recheck = false;
        void checkSession();
      }
    }
  }

  next.addEventListener("click", () => {
    if (live && current === 2 && !signedIn) void checkSession(true);
    else showStep(current + 1);
  });

  if (live && !signedIn) {
    window.addEventListener("focus", () => void checkSession());
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) void checkSession();
    });
  }

  if (live && typeof BroadcastChannel === "function") {
    const channel = new BroadcastChannel("permesi-lab-walkthrough");
    if (signedIn) {
      channel.postMessage("signed-in");
      channel.close();
    } else {
      channel.addEventListener("message", (event) => {
        if (event.data === "signed-in") void checkSession();
      });
    }
  }

  for (const copy of guide.querySelectorAll("[data-guide-copy]")) {
    copy.addEventListener("click", async () => {
      const code = copy.parentElement.querySelector("code");
      const notice = copy.parentElement.querySelector("[role=status]");
      try {
        await navigator.clipboard.writeText(code.textContent);
        notice.textContent = "Copied.";
      } catch {
        notice.textContent = "Select the message and copy it manually.";
      }
    });
  }

  guide.hidden = false;
  const fallback = document.querySelector("[data-guide-fallback]");
  if (fallback) fallback.hidden = true;
  if (signedIn) {
    const checkpoint = checkpoints.indexOf(location.hash.slice(1));
    openGuide(checkpoint < 0 ? 2 : checkpoint);
  }
}
