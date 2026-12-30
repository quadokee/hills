const menu = document.querySelector(".menu");
const menuBtn = document.getElementById("menuBtn");
const menuGroup = document.querySelector(".menu-group");
const menuToggle = document.querySelector(".menu-toggle");

if (menu && menuBtn) {
  const setMenu = (open) => {
    menu.classList.toggle("is-open", open);
    menuBtn.setAttribute("aria-expanded", String(open));
    if (!open && menuGroup) {
      menuGroup.classList.remove("is-open");
      menuToggle.setAttribute("aria-expanded", "false");
    }
  };

  menuBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    setMenu(!menu.classList.contains("is-open"));
  });

  if (menuToggle) {
    menuToggle.addEventListener("click", () => {
      const open = !menuGroup.classList.contains("is-open");
      menuGroup.classList.toggle("is-open", open);
      menuToggle.setAttribute("aria-expanded", String(open));
    });
  }

  document.addEventListener("click", (event) => {
    if (!menu.contains(event.target)) setMenu(false);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setMenu(false);
  });
}

const ridges = Array.from(document.querySelectorAll(".ridge"));

if (ridges.length) {
  const speeds = [0.05, 0.1, 0.16, 0.23];
  const starts = [0.36, 1.04, 1.72, 2.4];
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let ticking = false;

  const place = () => {
    const vh = window.innerHeight;
    const y = window.scrollY;
    ridges.forEach((ridge, index) => {
      const start = vh * starts[Math.min(index, starts.length - 1)];
      const offset = reduced ? start : start - y * speeds[Math.min(index, speeds.length - 1)];
      ridge.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
    });
    ticking = false;
  };

  const request = () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(place);
    }
  };

  place();
  if (!reduced) {
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", request);
  }
}

const revealItems = document.querySelectorAll(".reveal");

if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
  );

  revealItems.forEach((item, index) => {
    item.style.transitionDelay = `${Math.min(index % 4, 3) * 70}ms`;
    observer.observe(item);
  });
} else {
  revealItems.forEach((item) => item.classList.add("is-visible"));
}

const copyButtons = document.querySelectorAll("[data-copy]");

copyButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const value = button.dataset.copy || "";
    const done = () => {
      button.textContent = "Скопировано";
      button.classList.add("is-copied");
      setTimeout(() => {
        button.textContent = "Копировать";
        button.classList.remove("is-copied");
      }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(value).then(done).catch(() => {});
    } else {
      const area = document.createElement("textarea");
      area.value = value;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.append(area);
      area.select();
      try {
        document.execCommand("copy");
        done();
      } catch (error) {
        return;
      }
      area.remove();
    }
  });
});

const voteNotice = document.getElementById("voteNotice");

if (voteNotice) {
  const noticeOk = document.getElementById("noticeOk");
  let noticeTarget = "";
  const closeNotice = () => {
    voteNotice.classList.remove("is-open");
    setTimeout(() => {
      voteNotice.hidden = true;
    }, 220);
  };
  document.querySelectorAll('a.btn[href^="vote.html"]').forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      noticeTarget = link.getAttribute("href");
      voteNotice.hidden = false;
      requestAnimationFrame(() => voteNotice.classList.add("is-open"));
    });
  });
  if (noticeOk) {
    noticeOk.addEventListener("click", () => {
      if (noticeTarget) location.href = noticeTarget;
    });
  }
  voteNotice.querySelectorAll("[data-notice-close]").forEach((el) => {
    el.addEventListener("click", closeNotice);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !voteNotice.hidden) closeNotice();
  });
}
