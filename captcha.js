(function () {
  const cfg = window.HILLS_CONFIG || {};
  const STORE_KEY = "hills_human_until";
  const humanTtl = 30 * 60 * 1000;
  let loadingTurnstile = false;

  const isHuman = () => {
    try {
      return Number(sessionStorage.getItem(STORE_KEY) || 0) > Date.now();
    } catch (error) {
      return false;
    }
  };

  const markHuman = () => {
    try {
      sessionStorage.setItem(STORE_KEY, String(Date.now() + humanTtl));
    } catch (error) {
      return;
    }
  };

  const loadTurnstile = () =>
    new Promise((resolve) => {
      if (window.turnstile) return resolve(true);
      if (loadingTurnstile) return resolve(false);
      loadingTurnstile = true;
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.head.append(script);
    });

  const runSlider = (resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "cap-modal";
    overlay.innerHTML =
      '<div class="cap-backdrop" data-cap-cancel></div>' +
      '<div class="cap-card" role="dialog" aria-modal="true" aria-label="Проверка">' +
      '<button class="modal-close" type="button" data-cap-cancel aria-label="Закрыть">' +
      '<svg viewBox="0 0 24 24" fill="none"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>' +
      "</button>" +
      '<h2>Проверка</h2>' +
      '<p class="cap-sub">Потяните ползунок вправо, чтобы подтвердить, что вы человек.</p>' +
      '<div class="cap-track"><span class="cap-fill"></span><span class="cap-text">Двигайте →</span><button class="cap-handle" type="button" aria-label="Ползунок проверки">' +
      '<svg viewBox="0 0 24 24" fill="none"><path d="M9 6l6 6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      "</button></div>" +
      "</div>";
    document.body.append(overlay);
    requestAnimationFrame(() => overlay.classList.add("is-open"));

    const track = overlay.querySelector(".cap-track");
    const fill = overlay.querySelector(".cap-fill");
    const handle = overlay.querySelector(".cap-handle");
    const text = overlay.querySelector(".cap-text");
    let dragging = false;
    let done = false;

    const close = (ok) => {
      overlay.classList.remove("is-open");
      setTimeout(() => overlay.remove(), 220);
      resolve(ok);
    };

    overlay.querySelectorAll("[data-cap-cancel]").forEach((el) => {
      el.addEventListener("click", () => close(false));
    });
    const onKey = (event) => {
      if (event.key === "Escape") {
        document.removeEventListener("keydown", onKey);
        close(false);
      }
    };
    document.addEventListener("keydown", onKey);

    const max = () => Math.max(1, track.clientWidth - handle.offsetWidth - 6);

    const moveTo = (x) => {
      const clamped = Math.max(0, Math.min(max(), x));
      handle.style.transform = `translateX(${clamped}px)`;
      fill.style.width = `${clamped + handle.offsetWidth}px`;
      return clamped;
    };

    const onMove = (event) => {
      if (!dragging || done) return;
      const rect = track.getBoundingClientRect();
      const clientX = event.touches ? event.touches[0].clientX : event.clientX;
      const x = clientX - rect.left - handle.offsetWidth / 2;
      const clamped = moveTo(x);
      if (clamped >= max() * 0.94) {
        done = true;
        dragging = false;
        overlay.classList.add("is-ok");
        text.textContent = "Готово";
        markHuman();
        setTimeout(() => {
          document.removeEventListener("keydown", onKey);
          close(true);
        }, 380);
      }
    };

    const onUp = () => {
      if (!dragging || done) return;
      dragging = false;
      if (moveTo(0) === 0) {
        handle.style.transition = "transform .25s cubic-bezier(.22,1,.36,1)";
        fill.style.transition = "width .25s cubic-bezier(.22,1,.36,1)";
        setTimeout(() => {
          handle.style.transition = "";
          fill.style.transition = "";
        }, 260);
      }
    };

    handle.addEventListener("pointerdown", (event) => {
      if (done) return;
      dragging = true;
      handle.style.transition = "none";
      fill.style.transition = "none";
      handle.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onUp);
    handle.addEventListener("pointercancel", onUp);
    track.addEventListener("click", (event) => {
      if (event.target === handle || done) return;
      const rect = track.getBoundingClientRect();
      moveTo(event.clientX - rect.left - handle.offsetWidth / 2);
    });
  };

  const runTurnstile = (resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "cap-modal";
    overlay.innerHTML =
      '<div class="cap-backdrop" data-cap-cancel></div>' +
      '<div class="cap-card" role="dialog" aria-modal="true" aria-label="Проверка">' +
      '<button class="modal-close" type="button" data-cap-cancel aria-label="Закрыть">' +
      '<svg viewBox="0 0 24 24" fill="none"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>' +
      "</button>" +
      '<h2>Проверка</h2>' +
      '<p class="cap-sub">Подтвердите, что вы человек.</p>' +
      '<div class="cap-widget" id="capWidget"></div>' +
      "</div>";
    document.body.append(overlay);
    requestAnimationFrame(() => overlay.classList.add("is-open"));

    const close = (ok) => {
      overlay.classList.remove("is-open");
      setTimeout(() => overlay.remove(), 220);
      resolve(ok);
    };

    overlay.querySelectorAll("[data-cap-cancel]").forEach((el) => {
      el.addEventListener("click", () => close(false));
    });

    try {
      window.turnstile.render("#capWidget", {
        sitekey: cfg.turnstileKey,
        callback: () => {
          markHuman();
          close(true);
        },
        "error-callback": () => close(false),
      });
    } catch (error) {
      close(false);
    }
  };

  const verify = () =>
    new Promise((resolve) => {
      if (isHuman()) return resolve(true);
      if (cfg.turnstileKey) {
        loadTurnstile().then((ok) => {
          if (ok) runTurnstile(resolve);
          else runSlider(resolve);
        });
      } else {
        runSlider(resolve);
      }
    });

  window.HillsCaptcha = { verify, isHuman };
})();
