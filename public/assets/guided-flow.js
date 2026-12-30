const guide = document.querySelector("[data-guide]");

if (guide) {
  const live = guide.dataset.guide === "live";
  const intro = guide.querySelector("[data-guide-intro]");
  const player = guide.querySelector("[data-guide-player]");
  const track = guide.querySelector("[data-guide-track]");
  const scenes = [...guide.querySelectorAll("[data-guide-scene]")];
  const status = guide.querySelector("[data-guide-status]");
  const next = guide.querySelector("[data-guide-next]");
  const back = guide.querySelector("[data-guide-back]");
  const finish = guide.querySelector("[data-guide-finish]");
  const signIn = guide.querySelector("[data-guide-sign-in]");
  const retry = guide.querySelector("[data-guide-retry]");
  let current = 0;
  let signedIn = false;
  let checking = false;

  function showStep(index) {
    current = index;
    const openSignIn = live && index === 1 && !signedIn;
    const checkSignIn = live && index === 2 && !signedIn;
    const last = index === scenes.length - 1;
    scenes.forEach((scene, i) => { scene.hidden = i !== index; });
    Array.from(track.children).forEach((item, i) => {
      if (i === index) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
    track.dataset.current = index;
    back.hidden = index === 0;
    if (signIn) signIn.hidden = !openSignIn;
    if (retry) retry.hidden = !checkSignIn;
    next.hidden = openSignIn || last;
    next.querySelector("span").textContent = checkSignIn ? "Check sign-in and continue" : "Continue";
    finish.hidden = !last;
    status.textContent = signedIn && index === 3 ? "Lab session confirmed. You can now step through what the servers exchanged." : "";
    scenes[index].querySelector("h2").focus({ preventScroll: true });
    player.scrollIntoView({ block: "start" });
  }

  guide.querySelector("[data-guide-start]").addEventListener("click", () => {
    intro.hidden = true;
    player.hidden = false;
    document.getElementById("timeline").hidden = true;
    showStep(0);
  });

  back.addEventListener("click", () => showStep(current - 1));
  signIn?.addEventListener("submit", () => showStep(2));
  retry?.addEventListener("click", () => signIn.requestSubmit());

  next.addEventListener("click", async () => {
    if (!live || current !== 2 || signedIn) {
      showStep(current + 1);
      return;
    }
    if (checking) return;
    checking = true;
    next.disabled = true;
    status.textContent = "Checking for a lab session…";
    try {
      const response = await fetch("/session-status", { cache: "no-store" });
      if (response.status === 204) {
        signedIn = true;
        if (current === 2) showStep(3);
      } else if (current === 2) {
        status.textContent = response.status === 401
          ? "The lab session hasn’t arrived yet. Finish sign-in in the other tab or open sign-in again."
          : "The lab couldn’t check your session. Try again.";
      }
    } catch {
      if (current === 2) status.textContent = "The lab couldn’t check your session. Try again.";
    } finally {
      next.disabled = false;
      checking = false;
    }
  });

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
  document.querySelector("[data-guide-fallback]").hidden = true;
}
