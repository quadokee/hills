const deck = document.getElementById("deck");

if (deck) {
  const cfg = window.HILLS_CONFIG || {};
  const order = ["album", "favorite", "track", "beat", "producer", "breakout", "hype", "streamer", "underground", "oldschool"];
  const colors = ["red", "ivory", "amber", "sage", "bone", "clay", "gold", "berry", "olive", "copper"];
  const labels = {
    album: "Альбом года",
    favorite: "Любимый трек",
    track: "Трек года",
    beat: "Бит года",
    producer: "Продюсер года",
    breakout: "Прорыв года",
    hype: "Хайп",
    streamer: "Стримерский трек года",
    underground: "Андеграунд-артист года",
    oldschool: "Старая школа",
  };
  const entities = {
    album: "album",
    favorite: "song",
    track: "song",
    beat: "song",
    producer: "musicArtist",
    breakout: "musicArtist",
    hype: "song",
    streamer: "song",
    underground: "musicArtist",
    oldschool: "musicArtist",
  };
  const kindLabels = {
    album: "альбом",
    favorite: "трек",
    track: "трек",
    beat: "трек",
    producer: "артист",
    breakout: "артист",
    hype: "трек",
    streamer: "трек",
    underground: "артист",
    oldschool: "артист",
  };
  const entityHint = {
    album: "Ищем только альбомы 2026 года.",
    favorite: "Любой год. Ищем только треки.",
    track: "Ищем только треки 2026 года.",
    beat: "Ищем только треки 2026 года.",
    producer: "Ищем только артистов и продюсеров.",
    breakout: "Ищем только артистов.",
    hype: "Ищем только треки 2026 года.",
    streamer: "Ищем только треки стримеров 2026 года.",
    underground: "Ищем только артистов.",
    oldschool: "Ищем только артистов.",
  };
  const geniusTypes = {
    album: "album",
    favorite: "song",
    track: "song",
    beat: "song",
    producer: "artist",
    breakout: "artist",
    hype: "song",
    streamer: "song",
    underground: "artist",
    oldschool: "artist",
  };
  const artistNoms = new Set(["producer", "breakout", "underground", "oldschool"]);
  const yearNoms = new Set(["album", "track", "beat", "hype", "streamer"]);
  const releaseNoms = new Set(["album", "track", "hype", "streamer"]);
  const seasonYear = "2026";
  const junkTitle = /\b(single|remix|remix pack|sped up|slowed|instrumental|acapella|live|demo)\b/i;
  const dateRe = /^(\d{4})-(\d{2})-(\d{2})/;
  const yearError = "Допускаются только релизы 2026 года";
  const albumError = "Только альбомы 2026 года: не синглы, EP, ремиксы и не короче 6 треков";

  const parseIsoDate = (value) => {
    if (typeof value !== "string") return null;
    const match = value.trim().match(dateRe);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const check = new Date(Date.UTC(year, month - 1, day));
    if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
    return { year, month, day };
  };

  const isStrict2026Release = (item) => {
    const raw = item.release || item.releaseDate || item.release_date;
    const parsed = parseIsoDate(raw);
    return Boolean(parsed && parsed.year === 2026);
  };

  const isJunkTitle = (title) => junkTitle.test(title || "");

  const passesNom = (nom, item) => {
    if (!item || !item.name) return false;
    if (isJunkTitle(item.name)) return false;
    if (nom === "album") {
      if ((item.albumType || item.collectionType || "album").toLowerCase() !== "album") return false;
      if (typeof item.trackCount === "number" && item.trackCount < 6) return false;
      return isStrict2026Release(item);
    }
    if (releaseNoms.has(nom)) return isStrict2026Release(item);
    return true;
  };
  const fallback = {
    album: ["Скриптонит", "Молчат Дома", "Oxxxymiron", "ЛСП"],
    favorite: ["Скриптонит", "Oxxxymiron", "Хаски"],
    track: ["Хаски", "Big Baby Tape", "FACE", "Платина"],
    beat: ["Aarne", "Sqweezey", "Muzza"],
    producer: ["Слава Марлоу", "Aarne", "Sqweezey"],
    breakout: [],
    hype: [],
    streamer: [],
    underground: ["Tewiq"],
    oldschool: ["Тёмный принц", "Heronwater"],
  };

  const track = document.getElementById("deckTrack");
  const tabs = Array.from(document.querySelectorAll(".deck-tab"));
  const prevBtn = document.getElementById("deckPrev");
  const nextBtn = document.getElementById("deckNext");
  const indexEl = document.getElementById("deckIndex");
  const submitBtn = document.getElementById("voteSubmit");
  const statusEl = document.getElementById("voteStatus");
  const modal = document.getElementById("addModal");
  const modalSub = document.getElementById("modalSub");
  const addForm = document.getElementById("addForm");
  const addQuery = document.getElementById("addQuery");
  const addResults = document.getElementById("addResults");
  const mobileQuery = window.matchMedia("(max-width: 760px)");

  const votesKey = "hills_votes_v3";
  const customKey = "hills_custom_v3";
  const countsKey = "hills_counts_v1";
  const promotedKey = "hills_promoted_v1";

  let base = {};
  let photos = {};
  let custom = {};
  let saved = {};
  let pending = {};
  let promoted = {};
  let counts = {};
  let current = 0;
  let modalNom = "album";
  let lastResults = [];
  let shownCount = 6;
  let searchToken = 0;

  const cookieGet = (name) => {
    const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
    if (!match) return null;
    try {
      return JSON.parse(decodeURIComponent(match[1]));
    } catch (error) {
      return null;
    }
  };

  const cookieSet = (name, value) => {
    const encoded = encodeURIComponent(JSON.stringify(value));
    document.cookie = `${name}=${encoded}; max-age=${60 * 60 * 24 * 365}; path=/; SameSite=Lax`;
  };

  const loadLS = (key, initial) => {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || "null");
      if (parsed && typeof parsed === "object") return parsed;
    } catch (error) {
      return initial;
    }
    return initial;
  };

  const saveLS = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      return;
    }
  };

  const loadVotes = () => {
    const fromCookie = cookieGet(votesKey);
    if (fromCookie && typeof fromCookie === "object") return fromCookie;
    return loadLS(votesKey, {});
  };

  const persistVotes = (value) => {
    cookieSet(votesKey, value);
    saveLS(votesKey, value);
  };

  saved = loadVotes();
  custom = loadLS(customKey, {});
  promoted = loadLS(promotedKey, {});
  counts = loadLS(countsKey, {});

  const initials = (name) => (name || "?").trim().charAt(0).toUpperCase();

  const coverNode = (url, name, size) => {
    if (url) {
      const img = document.createElement("img");
      img.src = url;
      img.alt = name;
      img.loading = "lazy";
      img.width = size;
      img.height = size;
      img.addEventListener("error", () => {
        const fallbackEl = document.createElement("span");
        fallbackEl.className = "cand-initials";
        fallbackEl.textContent = initials(name);
        img.replaceWith(fallbackEl);
      });
      return img;
    }
    const span = document.createElement("span");
    span.className = "cand-initials";
    span.textContent = initials(name);
    return span;
  };

  const candidatesFor = (nom) => {
    const main = (base[nom] || []).concat(promoted[nom] || []).filter((item) => passesNom(nom, item));
    const added = (custom[nom] || []).filter(
      (entry) =>
        passesNom(nom, entry) &&
        !main.some((item) => `${item.source}:${item.sourceId}` === `${entry.source}:${entry.sourceId}`)
    );
    return added.concat(main);
  };

  const controlState = (nom) => {
    const voted = saved[nom];
    const chosen = pending[nom];
    if (chosen && chosen !== voted) {
      return {
        disabled: false,
        label: voted ? "Изменить выбор" : "Номинировать",
        status: voted ? `Ваш выбор: ${voted}` : "",
        ok: false,
      };
    }
    if (voted) {
      return { disabled: true, label: "Номинировано", status: `Ваш выбор: ${voted}`, ok: true };
    }
    return { disabled: true, label: "Номинировать", status: "Выберите кандидата", ok: false };
  };

  const applyControl = (btn, status, state) => {
    if (btn) {
      btn.disabled = state.disabled;
      btn.textContent = state.label;
    }
    if (status) {
      status.textContent = state.status;
      status.classList.toggle("is-ok", state.ok);
    }
  };

  const renderControls = () => {
    order.forEach((nom) => {
      const state = controlState(nom);
      document.querySelectorAll(`[data-act="vote"][data-nom="${nom}"]`).forEach((btn) => applyControl(btn, null, state));
      document.querySelectorAll(`[data-act="status"][data-nom="${nom}"]`).forEach((el) => applyControl(null, el, state));
    });
    applyControl(submitBtn, statusEl, controlState(order[current]));
  };

  const updateSelection = (nom) => {
    const row = document.querySelector(`.slide-row[data-row="${nom}"]`);
    if (!row) return;
    row.querySelectorAll(".cand").forEach((card) => {
      const name = card.dataset.name;
      const selected = pending[nom] === name;
      const voted = saved[nom] === name;
      card.classList.toggle("is-selected", selected);
      card.classList.toggle("is-voted", voted);
      card.setAttribute("aria-pressed", String(selected || voted));
    });
  };

  const fitCandWidth = (nom) => {
    const row = document.querySelector(`.slide-row[data-row="${nom}"]`);
    if (!row) return;
    const count = row.querySelectorAll(".cand").length;
    if (!count) return;
    const style = getComputedStyle(row);
    const gap = parseFloat(style.columnGap) || 16;
    const pad = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const avail = row.clientWidth - pad;
    const isMobile = mobileQuery.matches;
    const per = Math.min(count, isMobile ? 2 : 6);
    const cap = isMobile ? 190 : 9999;
    const width = Math.min(cap, Math.floor((avail - gap * (per - 1)) / per));
    row.style.setProperty("--cand-w", `${Math.max(96, width)}px`);
  };

  const fitAll = () => order.forEach(fitCandWidth);

  const buildCard = (nom, item) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "cand";
    card.dataset.name = item.name;
    card.dataset.key = `${item.source || "itunes"}:${item.sourceId || item.name}`;

    const cover = document.createElement("span");
    cover.className = "cand-cover";
    cover.append(coverNode(item.photo, item.name, 180));

    const badge = document.createElement("span");
    badge.className = "cand-badge";
    badge.innerHTML = '<svg viewBox="0 0 24 24" fill="none"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    cover.append(badge);

    const text = document.createElement("span");
    text.className = "cand-text";

    const name = document.createElement("span");
    name.className = "cand-name";
    name.textContent = item.name;

    const sub = document.createElement("span");
    sub.className = "cand-sub";
    sub.textContent = item.sub || "";

    text.append(name, sub);
    card.append(cover, text);
    card.addEventListener("click", () => {
      pending[nom] = item.name;
      updateSelection(nom);
      renderControls();
    });
    return card;
  };

  const renderRow = (nom) => {
    const row = document.querySelector(`.slide-row[data-row="${nom}"]`);
    if (!row) return;
    row.innerHTML = "";
    candidatesFor(nom).forEach((item) => row.append(buildCard(nom, item)));
    updateSelection(nom);
    requestAnimationFrame(() => fitCandWidth(nom));
  };

  const goTo = (index, scroll = true) => {
    current = Math.max(0, Math.min(order.length - 1, index));
    const nom = order[current];
    tabs.forEach((tab) => {
      const active = tab.dataset.nom === nom;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
      if (active && scroll) tab.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    });
    track.style.transform = `translate3d(-${(current * 100) / order.length}%, 0, 0)`;
    indexEl.textContent = String(current + 1).padStart(2, "0");
    prevBtn.disabled = current === 0;
    nextBtn.disabled = current === order.length - 1;
    deck.style.setProperty("--nom", `var(--${colors[current]})`);
    renderControls();
  };

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => goTo(order.indexOf(tab.dataset.nom)));
  });
  prevBtn.addEventListener("click", () => goTo(current - 1));
  nextBtn.addEventListener("click", () => goTo(current + 1));

  document.addEventListener("keydown", (event) => {
    if (!modal.hidden) return;
    if (event.key === "ArrowLeft") goTo(current - 1);
    if (event.key === "ArrowRight") goTo(current + 1);
  });

  let touchX = 0;
  let touchY = 0;
  deck.addEventListener("touchstart", (event) => {
    touchX = event.touches[0].clientX;
    touchY = event.touches[0].clientY;
  }, { passive: true });
  deck.addEventListener("touchend", (event) => {
    if (event.target.closest && event.target.closest(".slide-row")) return;
    const dx = event.changedTouches[0].clientX - touchX;
    const dy = event.changedTouches[0].clientY - touchY;
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      goTo(current + (dx < 0 ? 1 : -1));
    }
  }, { passive: true });

  let resizeFrame = 0;
  window.addEventListener("resize", () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(fitAll);
  });

  const hashCount = (text) => {
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return Math.abs(hash);
  };

  const ensureCount = (nom, name) => {
    if (!counts[nom]) counts[nom] = {};
    if (typeof counts[nom][name] !== "number") {
      counts[nom][name] = 60 + (hashCount(`${nom}:${name}`) % 470);
    }
    return counts[nom][name];
  };

  const maybePromote = (nom) => {
    const threshold = cfg.rotateThreshold || 500;
    const list = custom[nom] || [];
    const eligible = list.filter((entry) => ensureCount(nom, entry.name) >= threshold);
    if (!eligible.length) return;
    const total = eligible.reduce((sum, entry) => sum + ensureCount(nom, entry.name), 0);
    let roll = Math.random() * total;
    let winner = eligible[0];
    for (const entry of eligible) {
      roll -= ensureCount(nom, entry.name);
      if (roll <= 0) {
        winner = entry;
        break;
      }
    }
    promoted[nom] = promoted[nom] || [];
    if (promoted[nom].some((entry) => entry.name === winner.name)) return;
    const row = document.querySelector(`.slide-row[data-row="${nom}"]`);
    const slots = row ? row.querySelectorAll(".cand").length : 1;
    const slot = Math.floor(Math.random() * Math.max(1, slots));
    const main = base[nom] || [];
    if (main[slot]) {
      promoted[nom].push(winner);
      if (main.length >= 4) main.splice(slot, 1);
      saveLS(promotedKey, promoted);
      renderRow(nom);
    }
  };

  const voteFor = (nom) => {
    const chosen = pending[nom];
    if (!chosen) return;
    const captcha = window.HillsCaptcha ? window.HillsCaptcha.verify() : Promise.resolve(true);
    captcha.then((ok) => {
      if (!ok) return;
      saved[nom] = chosen;
      persistVotes(saved);
      ensureCount(nom, chosen);
      counts[nom][chosen] += 1;
      saveLS(countsKey, counts);
      updateSelection(nom);
      renderControls();
      maybePromote(nom);
      const votedIndex = order.indexOf(nom);
      setTimeout(() => {
        if (votedIndex >= 0 && votedIndex < order.length - 1) goTo(votedIndex + 1);
      }, 380);
    });
  };

  submitBtn.addEventListener("click", () => voteFor(order[current]));
  document.querySelectorAll('[data-act="vote"]').forEach((btn) => {
    btn.addEventListener("click", () => voteFor(btn.dataset.nom));
  });

  const openModal = (nom) => {
    modalNom = nom;
    modal.hidden = false;
    modalSub.textContent = `«${labels[nom]}» · ${entityHint[nom]}`;
    addResults.innerHTML = "";
    addQuery.value = "";
    lastResults = [];
    shownCount = 6;
    requestAnimationFrame(() => modal.classList.add("is-open"));
    addQuery.focus();
  };

  const closeModal = () => {
    modal.classList.remove("is-open");
    setTimeout(() => {
      modal.hidden = true;
    }, 220);
  };

  document.querySelectorAll('[data-act="add"]').forEach((btn) => {
    btn.addEventListener("click", () => openModal(btn.dataset.nom));
  });
  modal.addEventListener("click", (event) => {
    if (event.target.closest("[data-close]")) closeModal();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !modal.hidden) closeModal();
  });

  const upscale = (url) => (url || "").replace("100x100bb", "600x600bb").replace("170x170bb", "600x600bb");

  const lookupCover = (artistId) =>
    fetch(`https://itunes.apple.com/lookup?id=${artistId}&entity=album&limit=1&country=ru`)
      .then((res) => res.json())
      .then((data) => {
        const album = (data.results || [])[1];
        return album && album.artworkUrl100 ? upscale(album.artworkUrl100) : "";
      })
      .catch(() => "");

  const passesType = (nom, row) => {
    if (nom === "album") return row.wrapperType === "collection" && row.collectionType === "Album";
    if (artistNoms.has(nom)) return row.wrapperType === "artist";
    return row.wrapperType === "track" && row.kind === "song";
  };

  let jsonpSeq = 0;
  const deezerArtistPhoto = (name) =>
    new Promise((resolve) => {
      const cb = `__dz${++jsonpSeq}_${Date.now()}`;
      const script = document.createElement("script");
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        delete window[cb];
        script.remove();
        resolve(value);
      };
      window[cb] = (data) => {
        const rows = (data && data.data) || [];
        const hit = rows.find((row) => (row.name || "").toLowerCase() === name.toLowerCase()) || rows[0];
        const pic = hit ? hit.picture_xl || hit.picture_big || "" : "";
        finish(pic.includes("/artist//") ? "" : pic);
      };
      script.onerror = () => finish("");
      script.src = `https://api.deezer.com/search/artist?q=${encodeURIComponent(name)}&limit=5&output=jsonp&callback=${cb}`;
      document.head.append(script);
      setTimeout(() => finish(""), 5000);
    });

  const searchItunes = (nom, term) => {
    const entity = entities[nom];
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=${entity}&limit=50&country=ru`;
    return fetch(url)
      .then((res) => res.json())
      .then(async (data) => {
        const rows = (data.results || []).filter((row) => {
          if (!passesType(nom, row)) return false;
          const title = nom === "album" ? row.collectionName : row.trackName || "";
          if (!artistNoms.has(nom) && isJunkTitle(title)) return false;
          if (nom === "album") {
            if (row.collectionType !== "Album") return false;
            if (typeof row.trackCount === "number" && row.trackCount < 6) return false;
          }
          if (yearNoms.has(nom) && !artistNoms.has(nom)) return isStrict2026Release({ releaseDate: row.releaseDate });
          return true;
        });
        const unique = [];
        const seen = new Set();
        rows.forEach((row) => {
          const id = String(nom === "album" ? row.collectionId : row.wrapperType === "artist" ? row.artistId : row.trackId);
          if (!seen.has(id)) {
            seen.add(id);
            unique.push(row);
          }
        });
        const top = unique.slice(0, 24);
        if (artistNoms.has(nom)) {
          const photosList = await Promise.all(
            top.map((row) => deezerArtistPhoto(row.artistName).then((pic) => pic || lookupCover(row.artistId)))
          );
          return top.map((row, i) => ({
            name: row.artistName,
            sub: row.primaryGenreName || "Артист",
            photo: photosList[i],
            source: "itunes",
            sourceId: String(row.artistId),
            kind: "artist",
            meta: { artists: [row.artistName], features: [], producers: [row.artistName], album: "", cover: photosList[i] },
          }));
        }
        if (nom === "album") {
          return top.map((row) => ({
            name: row.collectionName,
            sub: row.artistName,
            photo: upscale(row.artworkUrl100),
            source: "itunes",
            sourceId: String(row.collectionId),
            kind: "album",
            albumType: row.collectionType || "album",
            trackCount: typeof row.trackCount === "number" ? row.trackCount : undefined,
            release: (row.releaseDate || "").slice(0, 10),
            meta: { artists: [row.artistName], features: [], producers: [], album: row.collectionName, cover: upscale(row.artworkUrl100) },
          }));
        }
        return top.map((row) => ({
          name: row.trackName,
          sub: `${row.artistName}${row.collectionName ? ` · ${row.collectionName}` : ""}`,
          photo: upscale(row.artworkUrl100),
          source: "itunes",
          sourceId: String(row.trackId),
          kind: "track",
          release: (row.releaseDate || "").slice(0, 10),
          meta: { artists: [row.artistName], features: [], producers: [], album: row.collectionName || "", cover: upscale(row.artworkUrl100) },
        }));
      });
  };

  const searchGenius = (nom, term) => {
    if (!cfg.geniusProxy) return Promise.resolve([]);
    const allowed = geniusTypes[nom];
    return fetch(`${cfg.geniusProxy}?q=${encodeURIComponent(term)}&type=${allowed}`)
      .then((res) => res.json())
      .then(async (data) => {
        const hits = Array.isArray(data) ? data : data.hits || [];
        const valid = hits.filter((hit) => hit && hit.type === allowed && hit.title && (hit.artist || hit.artists) && !isJunkTitle(hit.title));
        const verified = await Promise.all(valid.map((hit) => {
          const artist = Array.isArray(hit.artists) ? hit.artists[0] || "" : hit.artist || "";
          const entity = nom === "album" ? "album" : "song";
          return fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(`${hit.title} ${artist}`)}&entity=${entity}&limit=5&country=ru`)
            .then((res) => res.json())
            .then((data) => {
              const row = (data.results || []).find((r) => {
                const title = nom === "album" ? r.collectionName : r.trackName;
                if (!title || title.toLowerCase() !== hit.title.toLowerCase()) return false;
                if (nom === "album" && r.collectionType !== "Album") return false;
                if (nom === "album" && typeof r.trackCount === "number" && r.trackCount < 6) return false;
                if (!artistNoms.has(nom) && isJunkTitle(title)) return false;
                return true;
              });
              if (!row) return null;
              const release = (row.releaseDate || "").slice(0, 10);
              if (releaseNoms.has(nom) && !isStrict2026Release({ release })) return null;
              return { ...hit, release, kind: artistNoms.has(nom) ? "artist" : nom === "album" ? "album" : "track" };
            })
            .catch(() => null);
        }));
        return verified.filter(Boolean)
          .map((hit) => ({
            name: hit.title,
            sub: Array.isArray(hit.artists) ? hit.artists.join(", ") : hit.artist || "",
            photo: hit.cover || "",
            source: "genius",
            sourceId: String(hit.id),
            release: hit.release || "",
            kind: hit.kind || "",
            meta: {
              artists: Array.isArray(hit.artists) ? hit.artists : [hit.artist || ""],
              features: hit.features || [],
              producers: hit.producers || [],
              album: hit.album || "",
              cover: hit.cover || "",
              url: hit.url || "",
            },
          }));
      })
      .catch(() => []);
  };

  const verifyArtist = (name) => {
    const lower = name.toLowerCase();
    const checks = [];
    checks.push(
      fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(name)}&entity=musicArtist&limit=5&country=ru`)
        .then((res) => res.json())
        .then((data) => (data.results || []).some((row) => (row.artistName || "").toLowerCase() === lower))
        .catch(() => false)
    );
    if (cfg.geniusProxy) {
      checks.push(
        fetch(`${cfg.geniusProxy}?q=${encodeURIComponent(name)}&type=artist`)
          .then((res) => res.json())
          .then((data) => {
            const hits = Array.isArray(data) ? data : data.hits || [];
            return hits.some((hit) => (hit.title || hit.artist || "").toLowerCase() === lower);
          })
          .catch(() => false)
      );
    }
    return Promise.all(checks).then((flags) => flags.some(Boolean));
  };

  const scUser = (id) =>
    fetch(`https://api-v2.soundcloud.com/users/${id}?client_id=${encodeURIComponent(cfg.soundcloudClientId)}`)
      .then((res) => res.json())
      .catch(() => null);

  const scAllowed = (username, followers) => {
    if (followers >= 50) return Promise.resolve(true);
    return verifyArtist(username || "");
  };

  const searchSoundcloud = (nom, term) => {
    if (!cfg.soundcloudClientId) return Promise.resolve([]);
    const isArtist = artistNoms.has(nom);
    const url = `https://api-v2.soundcloud.com/search?q=${encodeURIComponent(term)}&client_id=${encodeURIComponent(cfg.soundcloudClientId)}&limit=12`;
    return fetch(url)
      .then((res) => res.json())
      .then(async (data) => {
        const col = (data && data.collection) || [];
        if (isArtist) {
          const users = col.filter((item) => item.kind === "user").slice(0, 6);
          const items = await Promise.all(
            users.map((user) => {
              const followers = user.followers_count || 0;
              return scAllowed(user.username, followers).then((ok) => {
                if (!ok) return null;
                const pic = (user.avatar_url || "").replace("-large", "-t500x500");
                return {
                  name: user.username,
                  sub: `SoundCloud · ${followers} подписчиков`,
                  photo: pic,
                  source: "soundcloud",
                  sourceId: String(user.id),
                  kind: "artist",
                  meta: { artists: [user.username], features: [], producers: [], album: "", cover: user.avatar_url || "", url: user.permalink_url || "" },
                };
              });
            })
          );
          return items.filter(Boolean);
        }
        const tracks = col.filter((item) => item.kind === "track" && item.user).slice(0, 7);
        const items = await Promise.all(
          tracks.map(async (item) => {
            const user = item.user || {};
            let followers = user.followers_count;
            if (typeof followers !== "number" && user.id) {
              const full = await scUser(user.id);
              followers = full && typeof full.followers_count === "number" ? full.followers_count : 0;
            }
            const ok = await scAllowed(user.username, followers || 0);
            if (!ok) return null;
            const art = (item.artwork_url || user.avatar_url || "").replace("-large", "-t500x500");
            const release = String(item.release_date || item.display_date || "").slice(0, 10);
            const candidate = {
              name: item.title,
              sub: `${user.username} · SoundCloud`,
              photo: art,
              source: "soundcloud",
              sourceId: String(item.id),
              kind: "track",
              release,
              meta: { artists: [user.username], features: [], producers: [], album: "", cover: art, url: item.permalink_url || "" },
            };
            return passesNom(nom, candidate) ? candidate : null;
          })
        );
        return items.filter(Boolean);
      })
      .catch(() => []);
  };

  const spotifyUrl = (item) => {
    const artist = (item.meta && item.meta.artists && item.meta.artists[0]) || (item.sub || "").split(" · ")[0];
    return `https://open.spotify.com/search/${encodeURIComponent(`${item.name} ${artist}`.trim())}`;
  };

  const renderResults = (nom, results, shown) => {
    addResults.innerHTML = "";
    if (!results.length) {
      const empty = document.createElement("p");
      empty.className = "modal-empty";
      if (nom === "album") empty.textContent = `${albumError}.`;
      else if (releaseNoms.has(nom)) empty.textContent = `${yearError}.`;
      else empty.textContent = `Ничего подходящего не найдено. Нужен ${kindLabels[nom]}.`;
      addResults.append(empty);
      return;
    }
    results.slice(0, shown).forEach((item) => {
      const row = document.createElement("div");
      row.className = "result";

      const cover = document.createElement("span");
      cover.className = "result-cover";
      cover.append(coverNode(item.photo, item.name, 48));

      const info = document.createElement("span");
      info.className = "result-info";
      const title = document.createElement("strong");
      title.textContent = item.name;
      const sub = document.createElement("small");
      sub.textContent = item.sub;
      info.append(title, sub);

      const ext = document.createElement("a");
      ext.className = "result-ext";
      ext.href = spotifyUrl(item);
      ext.target = "_blank";
      ext.rel = "noopener";
      ext.setAttribute("aria-label", "Найти в Spotify");
      ext.title = "Найти в Spotify";
      ext.innerHTML = '<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.6"/><path d="M7.5 9.6c3-.8 6.2-.5 8.8 1M8 12.6c2.4-.6 5-.3 7.1.9M8.6 15.4c1.8-.4 3.8-.2 5.4.7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
      ext.addEventListener("click", (event) => event.stopPropagation());

      const add = document.createElement("button");
      add.type = "button";
      add.className = "btn btn-ghost btn-sm";
      add.textContent = "Выбрать";

      const pick = () => {
        if (!passesNom(nom, item)) {
          const warn = addResults.querySelector(".modal-empty");
          const message = nom === "album" ? albumError : releaseNoms.has(nom) ? yearError : `Нужен ${kindLabels[nom]}`;
          if (warn) warn.textContent = `${message}.`;
          else {
            const line = document.createElement("p");
            line.className = "modal-empty";
            line.textContent = `${message}.`;
            addResults.append(line);
          }
          return;
        }
        const list = custom[nom] || [];
        const key = `${item.source}:${item.sourceId}`;
        const exists = list.some((entry) => `${entry.source}:${entry.sourceId}` === key);
        if (!exists) {
          list.unshift({
            name: item.name,
            sub: item.sub,
            photo: item.photo,
            source: item.source,
            sourceId: item.sourceId,
            release: item.release || "",
            kind: item.kind || "",
            albumType: item.albumType || "",
            trackCount: item.trackCount,
            meta: item.meta,
          });
          custom[nom] = list.slice(0, 10);
          saveLS(customKey, custom);
        }
        pending[nom] = item.name;
        renderRow(nom);
        renderControls();
        closeModal();
        const rowEl = document.querySelector(`.slide-row[data-row="${nom}"]`);
        if (rowEl && !mobileQuery.matches) rowEl.scrollTo({ left: 0, behavior: "smooth" });
      };

      add.addEventListener("click", pick);
      row.append(cover, info, ext, add);
      addResults.append(row);
    });

    if (results.length > shown) {
      const more = document.createElement("button");
      more.type = "button";
      more.className = "btn btn-ghost btn-sm result-more";
      more.textContent = "Ещё";
      more.addEventListener("click", () => {
        shownCount += 6;
        renderResults(nom, lastResults, shownCount);
      });
      addResults.append(more);
    }
  };

  addForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const term = addQuery.value.trim();
    if (!term) return;
    const nom = modalNom;
    const token = ++searchToken;
    addResults.innerHTML = '<p class="modal-empty">Ищем…</p>';
    Promise.all([
      searchGenius(nom, term),
      searchSoundcloud(nom, term),
      searchItunes(nom, term).catch(() => []),
    ])
      .then(([genius, soundcloud, itunes]) => {
        if (token !== searchToken) return;
        const seen = new Set();
        const merged = soundcloud.concat(genius, itunes).filter((item) => {
          const key = `${item.name.toLowerCase()}|${(item.sub || "").split(" · ")[0].toLowerCase()}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        lastResults = merged;
        shownCount = 6;
        renderResults(nom, merged, shownCount);
      })
      .catch(() => {
        if (token !== searchToken) return;
        addResults.innerHTML = '<p class="modal-empty">Каталог недоступен. Попробуй ещё раз.</p>';
      });
  });

  const loadNominees = () =>
    Promise.all([
      fetch("data/nominees.json").then((res) => res.json()),
      fetch("data/featured.json").then((res) => (res.ok ? res.json() : null)).catch(() => null),
    ]).then(([data, featured]) => {
      const noms = data.nominations || {};
      const lineup = (featured && featured.lineups) || {};
      order.forEach((nom) => {
        const chosen = Array.isArray(lineup[nom]) && lineup[nom].length ? lineup[nom] : noms[nom] || [];
        base[nom] = chosen
          .map((item) => ({
            name: item.name,
            sub: item.sub,
            photo: item.photo,
            source: item.source || "itunes",
            sourceId: item.sourceId || item.name,
            release: item.release || "",
            kind: item.kind || "",
            albumType: item.albumType || "",
            trackCount: item.trackCount,
          }))
          .filter((item) => passesNom(nom, item))
          .slice(0, 5);
      });
    });

  const loadFallback = () =>
    fetch("data/artists.json")
      .then((res) => res.json())
      .then((list) => {
        photos = Object.fromEntries(list.map((item) => [item.name, item]));
        order.forEach((nom) => {
          base[nom] = (fallback[nom] || []).map((name) => {
            const meta = photos[name] || {};
            return {
              name,
              sub: meta.country ? `${meta.country} · ${meta.genre}` : "СНГ",
              photo: meta.photo || "",
              source: "itunes",
              sourceId: name,
            };
          });
        });
      })
      .catch(() => {
        order.forEach((nom) => {
          base[nom] = (fallback[nom] || []).map((name) => ({ name, sub: "СНГ", photo: "", source: "itunes", sourceId: name }));
        });
      });

  track.style.width = `${order.length * 100}%`;
  document.querySelectorAll(".slide").forEach((slide) => {
    slide.style.width = `${100 / order.length}%`;
  });

  const initial = new URLSearchParams(location.search).get("nom");
  const startIndex = order.indexOf(initial);

  const boot = loadNominees().catch(() => loadFallback());
  boot.then(() => {
    order.forEach(renderRow);
    goTo(startIndex >= 0 ? startIndex : 0, false);
  });
}
