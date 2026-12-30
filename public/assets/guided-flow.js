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
  const retry = guide.querySelector("[data-guide-retry]");
  let current = 0;
  let signedIn = guide.dataset.guideResume === "true";
  let checking = false;
  let recheck = false;

  function updateControls() {
    const openSignIn = live && current === 1 && !signedIn;
    const callback = live && current === 2;
    const checkSignIn = callback && !signedIn;
    const last = current === scenes.length - 1;
    back.hidden = current === 0;
    if (signIn) signIn.hidden = !openSignIn;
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
  signIn?.addEventListener("submit", () => showStep(2));
  retry?.addEventListener("click", () => signIn.requestSubmit());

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
      const response = await fetch("/session-status", { cache: "no-store" });
      if (response.status === 204) {
        signedIn = true;
        status.textContent = "";
        updateControls();
      } else if (manual && current === 2) {
        status.textContent = response.status === 401
          ? "A lab session hasn’t arrived yet. Finish signing in in the other tab or open Permesi again."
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
  if (signedIn) openGuide(2);
}
