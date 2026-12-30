const deck = document.getElementById("deck");

if (deck) {
  const cfg = window.HILLS_CONFIG || {};
  const order = ["album", "track", "favorite", "favorite_album", "producer", "breakout", "hype", "streamer", "underground"];
  const colors = ["red", "amber", "ivory", "bone", "clay", "gold", "berry", "sage", "copper"];
  const labels = {
    album: "Альбом года",
    track: "Трек года",
    favorite: "Любимый трек",
    favorite_album: "Любимый альбом",
    producer: "Продюсер года",
    breakout: "Фрешмен",
    hype: "Хайп",
    streamer: "Стримерский трек года",
    underground: "Андеграунд-артист года",
  };
  const entities = {
    album: "album",
    track: "song",
    favorite: "song",
    favorite_album: "album",
    producer: "musicArtist",
    breakout: "musicArtist",
    hype: "song",
    streamer: "song",
    underground: "musicArtist",
  };
  const kindLabels = {
    album: "альбом",
    track: "трек",
    favorite: "трек",
    favorite_album: "альбом",
    producer: "артист",
    breakout: "артист",
    hype: "трек",
    streamer: "трек",
    underground: "артист",
  };
  const entityHint = {
    album: "Ищем только альбомы 2026 года.",
    track: "Ищем только треки 2026 года.",
    favorite: "Любой год, кроме 2026. Только треки.",
    favorite_album: "Любой год, кроме 2026. Только альбомы.",
    producer: "Ищем только артистов и продюсеров.",
    breakout: "Ищем только артистов.",
    hype: "Ищем только треки 2026 года.",
    streamer: "Ищем только треки стримеров 2026 года.",
    underground: "Ищем только артистов.",
  };
  const geniusTypes = {
    album: "album",
    track: "song",
    favorite: "song",
    favorite_album: "album",
    producer: "artist",
    breakout: "artist",
    hype: "song",
    streamer: "song",
    underground: "artist",
  };
  const artistNoms = new Set(["producer", "breakout", "underground"]);
  const releaseNoms = new Set(["album", "track", "hype", "streamer"]);
  const otherYearNoms = new Set(["favorite", "favorite_album"]);
  const yearNoms = new Set([...releaseNoms, ...otherYearNoms]);
  const seasonYear = "2026";
  const junkTitle = /\b(single|remix|remix pack|sped up|slowed|instrumental|acapella|live|demo)\b/i;
  const dateRe = /^(\d{4})-(\d{2})-(\d{2})/;
  const yearError = "Допускаются только релизы 2026 года";
  const albumError = "Только альбомы 2026 года: не синглы, EP, ремиксы и не короче 6 треков";
  const otherYearError = "Для любимых номинаций нужен релиз любого года, кроме 2026";
  const otherAlbumError = "Для любимого альбома нужен альбом любого года, кроме 2026";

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

  const releaseYear = (item) => {
    const raw = item.release || item.releaseDate || item.release_date;
    const parsed = parseIsoDate(raw);
    return parsed ? parsed.year : null;
  };

  const isStrict2026Release = (item) => releaseYear(item) === 2026;

  const isOtherYearRelease = (item) => {
    const year = releaseYear(item);
    return year !== null && year !== 2026;
  };

  const isJunkTitle = (title) => junkTitle.test(title || "");

  const isAlbumKind = (item) => {
    const kind = (item.albumType || item.collectionType || item.kind || "").toLowerCase();
    if (kind && kind !== "album") return false;
    return true;
  };

  const passesNom = (nom, item) => {
    if (!item || !item.name) return false;
    if (isJunkTitle(item.name)) return false;
    if (nom === "album") {
      if (!isAlbumKind(item)) return false;
      if (typeof item.trackCount === "number" && item.trackCount < 6) return false;
      return isStrict2026Release(item);
    }
    if (nom === "favorite_album") {
      return isAlbumKind(item) && isOtherYearRelease(item);
    }
    if (nom === "favorite") return isOtherYearRelease(item);
    if (releaseNoms.has(nom)) return isStrict2026Release(item);
    return true;
  };
  const fallback = {
    album: [],
    track: [],
    favorite: [],
    favorite_album: [],
    producer: ["kenichi555", "rayx", "greyrock", "zombiqe", "k0vertessence"],
    breakout: ["cardinparis", "TOLY SUMMER", "Gazan", "Onda Andar", "k0vertessence"],
    hype: [],
    streamer: [],
    underground: ["Tewiq", "Dexey!", "zombiqe", "Onda Andar", "k0vertessence"],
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

  const normKey = (text) => (text || "").toLowerCase().replace(/[^a-zа-яё0-9]+/g, "");

  const dedupeKey = (nom, item) => {
    if (artistNoms.has(nom)) return normKey(item.name);
    const artist = (item.meta && item.meta.artists && item.meta.artists[0]) || (item.sub || "").split(/[·&,]/)[0];
    return `${normKey(item.name)}|${normKey(artist)}`;
  };

  const dedupeItems = (nom, items) => {
    const seen = new Set();
    const out = [];
    items.forEach((item) => {
      const key = dedupeKey(nom, item);
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push(item);
    });
    return out;
  };

  const candidatesFor = (nom) => {
    const main = (base[nom] || []).concat(promoted[nom] || []);
    const validMain = dedupeItems(nom, main.filter((item) => passesNom(nom, item)));
    const added = (custom[nom] || []).filter(
      (entry) =>
        passesNom(nom, entry) &&
        !validMain.some((item) => `${item.source}:${item.sourceId}` === `${entry.source}:${entry.sourceId}`)
    );
    return dedupeItems(nom, added.concat(validMain));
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
    if (mobileQuery.matches) {
      row.style.removeProperty("--cand-w");
      return;
    }
    const count = row.querySelectorAll(".cand").length;
    if (!count) return;
    const style = getComputedStyle(row);
    const gap = parseFloat(style.columnGap) || 16;
    const pad = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const avail = row.clientWidth - pad;
    const per = Math.min(count, 6);
    const width = Math.floor((avail - gap * (per - 1)) / per);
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
  const deckPropose = document.getElementById("deckPropose");
  if (deckPropose) {
    deckPropose.addEventListener("click", () => openModal(order[current]));
  }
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
    if (nom === "album" || nom === "favorite_album") return row.wrapperType === "collection" && row.collectionType === "Album";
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
        const wantsAlbum = nom === "album" || nom === "favorite_album";
        const rows = (data.results || []).filter((row) => {
          if (!passesType(nom, row)) return false;
          const title = wantsAlbum ? row.collectionName : row.trackName || "";
          if (!artistNoms.has(nom) && isJunkTitle(title)) return false;
          if (wantsAlbum) {
            if (row.collectionType !== "Album") return false;
            if (nom === "album" && typeof row.trackCount === "number" && row.trackCount < 6) return false;
          }
          if (releaseNoms.has(nom) && !artistNoms.has(nom)) return isStrict2026Release({ releaseDate: row.releaseDate });
          if (otherYearNoms.has(nom)) return isOtherYearRelease({ releaseDate: row.releaseDate });
          return true;
        });
        if (artistNoms.has(nom)) {
          const queryKey = normKey(term);
          rows.sort((a, b) => {
            const ax = normKey(a.artistName) === queryKey ? 0 : 1;
            const bx = normKey(b.artistName) === queryKey ? 0 : 1;
            return ax - bx;
          });
        }
        const unique = [];
        const seen = new Set();
        rows.forEach((row) => {
          const nameSource = artistNoms.has(nom) ? row.artistName : wantsAlbum ? row.collectionName : row.trackName;
          const nameKey = normKey(nameSource);
          const artistKey = normKey((row.artistName || "").split(/[&,]/)[0]);
          const key = artistNoms.has(nom) ? nameKey : `${nameKey}|${artistKey}`;
          if (nameKey && !seen.has(key)) {
            seen.add(key);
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
        if (wantsAlbum) {
          return top.map((row) => ({
            name: row.collectionName,
            sub: row.artistName,
            photo: upscale(row.artworkUrl100),
            source: "itunes",
            sourceId: String(row.collectionId),
            kind: "album",
            albumType: row.collectionType || "album",
            collectionType: row.collectionType || "album",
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
          const entity = nom === "album" || nom === "favorite_album" ? "album" : "song";
          return fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(`${hit.title} ${artist}`)}&entity=${entity}&limit=5&country=ru`)
            .then((res) => res.json())
            .then((data) => {
              const wantsAlbum = nom === "album" || nom === "favorite_album";
              const row = (data.results || []).find((r) => {
                const title = wantsAlbum ? r.collectionName : r.trackName;
                if (!title || title.toLowerCase() !== hit.title.toLowerCase()) return false;
                if (wantsAlbum && r.collectionType !== "Album") return false;
                if (nom === "album" && typeof r.trackCount === "number" && r.trackCount < 6) return false;
                if (!artistNoms.has(nom) && isJunkTitle(title)) return false;
                return true;
              });
              if (!row) return null;
              const release = (row.releaseDate || "").slice(0, 10);
              if (releaseNoms.has(nom) && !isStrict2026Release({ release })) return null;
              if (otherYearNoms.has(nom) && !isOtherYearRelease({ release })) return null;
              return { ...hit, release, kind: artistNoms.has(nom) ? "artist" : wantsAlbum ? "album" : "track" };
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

  let scApiLoader = null;
  const loadScApi = () =>
    new Promise((resolve) => {
      if (window.SC && window.SC.Widget) return resolve(true);
      if (scApiLoader) return scApiLoader.then(resolve);
      scApiLoader = new Promise((done) => {
        const script = document.createElement("script");
        script.src = "https://w.soundcloud.com/player/api.js";
        script.async = true;
        script.onload = () => done(Boolean(window.SC && window.SC.Widget));
        script.onerror = () => done(false);
        document.head.append(script);
        setTimeout(() => done(Boolean(window.SC && window.SC.Widget)), 6000);
      });
      scApiLoader.then(resolve);
    });

  const scSlugFromTerm = (term) => {
    const raw = term.trim();
    if (/soundcloud\.com\//i.test(raw)) {
      const match = raw.match(/soundcloud\.com\/([a-z0-9_.-]+)/i);
      return match ? match[1].toLowerCase() : "";
    }
    if (/^[a-z0-9_.-]+$/i.test(raw)) return raw.toLowerCase();
    return "";
  };

  const scWidgetSounds = (slug) =>
    loadScApi().then(
      (ok) =>
        new Promise((resolve) => {
          if (!ok || !slug) return resolve([]);
          const frame = document.createElement("iframe");
          frame.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
          frame.setAttribute("aria-hidden", "true");
          frame.setAttribute("tabindex", "-1");
          frame.src = `https://w.soundcloud.com/player/?url=${encodeURIComponent(`https://soundcloud.com/${slug}`)}&auto_play=false&show_artwork=false&visual=false`;
          let done = false;
          const finish = (list) => {
            if (done) return;
            done = true;
            try {
              frame.remove();
            } catch (error) {
              return;
            }
            resolve(list);
          };
          const timer = setTimeout(() => finish([]), 8000);
          const boot = () => {
            try {
              const widget = window.SC.Widget(frame);
              widget.bind(window.SC.Widget.Events.READY, () => {
                widget.getSounds((sounds) => {
                  clearTimeout(timer);
                  finish(Array.isArray(sounds) ? sounds : []);
                });
              });
              widget.bind(window.SC.Widget.Events.ERROR, () => {
                clearTimeout(timer);
                finish([]);
              });
            } catch (error) {
              clearTimeout(timer);
              finish([]);
            }
          };
          frame.onload = boot;
          setTimeout(boot, 1800);
          document.body.append(frame);
        })
    );

  const scWidgetTracks = (nom, term) => {
    if (artistNoms.has(nom)) return Promise.resolve([]);
    const slug = scSlugFromTerm(term);
    if (!slug) return Promise.resolve([]);
    return scWidgetSounds(slug).then((sounds) => {
      const items = sounds
        .slice(0, 14)
        .map((sound) => {
          const user = sound.user || {};
          const title = sound.title || "";
          const release = String(sound.release_date || sound.display_date || sound.created_at || "").slice(0, 10);
          const art = (sound.artwork_url || user.avatar_url || "").replace("-large", "-t500x500");
          return {
            name: title,
            sub: `${user.username || slug} · SoundCloud`,
            photo: art,
            source: "soundcloud",
            sourceId: `${sound.id || title}`,
            kind: "track",
            release,
            popularity: Number(sound.playback_count || sound.likes_count || 0) || 0,
            meta: { artists: [user.username || slug], features: [], producers: [], album: "", cover: art, url: sound.permalink_url || "" },
          };
        })
        .filter((item) => item.name && passesNom(nom, item));
      return dedupeItems(nom, items).slice(0, 8);
    });
  };

  const soundcloudOembed = (nom, term) => {
    if (!artistNoms.has(nom)) return Promise.resolve(null);
    const raw = term.trim();
    const slug = raw.toLowerCase().replace(/\s+/g, "");
    if (!slug) return Promise.resolve(null);
    const url = /^https?:\/\//i.test(raw) ? raw : `https://soundcloud.com/${slug}`;
    return fetch(`https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(url)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || !data.title) return null;
        const thumb = data.thumbnail_url && !data.thumbnail_url.includes("fb_placeholder") ? data.thumbnail_url : "";
        const author = data.author_name || slug;
        const item = {
          name: author,
          sub: "SoundCloud",
          photo: thumb,
          source: "soundcloud",
          sourceId: slug,
          kind: "artist",
          meta: { artists: [author], features: [], producers: [], album: "", cover: thumb, url },
        };
        return passesNom(nom, item) ? item : null;
      })
      .catch(() => null);
  };

  let deezerSeq = 0;
  const deezerJsonp = (path, params = {}) =>
    new Promise((resolve) => {
      const cb = `__dzr${++deezerSeq}_${Date.now()}`;
      const script = document.createElement("script");
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        delete window[cb];
        script.remove();
        resolve(value);
      };
      window[cb] = (data) => finish(data || {});
      script.onerror = () => finish({});
      const query = new URLSearchParams({ ...params, output: "jsonp", callback: cb });
      script.src = `https://api.deezer.com${path}?${query.toString()}`;
      document.head.append(script);
      setTimeout(() => finish({}), 6000);
    });

  const searchDeezerReleases = (nom, term) => {
    if (artistNoms.has(nom)) return Promise.resolve([]);
    const isAlbum = nom === "album" || nom === "favorite_album";
    const path = isAlbum ? "/search/album" : "/search";
    return deezerJsonp(path, { q: term, limit: "20" })
      .then(async (data) => {
        const rows = ((data && data.data) || []).slice();
        const queryKey = normKey(term);
        const tier = (title, artist) => {
          const nt = normKey(title);
          const na = normKey(artist);
          if (nt === queryKey || na === queryKey) return 2;
          if (queryKey && (nt.includes(queryKey) || na.includes(queryKey))) return 1;
          return 0;
        };
        rows.sort((a, b) => {
          const ta = tier(a.title || "", (a.artist || {}).name || "");
          const tb = tier(b.title || "", (b.artist || {}).name || "");
          if (tb !== ta) return tb - ta;
          return (Number(b.rank || b.fans || 0) || 0) - (Number(a.rank || a.fans || 0) || 0);
        });
        const picked = rows.slice(0, 8);
        const details = await Promise.all(
          picked.map(async (row) => {
            const artist = ((row.artist || {}).name) || "";
            if (isAlbum) {
              const albumId = row.id;
              if (!albumId) return null;
              const detail = await deezerJsonp(`/album/${albumId}`);
              const release = (detail.release_date || row.release_date || "").slice(0, 10);
              const recordType = String(detail.record_type || row.record_type || "").toLowerCase();
              const cover = detail.cover_xl || row.cover_xl || "";
              const trackCount = typeof detail.nb_tracks === "number" ? detail.nb_tracks : undefined;
              const item = {
                name: row.title,
                sub: artist,
                photo: cover,
                source: "deezer",
                sourceId: String(albumId),
                kind: "album",
                albumType: recordType || "album",
                collectionType: recordType || "album",
                trackCount,
                release,
                popularity: Number(row.fans || 0) || 0,
                meta: { artists: [artist], features: [], producers: [], album: row.title, cover },
              };
              return passesNom(nom, item) ? item : null;
            }
            const album = row.album || {};
            const detail = album.id ? await deezerJsonp(`/album/${album.id}`) : {};
            const release = (detail.release_date || "").slice(0, 10);
            const cover = detail.cover_xl || album.cover_xl || "";
            const item = {
              name: row.title,
              sub: `${artist}${album.title ? ` · ${album.title}` : ""}`,
              photo: cover,
              source: "deezer",
              sourceId: String(row.id),
              kind: "track",
              release,
              popularity: Number(row.rank || 0) || 0,
              meta: { artists: [artist], features: [], producers: [], album: album.title || "", cover },
            };
            return passesNom(nom, item) ? item : null;
          })
        );
        return details.filter(Boolean);
      })
      .catch(() => []);
  };

  const searchDeezerArtists = (nom, term) =>
    new Promise((resolve) => {
      if (!artistNoms.has(nom)) return resolve([]);
      const cb = `__dza${++jsonpSeq}_${Date.now()}`;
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
        const rows = ((data && data.data) || []).slice();
        const queryKey = normKey(term);
        rows.sort((a, b) => {
          const ax = normKey(a.name) === queryKey ? 0 : 1;
          const bx = normKey(b.name) === queryKey ? 0 : 1;
          return ax - bx;
        });
        const items = rows.slice(0, 8).map((row) => {
          const pic = row.picture_xl || row.picture_big || "";
          const photo = pic.includes("/artist//") ? "" : pic;
          return {
            name: row.name,
            sub: "Deezer",
            photo,
            source: "deezer",
            sourceId: String(row.id),
            kind: "artist",
            popularity: Number(row.nb_fan) || 0,
            meta: { artists: [row.name], features: [], producers: [row.name], album: "", cover: photo },
          };
        });
        finish(items.filter((item) => item.name && passesNom(nom, item)));
      };
      script.onerror = () => finish([]);
      script.src = `https://api.deezer.com/search/artist?q=${encodeURIComponent(term)}&limit=10&output=jsonp&callback=${cb}`;
      document.head.append(script);
      setTimeout(() => finish([]), 5000);
    });

  const searchSoundcloud = (nom, term) => {
    const isArtist = artistNoms.has(nom);
    const oembedPromise = soundcloudOembed(nom, term);
    const widgetPromise = scWidgetTracks(nom, term);
    const apiBase = cfg.soundcloudProxy
      ? `${cfg.soundcloudProxy}?q=${encodeURIComponent(term)}`
      : cfg.soundcloudClientId
        ? `https://api-v2.soundcloud.com/search?q=${encodeURIComponent(term)}&client_id=${encodeURIComponent(cfg.soundcloudClientId)}&limit=12`
        : "";
    const apiPromise = apiBase
      ? fetch(apiBase)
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
                      popularity: Number(followers) || 0,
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
                if (typeof followers !== "number" && user.id && cfg.soundcloudClientId && !cfg.soundcloudProxy) {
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
                  popularity: Number(followers) || 0,
                  meta: { artists: [user.username], features: [], producers: [], album: "", cover: art, url: item.permalink_url || "" },
                };
                return passesNom(nom, candidate) ? candidate : null;
              })
            );
            return items.filter(Boolean);
          })
          .catch(() => [])
      : Promise.resolve([]);
    return Promise.all([apiPromise, oembedPromise, widgetPromise]).then(([apiItems, oembedItem, widgetItems]) => {
      const head = [];
      if (oembedItem) head.push(oembedItem);
      return head.concat(widgetItems || [], apiItems || []);
    });
  };

  const spotifyUrl = (item) => {
    const artist = (item.meta && item.meta.artists && item.meta.artists[0]) || (item.sub || "").split(" · ")[0];
    return `https://open.spotify.com/search/${encodeURIComponent(`${item.name} ${artist}`.trim())}`;
  };

  const geniusIcon = '<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.6"/><path d="M15.5 9.5a4 4 0 10.2 5.3H12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const soundcloudIcon = '<svg viewBox="0 0 24 24" fill="none"><path d="M7 17h9.5a3 3 0 00.4-6 4.5 4.5 0 00-8.6-1.3A3.5 3.5 0 007 17z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  const spotifyIcon = '<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.6"/><path d="M7.5 9.6c3-.8 6.2-.5 8.8 1M8 12.6c2.4-.6 5-.3 7.1.9M8.6 15.4c1.8-.4 3.8-.2 5.4.7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

  const externalLink = (nom, item) => {
    if (artistNoms.has(nom)) {
      const rawUrl = item.meta && item.meta.url;
      const href = rawUrl && /genius\.com/.test(rawUrl) ? rawUrl : `https://genius.com/artists/${encodeURIComponent(item.name)}`;
      return { href, title: "Genius", icon: geniusIcon };
    }
    if (item.source === "soundcloud") {
      const artist = (item.meta && item.meta.artists && item.meta.artists[0]) || "";
      const href = (item.meta && item.meta.url) || `https://soundcloud.com/search?q=${encodeURIComponent(`${item.name} ${artist}`.trim())}`;
      return { href, title: "SoundCloud", icon: soundcloudIcon };
    }
    if (item.source === "genius" && item.meta && item.meta.url) {
      return { href: item.meta.url, title: "Genius", icon: geniusIcon };
    }
    return { href: spotifyUrl(item), title: "Найти в Spotify", icon: spotifyIcon };
  };

  const sortByRelevance = (term, items) => {
    const q = normKey(term);
    const scored = items.map((item) => {
      const name = normKey(item.name);
      const sub = normKey((item.sub || "").split("·")[0]);
      let tier = 0;
      if (name === q) tier = 3;
      else if (sub === q) tier = 2;
      else if (q && (name.includes(q) || q.includes(name))) tier = 1;
      return { item, tier, popularity: Number(item.popularity) || 0 };
    });
    scored.sort((a, b) => b.tier - a.tier || b.popularity - a.popularity);
    return scored.map((entry) => entry.item);
  };

  const renderResults = (nom, results, shown) => {
    addResults.innerHTML = "";
    if (!results.length) {
      const empty = document.createElement("p");
      empty.className = "modal-empty";
      if (nom === "album") empty.textContent = `${albumError}.`;
      else if (nom === "favorite_album") empty.textContent = `${otherAlbumError}.`;
      else if (nom === "favorite") empty.textContent = `${otherYearError}.`;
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

      const link = externalLink(nom, item);
      const ext = document.createElement("a");
      ext.className = "result-ext";
      ext.href = link.href;
      ext.target = "_blank";
      ext.rel = "noopener";
      ext.setAttribute("aria-label", link.title);
      ext.title = link.title;
      ext.innerHTML = link.icon;
      ext.addEventListener("click", (event) => event.stopPropagation());

      const add = document.createElement("button");
      add.type = "button";
      add.className = "btn btn-ghost btn-sm";
      add.textContent = "Выбрать";

      const pick = () => {
        if (!passesNom(nom, item)) {
          const warn = addResults.querySelector(".modal-empty");
          const message =
            nom === "album"
              ? albumError
              : nom === "favorite_album"
                ? otherAlbumError
                : nom === "favorite"
                  ? otherYearError
                  : releaseNoms.has(nom)
                    ? yearError
                    : `Нужен ${kindLabels[nom]}`;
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
            collectionType: item.collectionType || item.albumType || "",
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
      searchDeezerArtists(nom, term),
      searchDeezerReleases(nom, term),
      searchGenius(nom, term),
      searchSoundcloud(nom, term),
      searchItunes(nom, term).catch(() => []),
    ])
      .then(([deezerArtists, deezerReleases, genius, soundcloud, itunes]) => {
        if (token !== searchToken) return;
        const ordered = artistNoms.has(nom)
          ? deezerArtists.concat(genius, itunes, soundcloud)
          : soundcloud.concat(deezerReleases, genius, itunes);
        const merged = sortByRelevance(term, dedupeItems(nom, ordered.filter((item) => passesNom(nom, item))));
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
      fetch("data/lineup.json").then((res) => (res.ok ? res.json() : null)).catch(() => null),
      fetch("data/featured.json").then((res) => (res.ok ? res.json() : null)).catch(() => null),
    ]).then(([data, lineupData, featured]) => {
      const noms = data.nominations || {};
      const lineup = (lineupData && lineupData.lineups) || (featured && featured.lineups) || {};
      order.forEach((nom) => {
        const chosen = Array.isArray(lineup[nom]) && lineup[nom].length ? lineup[nom] : noms[nom] || [];
        base[nom] = dedupeItems(
          nom,
          chosen
            .map((item) => ({
              name: item.name,
              sub: item.sub,
              photo: item.photo,
              source: item.source || "itunes",
              sourceId: item.sourceId || item.name,
              release: item.release || "",
              kind: item.kind || "",
              albumType: item.albumType || "",
              collectionType: item.collectionType || item.albumType || "",
              trackCount: item.trackCount,
            }))
            .filter((item) => passesNom(nom, item))
        ).slice(0, 5);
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

  const voteNotice = document.getElementById("voteNotice");
  if (voteNotice) {
    const closeNotice = () => {
      voteNotice.classList.remove("is-open");
      setTimeout(() => {
        voteNotice.hidden = true;
      }, 260);
    };
    const noticeOk = document.getElementById("noticeOk");
    if (noticeOk) noticeOk.addEventListener("click", closeNotice);
    voteNotice.querySelectorAll("[data-notice-close]").forEach((el) => el.addEventListener("click", closeNotice));
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !voteNotice.hidden) closeNotice();
    });
    if (new URLSearchParams(location.search).get("notice") === "1") {
      setTimeout(() => {
        voteNotice.hidden = false;
        requestAnimationFrame(() => voteNotice.classList.add("is-open"));
      }, 450);
    }
  }
}
