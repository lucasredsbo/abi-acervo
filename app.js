(() => {
  // =========================================================================
  // CONFIGURAÇÃO DO FORMULÁRIO DE SUGESTÃO DE CORREÇÃO (GOOGLE FORMS)
  // Substitua pelo link real do seu Google Forms quando estiver pronto.
  // =========================================================================
  const GOOGLE_FORM_BASE_URL = "https://docs.google.com/forms/d/e/1FAIpQLScKg3xGGYKtQMc4iCSVGNTyIgQqFPFXbDQ3E-eqkfYELh2x5g/viewform?usp=dialog";

  function buildCorrectionUrl(tipo, entidade, campoSugerido = "") {
    const base = GOOGLE_FORM_BASE_URL;
    if (!base || base === "COLE_SUA_URL_AQUI") return "#sugerir-correcao";
    try {
      const u = new URL(base);
      if (tipo) u.searchParams.set("tipo", String(tipo));
      if (entidade) u.searchParams.set("entidade", String(entidade));
      if (campoSugerido) u.searchParams.set("campo", String(campoSugerido));
      return u.toString();
    } catch {
      const sep = base.includes("?") ? "&" : "?";
      const params = new URLSearchParams({
        tipo: String(tipo || ""),
        entidade: String(entidade || ""),
        campo: String(campoSugerido || ""),
      });
      return `${base}${sep}${params.toString()}`;
    }
  }

  function pencilBtn(tipo, entidade, campoSugerido = "", titleText = "Sugerir correção") {
    const url = buildCorrectionUrl(tipo, entidade, campoSugerido);
    const isPlaceholder = url === "#sugerir-correcao";
    return `<a class="edit-btn" href="${esc(url)}" ${isPlaceholder ? `data-corr-placeholder="1" data-corr-info="${esc(`${tipo} · ${entidade}${campoSugerido ? ` (${campoSugerido})` : ""}`)}"` : `target="_blank" rel="noopener"`} title="${esc(titleText)}" aria-label="${esc(titleText)}">✏️</a>`;
  }

  const DATA = window.ABI_DATA;
  if (!DATA) {
    document.body.innerHTML = "<p style='padding:24px;color:#fff'>Erro: data.js não encontrado. Execute <code>03-scripts/05_export_db.py</code> primeiro.</p>";
    return;
  }

  // Utilitários
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 4200);
  }

  // Intercepta cliques em lápis enquanto GOOGLE_FORM_BASE_URL não for configurado
  document.addEventListener("click", (e) => {
    const corr = e.target.closest?.("[data-corr-placeholder='1']");
    if (corr) {
      e.preventDefault();
      e.stopPropagation();
      const info = corr.dataset.corrInfo || "";
      showToast(`Configure GOOGLE_FORM_BASE_URL em app.js para abrir o formulário pré-preenchido (${info}).`);
    }
  });

  // Índices em memória para buscas instantâneas
  const byId = (arr) => Object.fromEntries(arr.map((x) => [x.id, x]));
  const eventsById = byId(DATA.events);
  const divisionsById = byId(DATA.event_divisions);
  const athletesById = byId(DATA.athletes);
  const sourcesById = byId(DATA.sources);
  const logoMap = DATA.meta?.logo_map || {};

  const divsByEvent = {};
  for (const d of DATA.event_divisions) (divsByEvent[d.event_id] ||= []).push(d);

  const resultsByDiv = {};
  const resultsByAthlete = {};
  const resultsByEvent = {};
  for (const r of DATA.results) {
    (resultsByDiv[r.event_division_id] ||= []).push(r);
    if (r.athlete_id != null) (resultsByAthlete[r.athlete_id] ||= []).push(r);
    const div = divisionsById[r.event_division_id];
    if (div) (resultsByEvent[div.event_id] ||= []).push(r);
  }
  for (const k in resultsByDiv) {
    resultsByDiv[k].sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999));
  }

  const clicksByResult = {};
  for (const c of DATA.judge_clicks) {
    if (c.result_id != null) (clicksByResult[c.result_id] ||= []).push(c);
  }

  const aliasesByAthlete = {};
  for (const al of DATA.athlete_aliases) (aliasesByAthlete[al.athlete_id] ||= []).push(al);

  const sourcesByEvent = {};
  for (const es of DATA.event_sources) {
    const src = sourcesById[es.source_id];
    if (src) (sourcesByEvent[es.event_id] ||= []).push({ ...src, role: es.role });
  }

  const ytByResult = {};
  const ytByEvent = {};
  const ytByAthlete = {};
  for (const v of DATA.videos) {
    if (v.result_id != null) (ytByResult[v.result_id] ||= []).push(v);
    if (v.event_id != null) (ytByEvent[v.event_id] ||= []).push(v);
    if (v.athlete_id != null) (ytByAthlete[v.athlete_id] ||= []).push(v);
  }

  const mediaItems = DATA.media_archive || [];
  const driveVidByResult = {};
  const driveVidByEvent = {};
  const driveVidByAthlete = {};
  for (const m of mediaItems) {
    if (m.media_type === "video") {
      if (m.result_id != null) (driveVidByResult[m.result_id] ||= []).push(m);
      if (m.event_id != null) (driveVidByEvent[m.event_id] ||= []).push(m);
      if (m.athlete_id != null) (driveVidByAthlete[m.athlete_id] ||= []).push(m);
    }
  }

  const fmtDate = (ev) => {
    if (!ev.start_date) return ev.year ? `${ev.year}` : "Sem data";
    if (/^\d{4}-\d{2}-\d{2}$/.test(ev.start_date)) {
      const [y, m, d] = ev.start_date.split("-");
      return `${d}/${m}/${y}`;
    }
    if (/^\d{4}-\d{2}$/.test(ev.start_date)) {
      const [y, m] = ev.start_date.split("-");
      return `${m}/${y}`;
    }
    return ev.start_date;
  };

  const precBadge = (p) => {
    const map = {
      exact: ["green", "data exata"],
      derived: ["blue", "data derivada"],
      approximate: ["gold", "data aprox."],
      month: ["gold", "só mês/ano"],
      year: ["muted", "só ano"],
      unknown: ["red", "sem data"],
    };
    const [cls, lbl] = map[p] || ["muted", p];
    return `<span class="badge ${cls}">${esc(lbl)}</span>`;
  };

  const typeBadge = (t) => {
    const map = {
      nacional: ["green", "Nacional"],
      regional: ["blue", "Regional"],
      estadual: ["purple", "Estadual"],
      online: ["gold", "Online"],
      local: ["muted", "Local"],
      internacional: ["red", "Internacional"],
      promocional: ["muted", "Promocional"],
    };
    const [cls, lbl] = map[t] || ["muted", t];
    return `<span class="badge ${cls}">${esc(lbl)}</span>`;
  };

  const isBrEvent = (ev) => !!ev && ev.series === "brasileiro";

  function parseJudges(raw) {
    if (!raw) return [];
    const s = String(raw).trim();
    if (!s) return [];
    if (s.startsWith("[")) {
      try {
        const arr = JSON.parse(s);
        if (Array.isArray(arr)) return arr.map((x) => String(x).trim()).filter(Boolean);
      } catch {}
    }
    return s.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);
  }

  function parseExtraVideos(raw) {
    if (!raw) return [];
    const s = String(raw).trim();
    if (!s) return [];
    if (s.startsWith("[")) {
      try {
        const arr = JSON.parse(s);
        if (Array.isArray(arr)) {
          return arr.map((it) => {
            if (typeof it === "string") return { title: "Vídeo extra", url: it.trim() };
            return { title: String(it.title || it.label || "Vídeo extra").trim(), url: String(it.url || "").trim() };
          }).filter((it) => /^https?:\/\//i.test(it.url));
        }
      } catch {}
    }
    return s.split(/\n+/).map((line) => {
      const clean = line.trim();
      if (!clean) return null;
      if (clean.includes("|")) {
        const [t, u] = clean.split("|", 2);
        return { title: t.trim() || "Vídeo extra", url: u.trim() };
      }
      return { title: "Vídeo extra", url: clean };
    }).filter((it) => it && /^https?:\/\//i.test(it.url));
  }

  // Logo do topo (caso o meta tenha um nome diferente)
  if (DATA.meta?.abi_logo) {
    const img = document.querySelector("#brand-logo-wrap img");
    if (img) img.src = DATA.meta.abi_logo;
  }

  // KPIs do topo
  const ytStrong = DATA.videos.filter((v) => v.result_id != null && (v.match_confidence ?? 0) >= 85).length;
  const driveVidTotal = mediaItems.filter((m) => m.media_type === "video").length;
  const totalVideosCataloged = (DATA.meta?.total_videos_all ?? DATA.videos.length) + driveVidTotal;
  document.getElementById("kpi-bar").innerHTML = [
    ["Eventos", DATA.events.length],
    ["Resultados", DATA.results.length],
    ["Atletas", DATA.athletes.length],
    ["Cliques", DATA.judge_clicks.length],
    ["Vídeos YT+Drive", totalVideosCataloged],
    ["Matches ★", ytStrong],
  ].map(([lbl, val]) => `<div class="kpi"><div class="val">${esc(val)}</div><div class="lbl">${esc(lbl)}</div></div>`).join("");

  // Popula dropdown de séries
  const seriesSet = [...new Set(DATA.events.map((e) => e.series))].sort();
  const seriesSel = document.getElementById("ev-series");
  for (const s of seriesSet) {
    const opt = document.createElement("option");
    opt.value = s;
    opt.textContent = s;
    seriesSel.appendChild(opt);
  }

  // Navegação por abas
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => { b.classList.remove("active"); b.setAttribute("aria-selected", "false"); });
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
    });
  });

  // Fechar modais
  document.addEventListener("click", (e) => {
    const closeId = e.target.dataset?.close;
    if (closeId) closeModal(closeId);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") ["video-modal", "athlete-modal", "event-modal"].forEach(closeModal);
  });
  function closeModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add("hidden");
    if (id === "video-modal") document.getElementById("vm-body").innerHTML = "";
  }

  // Abrir player YouTube (delegado para segurança com aspas)
  window.openYt = (ytId, title, url) => {
    document.getElementById("vm-header").innerHTML = `<h2>${esc(title)}</h2><a class="vid-btn yt" style="margin-top:6px" href="${esc(url)}" target="_blank" rel="noopener">Abrir no YouTube ↗</a>`;
    document.getElementById("vm-body").innerHTML = `<div class="yt-frame"><iframe src="https://www.youtube.com/embed/${esc(ytId)}?autoplay=1" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>`;
    document.getElementById("video-modal").classList.remove("hidden");
  };

  document.addEventListener("click", (e) => {
    const ytBtn = e.target.closest?.("[data-yt-id]");
    if (ytBtn) {
      e.stopPropagation();
      openYt(ytBtn.dataset.ytId, ytBtn.dataset.ytTitle || "", ytBtn.dataset.ytUrl || "");
      return;
    }
    const evBtn = e.target.closest?.("[data-open-event]");
    if (evBtn) {
      e.stopPropagation();
      const divId = evBtn.dataset.openDiv ? Number(evBtn.dataset.openDiv) : null;
      if (evBtn.dataset.closeFirst) closeModal(evBtn.dataset.closeFirst);
      openEventModal(Number(evBtn.dataset.openEvent), divId);
      return;
    }
    const athBtn = e.target.closest?.("[data-open-athlete]");
    if (athBtn) {
      e.stopPropagation();
      openAthleteModal(Number(athBtn.dataset.openAthlete));
      return;
    }
  });

  // =========================================================================
  // ABA 1: VISÃO GERAL & TIMELINE
  // =========================================================================
  function getMain1AChampion(evId) {
    const divs = divsByEvent[evId] || [];
    const mainDiv =
      divs.find((d) => d.category_canonical === "1A" && d.round_type === "final") ||
      divs.find((d) => d.round_type === "final") ||
      divs[0];
    if (!mainDiv) return null;
    const win = (resultsByDiv[mainDiv.id] || []).find((r) => r.rank === 1);
    if (!win) return null;
    const ath = athletesById[win.athlete_id];
    return ath ? ath.canonical_name : win.athlete_name_raw;
  }

  function renderTimeline() {
    const brEvents = DATA.events
      .filter((e) => e.series === "brasileiro" && e.year)
      .sort((a, b) => a.year - b.year);

    const othersByYear = {};
    for (const ev of DATA.events) {
      if (ev.series !== "brasileiro" && ev.year) {
        (othersByYear[ev.year] ||= []).push(ev);
      }
    }

    const track = document.getElementById("br-timeline");
    track.innerHTML = brEvents.map((ev) => {
      const yr = String(ev.year);
      const logoSrc = logoMap[yr] || null;
      const logoInner = logoSrc
        ? `<img src="${esc(logoSrc)}" alt="Logo Brasileiro ${esc(yr)}" loading="lazy" data-fallback-year="${esc(yr)}" />`
        : `<div class="tl-logo-fallback">${esc(yr)}<span>Brasileiro</span></div>`;

      const loc = ev.venue || ev.city || "São Paulo/SP";
      const champ = getMain1AChampion(ev.id);
      const others = (othersByYear[ev.year] || []).sort((a, b) => (a.start_date || "").localeCompare(b.start_date || ""));
      const approxTag = ev.date_precision !== "exact" ? ` <span class="badge gold" style="padding:1px 5px;font-size:9.5px">aprox.</span>` : "";

      const extraHtml = others.length ? `
        <button class="tl-extra-toggle" type="button" data-toggle-year="${esc(yr)}">
          <span>+ ${others.length} ${others.length === 1 ? "evento" : "eventos"} em ${esc(yr)}</span>
          <span class="chev">▾</span>
        </button>
        <div class="tl-extra-list hidden" id="tl-extra-${esc(yr)}">
          ${others.map((o) => `
            <button type="button" class="tl-extra-item" data-open-event="${o.id}">
              <span class="et-name">${esc(o.name)}</span>
              ${typeBadge(o.event_type)}
            </button>`).join("")}
        </div>` : "";

      return `
        <article class="tl-card" data-tl-year="${esc(yr)}">
          <div class="tl-card-main" data-open-event="${ev.id}">
            <div class="tl-year-row">
              <span class="tl-year-pill">${esc(yr)}</span>
              <span class="tl-ed">${ev.edition_number ? `${ev.edition_number}ª Ed.` : "BR"}</span>
            </div>
            <div class="tl-logo-box">${logoInner}</div>
            <h3 class="tl-title">${esc(ev.name)}</h3>
            <div class="tl-meta">
              📅 ${esc(fmtDate(ev))}${approxTag}<br />
              📍 ${esc(loc)}
            </div>
            ${champ ? `<div class="tl-champ" title="Campeão 1A"><strong>1º 1A:</strong> ${esc(champ)}</div>` : ""}
          </div>
          ${extraHtml}
        </article>`;
    }).join("");

    // Fallback limpo caso alguma imagem falhe ao carregar
    track.querySelectorAll("img[data-fallback-year]").forEach((img) => {
      img.addEventListener("error", () => {
        const y = img.dataset.fallbackYear;
        const box = img.parentElement;
        if (box) box.innerHTML = `<div class="tl-logo-fallback">${esc(y)}<span>Brasileiro</span></div>`;
      });
    });

    // Toggle dropdown de eventos extras do ano
    track.querySelectorAll(".tl-extra-toggle").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const list = document.getElementById(`tl-extra-${btn.dataset.toggleYear}`);
        const hidden = list.classList.toggle("hidden");
        btn.querySelector(".chev").textContent = hidden ? "▾" : "▴";
      });
    });

    // Setas e saltos de era
    document.getElementById("tl-prev").addEventListener("click", () => track.scrollBy({ left: -520, behavior: "smooth" }));
    document.getElementById("tl-next").addEventListener("click", () => track.scrollBy({ left: 520, behavior: "smooth" }));
    document.querySelectorAll("[data-jump-year]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = track.querySelector(`[data-tl-year="${btn.dataset.jumpYear}"]`);
        if (target) target.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });
      });
    });
  }

  function computeAthleteStats() {
    const map = {};
    for (const a of DATA.athletes) {
      map[a.id] = {
        athlete: a,
        g: 0, s: 0, b: 0, starts: 0,
        brG: 0, brS: 0, brB: 0, brStarts: 0, brG1A: 0,
        otG: 0, otS: 0, otB: 0, otStarts: 0,
        vidCount: (ytByAthlete[a.id]?.length || 0) + (driveVidByAthlete[a.id]?.length || 0),
      };
    }
    for (const r of DATA.results) {
      if (r.athlete_id == null || !map[r.athlete_id]) continue;
      const div = divisionsById[r.event_division_id];
      const ev = div ? eventsById[div.event_id] : null;
      const isFinal = div?.round_type === "final";
      const br = isBrEvent(ev);
      const st = map[r.athlete_id];
      st.starts++;
      if (br) st.brStarts++; else st.otStarts++;
      if (isFinal) {
        if (r.rank === 1) {
          st.g++;
          if (br) { st.brG++; if (div.category_canonical === "1A") st.brG1A++; } else st.otG++;
        } else if (r.rank === 2) {
          st.s++;
          if (br) st.brS++; else st.otS++;
        } else if (r.rank === 3) {
          st.b++;
          if (br) st.brB++; else st.otB++;
        }
      }
    }
    return Object.values(map);
  }

  const athStatsAll = computeAthleteStats();

  function renderHighlights() {
    const topPodiums = [...athStatsAll].sort((a, b) => (b.g + b.s + b.b) - (a.g + a.s + a.b) || b.g - a.g)[0];

    let maxPartEv = null;
    let maxPartCnt = 0;
    for (const ev of DATA.events) {
      const cnt = (resultsByEvent[ev.id] || []).length;
      if (cnt > maxPartCnt) {
        maxPartCnt = cnt;
        maxPartEv = ev;
      }
    }

    const resWithVid = DATA.results.filter((r) => (ytByResult[r.id]?.length || 0) > 0 || (driveVidByResult[r.id]?.length || 0) > 0).length;
    const covPct = DATA.results.length ? Math.round((resWithVid / DATA.results.length) * 100) : 0;

    document.getElementById("highlights-grid").innerHTML = `
      <div class="hl-card hl-gold clickable" data-open-athlete="${topPodiums?.athlete.id || ""}">
        <span class="hl-label">Mais Pódios no Acervo</span>
        <span class="hl-value">${esc(topPodiums?.athlete.canonical_name || "—")}</span>
        <span class="hl-note">${topPodiums ? `${topPodiums.g + topPodiums.s + topPodiums.b} pódios (${topPodiums.g}× 1º · ${topPodiums.s}× 2º · ${topPodiums.b}× 3º)` : ""}</span>
      </div>
      <div class="hl-card clickable" data-open-event="${maxPartEv?.id || ""}">
        <span class="hl-label">Edição com Mais Registros</span>
        <span class="hl-value">${maxPartCnt} resultados</span>
        <span class="hl-note">${esc(maxPartEv?.name || "—")}</span>
      </div>
      <div class="hl-card hl-blue">
        <span class="hl-label">Vídeos Catalogados</span>
        <span class="hl-value">${totalVideosCataloged}</span>
        <span class="hl-note">${DATA.meta?.total_videos_all ?? DATA.videos.length} YouTube · ${driveVidTotal} Acervo Drive</span>
      </div>
      <div class="hl-card hl-purple">
        <span class="hl-label">Cobertura de Vídeos</span>
        <span class="hl-value">${covPct}%</span>
        <span class="hl-note">${resWithVid} de ${DATA.results.length} resultados com vídeo vinculado</span>
      </div>`;
  }

  function renderEventsPerYearChart() {
    const groups = [
      { key: "nacional", label: "Brasileiro", color: "#22c57e" },
      { key: "regional", label: "Regional", color: "#58a9ff" },
      { key: "estadual", label: "Estadual", color: "#b794ff" },
      { key: "online", label: "Online", color: "#f6be4f" },
      { key: "outros", label: "Local / Int. / Promo", color: "#6e8299" },
    ];
    document.getElementById("events-year-legend").innerHTML = groups
      .map((g) => `<span class="leg-item"><span class="leg-swatch" style="background:${g.color}"></span>${esc(g.label)}</span>`)
      .join("");

    const byYear = {};
    for (let y = 2002; y <= 2026; y++) byYear[y] = { nacional: 0, regional: 0, estadual: 0, online: 0, outros: 0 };
    for (const ev of DATA.events) {
      if (!ev.year || ev.year < 2002 || ev.year > 2026) continue;
      const bucket = ["nacional", "regional", "estadual", "online"].includes(ev.event_type) ? ev.event_type : "outros";
      byYear[ev.year][bucket]++;
    }

    const years = Object.keys(byYear).map(Number);
    const maxTotal = Math.max(1, ...years.map((y) => Object.values(byYear[y]).reduce((a, b) => a + b, 0)));

    const W = 1040, H = 250;
    const pad = { top: 18, right: 16, bottom: 34, left: 32 };
    const cw = W - pad.left - pad.right;
    const ch = H - pad.top - pad.bottom;
    const step = cw / years.length;
    const barW = Math.max(14, step * 0.68);

    const gridLines = [];
    const yTicks = Math.min(maxTotal, 5);
    for (let i = 0; i <= yTicks; i++) {
      const val = Math.round((maxTotal / yTicks) * i);
      const yPos = pad.top + ch - (val / maxTotal) * ch;
      gridLines.push(
        `<line x1="${pad.left}" x2="${W - pad.right}" y1="${yPos}" y2="${yPos}" stroke="rgba(255,255,255,0.07)" />`,
        `<text x="${pad.left - 8}" y="${yPos + 4}" text-anchor="end" fill="#8fa2b8" font-size="11">${val}</text>`
      );
    }

    const bars = years.map((yr, idx) => {
      const cx = pad.left + idx * step + step / 2;
      const x = cx - barW / 2;
      let acc = 0;
      const segs = groups.map((g) => {
        const cnt = byYear[yr][g.key];
        if (!cnt) return "";
        const h = (cnt / maxTotal) * ch;
        const y = pad.top + ch - acc - h;
        acc += h;
        return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, h - 0.8).toFixed(1)}" rx="2" fill="${g.color}"><title>${yr} · ${g.label}: ${cnt}</title></rect>`;
      }).join("");
      const showLbl = years.length <= 26;
      const totalYr = Object.values(byYear[yr]).reduce((a, b) => a + b, 0);
      const totLbl = totalYr ? `<text x="${cx.toFixed(1)}" y="${(pad.top + ch - acc - 5).toFixed(1)}" text-anchor="middle" fill="#a8bad0" font-size="10">${totalYr}</text>` : "";
      const xLbl = showLbl ? `<text x="${cx.toFixed(1)}" y="${H - 12}" text-anchor="middle" fill="#8fa2b8" font-size="10.5">${String(yr).slice(2)}</text>` : "";
      return `${segs}${totLbl}${xLbl}`;
    }).join("");

    document.getElementById("chart-events-year").innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Eventos realizados por ano">
        ${gridLines.join("")}
        ${bars}
      </svg>`;
  }

  function renderTopChamps(mode = "all") {
    const field = mode === "1A" ? "brG1A" : "brG";
    const list = [...athStatsAll]
      .filter((x) => x[field] > 0)
      .sort((a, b) => b[field] - a[field] || b.brS - a.brS || a.athlete.canonical_name.localeCompare(b.athlete.canonical_name))
      .slice(0, 10);
    const maxV = Math.max(1, list[0]?.[field] || 1);

    document.getElementById("chart-top-champs").innerHTML = `<div class="bar-list">${
      list.map((x, i) => `
        <div class="bar-row" data-open-athlete="${x.athlete.id}">
          <span class="bar-rk">${i + 1}</span>
          <span class="bar-name" title="${esc(x.athlete.canonical_name)}">${esc(x.athlete.canonical_name)}</span>
          <span class="bar-track"><span class="bar-fill gold" style="display:block;width:${Math.round((x[field] / maxV) * 100)}%"></span></span>
          <span class="bar-val">${x[field]}×</span>
        </div>`).join("")
    }</div>`;
  }

  function renderTopStarts() {
    const list = [...athStatsAll]
      .filter((x) => x.starts > 0)
      .sort((a, b) => b.starts - a.starts || b.g - a.g)
      .slice(0, 10);
    const maxV = Math.max(1, list[0]?.starts || 1);

    document.getElementById("chart-top-starts").innerHTML = `<div class="bar-list">${
      list.map((x, i) => `
        <div class="bar-row" data-open-athlete="${x.athlete.id}">
          <span class="bar-rk">${i + 1}</span>
          <span class="bar-name" title="${esc(x.athlete.canonical_name)}">${esc(x.athlete.canonical_name)}</span>
          <span class="bar-track"><span class="bar-fill blue" style="display:block;width:${Math.round((x.starts / maxV) * 100)}%"></span></span>
          <span class="bar-val">${x.starts}</span>
        </div>`).join("")
    }</div>`;
  }

  function renderVideoCoverageByEra() {
    const eras = [
      { label: "2002–2008", min: 2002, max: 2008, note: "Era Mini-VHS / pré-YouTube" },
      { label: "2009–2014", min: 2009, max: 2014, note: "Consolidação no YouTube" },
      { label: "2015–2019", min: 2015, max: 2019, note: "Cobertura digital ampla" },
      { label: "2020–2026", min: 2020, max: 2026, note: "Era moderna & transmissões" },
    ];
    document.getElementById("chart-video-coverage").innerHTML = `<div class="cov-grid">${
      eras.map((er) => {
        let total = 0, withYt = 0, withDrv = 0, withAny = 0;
        for (const r of DATA.results) {
          const div = divisionsById[r.event_division_id];
          const ev = div ? eventsById[div.event_id] : null;
          if (!ev || !ev.year || ev.year < er.min || ev.year > er.max) continue;
          total++;
          const hy = (ytByResult[r.id]?.length || 0) > 0;
          const hd = (driveVidByResult[r.id]?.length || 0) > 0;
          if (hy) withYt++;
          if (hd) withDrv++;
          if (hy || hd) withAny++;
        }
        const pct = total ? Math.round((withAny / total) * 100) : 0;
        return `
          <div class="cov-card">
            <div class="cov-top">
              <span class="cov-era">${esc(er.label)}</span>
              <span class="cov-pct">${pct}%</span>
            </div>
            <div class="bar-track" style="height:10px"><span class="bar-fill" style="display:block;width:${pct}%"></span></div>
            <div class="cov-meta">${withAny}/${total} resultados · ${withYt} YT · ${withDrv} Drive<br/>${esc(er.note)}</div>
          </div>`;
      }).join("")
    }</div>`;
  }

  document.querySelectorAll("#champ-mode-toggle .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#champ-mode-toggle .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderTopChamps(btn.dataset.mode);
    });
  });

  // =========================================================================
  // ABA 2: ATLETAS
  // =========================================================================
  function renderAthletes() {
    const q = norm(document.getElementById("ath-search").value);
    const sort = document.getElementById("ath-sort").value;
    const onlyBr = document.getElementById("ath-only-br").checked;

    let list = athStatsAll.filter((x) => {
      if (onlyBr && x.brStarts === 0) return false;
      if (q) {
        const aliases = (aliasesByAthlete[x.athlete.id] || []).map((al) => al.alias_raw).join(" ");
        const hay = norm(`${x.athlete.canonical_name} ${x.athlete.nickname || ""} ${aliases} ${x.athlete.city || ""}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sort === "wins") return b.g - a.g || b.s - a.s || b.b - a.b || b.starts - a.starts;
      if (sort === "podiums") return (b.g + b.s + b.b) - (a.g + a.s + a.b) || b.g - a.g;
      if (sort === "starts") return b.starts - a.starts || b.g - a.g;
      return a.athlete.canonical_name.localeCompare(b.athlete.canonical_name, "pt-BR");
    });

    document.getElementById("ath-count").textContent = `Exibindo ${Math.min(list.length, 250)} de ${list.length} atletas.`;
    document.getElementById("athletes-tbody").innerHTML = list.slice(0, 250).map((x) => {
      const a = x.athlete;
      const aliases = [...new Set((aliasesByAthlete[a.id] || []).map((al) => al.alias_raw).filter((n) => norm(n) !== norm(a.canonical_name)))];
      const loc = [a.city ? (a.state_uf ? `${a.city}/${a.state_uf}` : a.city) : null, a.country && a.country !== "Brazil" ? a.country : null].filter(Boolean).join(" · ") || "—";
      return `
        <tr class="clickable" data-open-athlete="${a.id}">
          <td><strong>${esc(a.canonical_name)}</strong></td>
          <td style="color:var(--muted);font-size:12.2px">${esc(aliases.join(", ") || "—")}</td>
          <td style="color:var(--muted);font-size:12.2px">${esc(loc)}</td>
          <td class="num">${x.g || "—"}</td>
          <td class="num">${x.s || "—"}</td>
          <td class="num">${x.b || "—"}</td>
          <td class="num">${x.starts}</td>
          <td class="num">${x.vidCount ? `<span class="badge red">▶ ${x.vidCount}</span>` : "—"}</td>
        </tr>`;
    }).join("");
  }

  ["ath-search", "ath-sort", "ath-only-br"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderAthletes);
    document.getElementById(id).addEventListener("change", renderAthletes);
  });

  // Gráfico SVG de evolução de colocações do atleta (1º lugar no TOPO)
  function buildAthleteChartSvg(items, isAllCats = false) {
    const rawPts = items
      .filter((x) => x.div?.round_type === "final" && x.ev?.year && x.r.rank != null && x.r.rank > 0)
      .sort((a, b) => a.ev.year - b.ev.year || (a.ev.start_date || "").localeCompare(b.ev.start_date || ""));

    let pts;
    if (isAllCats) {
      // Em "Todas", agrupa por ano usando a melhor colocação para evitar linhas verticais cruzadas
      const byYr = {};
      for (const p of rawPts) {
        const y = p.ev.year;
        if (!byYr[y]) byYr[y] = { year: y, best: p, all: [p] };
        else {
          byYr[y].all.push(p);
          if (p.r.rank < byYr[y].best.r.rank) byYr[y].best = p;
        }
      }
      pts = Object.values(byYr)
        .sort((a, b) => a.year - b.year)
        .map((g) => ({
          ...g.best,
          _tip: `${g.year} (melhor: ${g.best.r.rank}º) — ` + g.all.map((x) => `${x.div.category_canonical}: ${x.r.rank}º`).join(" · "),
        }));
    } else {
      pts = rawPts.map((p) => ({
        ...p,
        _tip: `${p.ev.year} · ${p.ev.name} (${p.div.category_canonical}): ${p.r.rank}º lugar`,
      }));
    }

    if (pts.length < 2) {
      return `<p class="ev-meta" style="margin:4px 0">São necessárias pelo menos 2 finais com colocação registrada para traçar o gráfico de evolução.</p>`;
    }

    const W = 780, H = 205;
    const pad = { top: 20, right: 24, bottom: 30, left: 42 };
    const cw = W - pad.left - pad.right;
    const ch = H - pad.top - pad.bottom;

    const minY = Math.min(...pts.map((p) => p.ev.year));
    const maxY = Math.max(...pts.map((p) => p.ev.year));
    const spanY = Math.max(1, maxY - minY);
    const maxRank = Math.max(5, ...pts.map((p) => p.r.rank));

    const xOf = (p, idx) => {
      if (minY === maxY) return pad.left + (idx / Math.max(1, pts.length - 1)) * cw;
      return pad.left + ((p.ev.year - minY) / spanY) * cw;
    };
    // 1º lugar no TOPO (pad.top)
    const yOf = (rank) => pad.top + ((rank - 1) / Math.max(1, maxRank - 1)) * ch;

    const tickVals = [...new Set([1, 2, 3, Math.ceil(maxRank / 2), maxRank])].sort((a, b) => a - b);
    const grid = tickVals.map((rk) => {
      const y = yOf(rk);
      return `<line x1="${pad.left}" x2="${W - pad.right}" y1="${y}" y2="${y}" stroke="rgba(255,255,255,0.07)" />
              <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" fill="#8fa2b8" font-size="11">${rk}º</text>`;
    }).join("");

    const pathD = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${xOf(p, i).toFixed(1)} ${yOf(p.r.rank).toFixed(1)}`).join(" ");
    const dots = pts.map((p, i) => {
      const cx = xOf(p, i);
      const cy = yOf(p.r.rank);
      const col = p.r.rank === 1 ? "#f6be4f" : p.r.rank === 2 ? "#dce7f3" : p.r.rank === 3 ? "#f1a866" : "#22c57e";
      const r = p.r.rank <= 3 ? 5.2 : 4;
      return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${col}" stroke="#0a1017" stroke-width="1.5"><title>${esc(p._tip)}</title></circle>`;
    }).join("");

    const yearsUsed = [...new Set(pts.map((p) => p.ev.year))];
    const xLabelsArr = [];
    let lastX = -999;
    for (let i = 0; i < yearsUsed.length; i++) {
      const yr = yearsUsed[i];
      const cx = minY === maxY ? pad.left + cw / 2 : pad.left + ((yr - minY) / spanY) * cw;
      const isLast = i === yearsUsed.length - 1;
      if (cx - lastX >= 42 || isLast) {
        if (isLast && xLabelsArr.length && cx - lastX < 40) xLabelsArr.pop();
        xLabelsArr.push(`<text x="${cx.toFixed(1)}" y="${H - 10}" text-anchor="middle" fill="#8fa2b8" font-size="11">${yr}</text>`);
        lastX = cx;
      }
    }
    const xLabels = xLabelsArr.join("");

    return `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolução das colocações ao longo dos anos">
        ${grid}
        <path d="${pathD}" fill="none" stroke="#22c57e" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" opacity="0.9" />
        ${dots}
        ${xLabels}
      </svg>`;
  }

  window.openAthleteModal = (athId) => {
    const a = athletesById[athId];
    if (!a) return;
    const aliases = [...new Set((aliasesByAthlete[athId] || []).map((x) => x.alias_raw).filter((x) => norm(x) !== norm(a.canonical_name)))];
    const res = (resultsByAthlete[athId] || []).map((r) => {
      const div = divisionsById[r.event_division_id];
      const ev = div ? eventsById[div.event_id] : null;
      return { r, div, ev };
    }).sort((x, y) => (y.ev?.year || 0) - (x.ev?.year || 0));

    const brRes = res.filter((x) => isBrEvent(x.ev));
    const otRes = res.filter((x) => !isBrEvent(x.ev));
    const countMedals = (arr) => {
      const fin = arr.filter((x) => x.div?.round_type === "final");
      return {
        g: fin.filter((x) => x.r.rank === 1).length,
        s: fin.filter((x) => x.r.rank === 2).length,
        b: fin.filter((x) => x.r.rank === 3).length,
        total: arr.length,
      };
    };
    const mBr = countMedals(brRes);
    const mOt = countMedals(otRes);

    const photoHtml = a.photo_path
      ? `<img class="ath-avatar" src="${esc(a.photo_path)}" alt="${esc(a.canonical_name)}" />`
      : "";
    const bioHtml = a.bio ? `<p class="ath-bio">${esc(a.bio)}</p>` : "";
    const cityTxt = a.city ? `${a.city}${a.state_uf ? `/${a.state_uf}` : ""}` : "";
    const cityBadge = cityTxt
      ? `<span class="badge muted">📍 ${esc(cityTxt)}${pencilBtn("Atleta", a.canonical_name, "Cidade", "Sugerir correção na cidade")}</span>`
      : `<span class="badge gold">📍 Cidade não informada${pencilBtn("Atleta", a.canonical_name, "Cidade", "Sugerir cidade do atleta")}</span>`;

    document.getElementById("am-header").innerHTML = `
      <div class="ath-profile-head">
        ${photoHtml}
        <div style="min-width:0;flex:1">
          <h2>${esc(a.canonical_name)}${pencilBtn("Atleta", a.canonical_name, "Nome / Alias", "Sugerir correção no nome ou alias")}</h2>
          <div class="badge-row" style="margin-top:8px">
            ${cityBadge}
            ${a.country && a.country !== "Brazil" ? `<span class="badge muted">🌎 ${esc(a.country)}</span>` : ""}
          </div>
          ${aliases.length ? `<div class="ev-meta" style="margin-top:6px">Aliases unificados: <strong>${esc(aliases.join(", "))}</strong></div>` : ""}
          ${bioHtml}
        </div>
      </div>`;

    const cats = [...new Set(res.filter((x) => x.div?.round_type === "final").map((x) => x.div.category_canonical))].sort();
    const catBtns = [`<button class="seg-btn active" data-ath-cat="all">Todas</button>`]
      .concat(cats.map((c) => `<button class="seg-btn" data-ath-cat="${esc(c)}">${esc(c)}</button>`))
      .join("");

    document.getElementById("am-body").innerHTML = `
      <div class="ath-split-stats">
        <div class="ath-stat-panel br-panel">
          <h4>🇧🇷 Campeonatos Brasileiros</h4>
          <div class="medal-strip">
            <div class="m-cell"><div class="m-num" style="color:var(--gold)">${mBr.g}</div><div class="m-lbl">1º lugar</div></div>
            <div class="m-cell"><div class="m-num" style="color:#dce7f3">${mBr.s}</div><div class="m-lbl">2º lugar</div></div>
            <div class="m-cell"><div class="m-num" style="color:#f1a866">${mBr.b}</div><div class="m-lbl">3º lugar</div></div>
            <div class="m-cell"><div class="m-num">${mBr.total}</div><div class="m-lbl">Partic.</div></div>
          </div>
        </div>
        <div class="ath-stat-panel other-panel">
          <h4>🌎 Outros Campeonatos (Regionais, Estaduais, Online...)</h4>
          <div class="medal-strip">
            <div class="m-cell"><div class="m-num" style="color:var(--gold)">${mOt.g}</div><div class="m-lbl">1º lugar</div></div>
            <div class="m-cell"><div class="m-num" style="color:#dce7f3">${mOt.s}</div><div class="m-lbl">2º lugar</div></div>
            <div class="m-cell"><div class="m-num" style="color:#f1a866">${mOt.b}</div><div class="m-lbl">3º lugar</div></div>
            <div class="m-cell"><div class="m-num">${mOt.total}</div><div class="m-lbl">Partic.</div></div>
          </div>
        </div>
      </div>

      <div class="ath-chart-box">
        <div class="ath-chart-head">
          <h4>Evolução de Colocações nas Finais (1º no topo)</h4>
          <div class="segmented" id="ath-cat-toggle">${catBtns}</div>
        </div>
        <div id="ath-chart-container">${buildAthleteChartSvg(res, true)}</div>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>Ano</th><th>Evento</th><th>Categoria</th><th>#</th><th class="num">Final</th><th>Vídeos</th></tr>
          </thead>
          <tbody>
            ${res.map(({ r, div, ev }) => {
              const yts = ytByResult[r.id] || [];
              const drvs = driveVidByResult[r.id] || [];
              const rkCls = r.rank === 1 ? "rank-1" : r.rank === 2 ? "rank-2" : r.rank === 3 ? "rank-3" : "";
              const vids = [
                ...yts.map((v) => `<button class="link-btn yt" data-yt-id="${esc(v.youtube_id)}" data-yt-title="${esc(v.title || a.canonical_name)}" data-yt-url="${esc(v.url)}">▶ YT</button>`),
                ...drvs.map((m) => `<a class="vid-btn drive" href="${esc(m.url)}" target="_blank" rel="noopener">💾 Drive</a>`),
              ].join("") || `<span style="color:var(--muted)">—</span>`;
              return `
                <tr>
                  <td>${ev?.year ?? "—"}</td>
                  <td><button class="link-btn ath" data-open-event="${ev?.id}" data-open-div="${div?.id}" data-close-first="athlete-modal">${esc(ev?.name || "—")}</button></td>
                  <td>${esc(div?.category_canonical || "")} ${div?.round_type !== "final" ? `<span style="color:var(--muted)">(${esc(div?.round_type)})</span>` : ""}</td>
                  <td><span class="rank-pill ${rkCls}">${r.rank ?? "—"}</span></td>
                  <td class="num">${r.score_final != null ? Number(r.score_final).toFixed(2) : "—"}</td>
                  <td>${vids}</td>
                </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>`;

    document.querySelectorAll("#ath-cat-toggle .seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#ath-cat-toggle .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        const cat = btn.dataset.athCat;
        const filtered = cat === "all" ? res : res.filter((x) => x.div?.category_canonical === cat);
        document.getElementById("ath-chart-container").innerHTML = buildAthleteChartSvg(filtered, cat === "all");
      });
    });

    document.getElementById("athlete-modal").classList.remove("hidden");
  };

  // =========================================================================
  // ABA 3: EVENTOS
  // =========================================================================
  function getPodiumSummary(evId) {
    const divs = divsByEvent[evId] || [];
    const mainDiv =
      divs.find((d) => d.category_canonical === "1A" && d.round_type === "final") ||
      divs.find((d) => d.category_canonical === "1A_PRO") ||
      divs.find((d) => d.round_type === "final") ||
      divs[0];
    if (!mainDiv) return "";
    const top3 = (resultsByDiv[mainDiv.id] || []).filter((r) => r.rank && r.rank <= 3);
    if (!top3.length) return "";
    const names = top3.map((r) => {
      const a = athletesById[r.athlete_id];
      const n = a ? a.canonical_name : r.athlete_name_raw;
      return `<strong>${r.rank}º</strong> ${esc(n)}`;
    }).join(" · ");
    return `<div class="ev-podium"><span style="color:var(--muted)">${esc(mainDiv.category_canonical)}:</span> ${names}</div>`;
  }

  function renderEvents() {
    const q = norm(document.getElementById("ev-search").value);
    const t = document.getElementById("ev-type").value;
    const s = document.getElementById("ev-series").value;
    const sort = document.getElementById("ev-sort").value;

    let list = DATA.events.filter((ev) => {
      if (t !== "all" && ev.event_type !== t) return false;
      if (s !== "all" && ev.series !== s) return false;
      if (q) {
        const hay = norm(`${ev.name} ${ev.year} ${ev.series} ${ev.venue || ""} ${ev.city || ""} ${ev.state_uf || ""} ${getPodiumSummary(ev.id)}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const ya = a.year || 0;
      const yb = b.year || 0;
      if (ya !== yb) return sort === "year_desc" ? yb - ya : ya - yb;
      const da = a.start_date || "";
      const db = b.start_date || "";
      return sort === "year_desc" ? db.localeCompare(da) : da.localeCompare(db);
    });

    document.getElementById("ev-count").textContent = `Exibindo ${list.length} de ${DATA.events.length} eventos.`;
    document.getElementById("events-list").innerHTML = list.map((ev) => {
      const loc = [ev.venue, ev.city ? (ev.state_uf ? `${ev.city}/${ev.state_uf}` : ev.city) : null].filter(Boolean).join(" — ") || (ev.is_online ? "Online" : "Local não informado");
      const divs = divsByEvent[ev.id] || [];
      const resCount = divs.reduce((acc, d) => acc + (resultsByDiv[d.id]?.length || 0), 0);
      const ytCnt = (ytByEvent[ev.id] || []).length;
      const drvCnt = (driveVidByEvent[ev.id] || []).length;
      const srcCnt = (sourcesByEvent[ev.id] || []).length;
      const statusBadge = ev.status !== "confirmed" ? `<span class="badge red">${esc(ev.status)}</span>` : "";

      return `
        <article class="event-card" data-open-event="${ev.id}">
          <div class="ev-top">
            <h3 class="ev-title">${esc(ev.name)}</h3>
            <span class="ev-year">${esc(fmtDate(ev))}</span>
          </div>
          <div class="badge-row">
            ${typeBadge(ev.event_type)}
            ${precBadge(ev.date_precision)}
            ${statusBadge}
          </div>
          <div class="ev-meta">📍 ${esc(loc)}</div>
          ${getPodiumSummary(ev.id)}
          <div class="ev-foot">
            <span>${divs.length} div.</span>
            <span>${resCount} result.</span>
            ${ytCnt ? `<span style="color:#ff99a3">▶ ${ytCnt} YT</span>` : ""}
            ${drvCnt ? `<span style="color:#8cc4ff">💾 ${drvCnt} Drive</span>` : ""}
            <span>🔗 ${srcCnt} fontes</span>
          </div>
        </article>`;
    }).join("");
  }

  ["ev-search", "ev-type", "ev-series", "ev-sort"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderEvents);
    document.getElementById(id).addEventListener("change", renderEvents);
  });

  // --- MODAL DE EVENTO ---
  window.openEventModal = (evId, focusDivId = null) => {
    const ev = eventsById[evId];
    if (!ev) return;
    const loc = [ev.venue, ev.address, ev.city ? (ev.state_uf ? `${ev.city}/${ev.state_uf}` : ev.city) : null].filter(Boolean).join(" · ") || (ev.is_online ? "Online" : "Local não informado");
    const descHtml = ev.description ? `<div class="ev-description">${esc(ev.description)}</div>` : "";
    const judges = parseJudges(ev.judges);
    const extraVideos = parseExtraVideos(ev.extra_videos);
    const hasPhotos = !!ev.photos_url;

    document.getElementById("em-header").innerHTML = `
      <div>
        <h2>${esc(ev.name)}${pencilBtn("Evento", ev.name, "Dados gerais", "Sugerir correção neste campeonato")}</h2>
        <div class="badge-row" style="margin-top:8px">
          ${typeBadge(ev.event_type)}
          ${precBadge(ev.date_precision)}
          <span class="badge muted">📅 ${esc(fmtDate(ev))}${ev.end_date ? ` – ${esc(ev.end_date.split("-").reverse().join("/"))}` : ""}${pencilBtn("Evento", ev.name, "Data", "Sugerir correção na data")}</span>
        </div>
        <div class="ev-meta" style="margin-top:7px">📍 ${esc(loc)}${pencilBtn("Evento", ev.name, "Local / Cidade", "Sugerir correção no local ou cidade")}</div>
        ${descHtml}
      </div>`;

    const extraBlocks = [];
    if (hasPhotos) {
      extraBlocks.push(`
        <div class="ev-extra-box">
          <h4><span>📸 Álbum de Fotos</span>${pencilBtn("Evento", ev.name, "Link de fotos", "Sugerir correção no álbum de fotos")}</h4>
          <a class="vid-btn photo" href="${esc(ev.photos_url)}" target="_blank" rel="noopener">Abrir álbum de fotos ↗</a>
        </div>`);
    }
    if (judges.length) {
      extraBlocks.push(`
        <div class="ev-extra-box">
          <h4><span>🧑‍⚖️ Juízes (${judges.length})</span>${pencilBtn("Evento", ev.name, "Juízes", "Sugerir correção na banca de juízes")}</h4>
          <div class="judge-chips">${judges.map((j) => `<span class="sub-chip">${esc(j)}</span>`).join("")}</div>
        </div>`);
    }
    if (extraVideos.length) {
      extraBlocks.push(`
        <div class="ev-extra-box">
          <h4><span>🎞️ Vídeos Extras &amp; Bastidores</span>${pencilBtn("Evento", ev.name, "Vídeos extras", "Sugerir vídeo extra")}</h4>
          <div>${extraVideos.map((v) => `<a class="vid-btn yt" href="${esc(v.url)}" target="_blank" rel="noopener">▶ ${esc(v.title)}</a>`).join("")}</div>
        </div>`);
    }
    const extrasHtml = extraBlocks.length
      ? `<div class="ev-extras-grid">${extraBlocks.join("")}</div>`
      : `<div class="badge-row" style="margin-bottom:12px">
           <span class="ev-meta">Tem fotos, lista de juízes ou vídeos de bastidores?</span>
           ${pencilBtn("Evento", ev.name, "Fotos / Juízes / Vídeos extras", "Enviar fotos, juízes ou vídeos extras")}
         </div>`;

    const divs = divsByEvent[evId] || [];
    const activeDivId = focusDivId || (divs.find((d) => d.category_canonical === "1A" && d.round_type === "final") || divs[0])?.id;

    const renderBody = (selDivId) => {
      const divTabs = divs.map((d) => `
        <button class="div-tab ${d.id === selDivId ? "active" : ""}" data-div-id="${d.id}">
          ${esc(d.category_canonical)} ${d.round_type !== "final" ? `(${esc(d.round_type)})` : ""} · ${(resultsByDiv[d.id] || []).length}
        </button>`).join("");

      const rows = resultsByDiv[selDivId] || [];
      const tableHtml = rows.length ? `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Atleta</th>
                <th class="num">Técnica</th>
                <th class="num">Eval</th>
                <th class="num">Pen.</th>
                <th class="num">Final</th>
                <th>Vídeos</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map((r) => {
                const ath = athletesById[r.athlete_id];
                const athName = ath ? ath.canonical_name : r.athlete_name_raw;
                const rkCls = r.rank === 1 ? "rank-1" : r.rank === 2 ? "rank-2" : r.rank === 3 ? "rank-3" : "";
                const yts = (ytByResult[r.id] || []).sort((a, b) => (b.match_confidence || 0) - (a.match_confidence || 0));
                const drvs = driveVidByResult[r.id] || [];
                const clicks = clicksByResult[r.id] || [];
                const hasSubs = !!r.subscores_json || clicks.length > 0 || !!r.yoyo_used;

                const vidBtns = [
                  ...yts.slice(0, 2).map((v) =>
                    `<button class="link-btn yt" data-yt-id="${esc(v.youtube_id)}" data-yt-title="${esc(v.title || athName)}" data-yt-url="${esc(v.url)}">▶ YouTube</button>`
                  ),
                  ...drvs.slice(0, 2).map((m) =>
                    `<a class="vid-btn drive" href="${esc(m.url)}" target="_blank" rel="noopener">💾 Assistir (Drive)</a>`
                  ),
                ].join("") || `<span style="color:var(--muted);font-size:12px">—</span>`;

                let detailHtml = "";
                if (hasSubs) {
                  let chips = "";
                  if (r.yoyo_used) chips += `<span class="sub-chip">🪀 ${esc(r.yoyo_used)}</span>`;
                  if (r.subscores_json) {
                    try {
                      const obj = JSON.parse(r.subscores_json);
                      chips += Object.entries(obj).map(([k, val]) => `<span class="sub-chip">${esc(k)}: <strong>${esc(val)}</strong></span>`).join("");
                    } catch {}
                  }
                  let clickTbl = "";
                  if (clicks.length) {
                    clickTbl = `<table class="data-table" style="margin-top:6px;font-size:12px">
                      <thead><tr><th>Jurado</th><th class="num">+</th><th class="num">−</th><th class="num">Total</th><th class="num">Téc. Norm</th><th class="num">Final Norm</th></tr></thead>
                      <tbody>${clicks.map((c) => `<tr><td>${esc(c.judge_name)}</td><td class="num">${c.clicks_plus ?? "—"}</td><td class="num">${c.clicks_minus ?? "—"}</td><td class="num">${c.clicks_total ?? "—"}</td><td class="num">${c.tech_norm != null ? Number(c.tech_norm).toFixed(2) : "—"}</td><td class="num">${c.final_norm != null ? Number(c.final_norm).toFixed(2) : "—"}</td></tr>`).join("")}</tbody>
                    </table>`;
                  }
                  detailHtml = `<tr class="details-row hidden" id="det-${r.id}"><td colspan="7"><div class="subscore-grid">${chips}</div>${clickTbl}</td></tr>`;
                }

                return `
                  <tr>
                    <td><span class="rank-pill ${rkCls}">${r.rank ?? "—"}</span></td>
                    <td>
                      ${ath ? `<button class="link-btn ath" data-open-athlete="${ath.id}">${esc(athName)}</button>` : esc(athName)}
                      ${hasSubs ? `<button class="link-btn sub" data-toggle-det="det-${r.id}">detalhes ▾</button>` : ""}
                    </td>
                    <td class="num">${r.score_tech != null ? Number(r.score_tech).toFixed(2) : "—"}</td>
                    <td class="num">${r.score_eval_total != null ? Number(r.score_eval_total).toFixed(2) : "—"}</td>
                    <td class="num">${r.score_penalties != null ? Number(r.score_penalties).toFixed(2) : "—"}</td>
                    <td class="num"><strong>${r.score_final != null ? Number(r.score_final).toFixed(2) : "—"}</strong></td>
                    <td>${vidBtns}</td>
                  </tr>
                  ${detailHtml}`;
              }).join("")}
            </tbody>
          </table>
        </div>` : `<p class="ev-meta">Nenhum resultado tabulado nesta divisão.</p>`;

      const evDriveLoose = (driveVidByEvent[evId] || []).filter((m) => m.result_id == null);
      const evYtLoose = (ytByEvent[evId] || []).filter((v) => v.result_id == null);
      const looseHtml = (evDriveLoose.length || evYtLoose.length) ? `
        <div class="section-block">
          <h3>Outros vídeos do evento (sem atleta individual vinculado)</h3>
          <div class="source-list">
            ${evYtLoose.slice(0, 12).map((v) => `<button class="link-btn yt" data-yt-id="${esc(v.youtube_id)}" data-yt-title="${esc(v.title)}" data-yt-url="${esc(v.url)}">▶ ${esc(v.title.slice(0, 48))}</button>`).join("")}
            ${evDriveLoose.slice(0, 12).map((m) => `<a class="vid-btn drive" href="${esc(m.url)}" target="_blank" rel="noopener">💾 ${esc((m.filename || m.title).slice(0, 48))}</a>`).join("")}
          </div>
        </div>` : "";

      const srcs = sourcesByEvent[evId] || [];
      const srcHtml = srcs.length ? `
        <div class="section-block">
          <h3>Fontes registradas (${srcs.length})</h3>
          <div class="source-list">
            ${srcs.map((s) => s.url
              ? `<a class="vid-btn" href="${esc(s.url)}" target="_blank" rel="noopener">🔗 ${esc(s.title.slice(0, 48))}</a>`
              : `<span class="badge muted">${esc(s.source_type)}: ${esc(s.title.slice(0, 42))}</span>`
            ).join("")}
          </div>
        </div>` : "";

      const body = document.getElementById("em-body");
      body.innerHTML = `${extrasHtml}<div class="div-tabs">${divTabs}</div>${tableHtml}${looseHtml}${srcHtml}`;
      body.querySelectorAll(".div-tab").forEach((btn) => {
        btn.addEventListener("click", () => renderBody(Number(btn.dataset.divId)));
      });
      body.querySelectorAll("[data-toggle-det]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const row = document.getElementById(btn.dataset.toggleDet);
          if (row) row.classList.toggle("hidden");
        });
      });
    };

    renderBody(activeDivId);
    document.getElementById("event-modal").classList.remove("hidden");
  };

  // =========================================================================
  // ABA 4: LACUNAS & CURADORIA (REFORMULADA)
  // =========================================================================
  function renderGaps() {
    const brOpen = DATA.events
      .filter((e) => e.series === "brasileiro" && (e.date_precision !== "exact" || !e.venue))
      .sort((a, b) => (a.year || 0) - (b.year || 0));

    const regOpen = DATA.events
      .filter((e) => ["regional", "estadual", "local"].includes(e.event_type) && e.status === "confirmed" && (e.date_precision !== "exact" || !e.city))
      .sort((a, b) => (a.year || 0) - (b.year || 0));

    const ytRev = DATA.videos
      .filter((v) => v.result_id != null && (v.match_confidence ?? 0) < 85)
      .sort((a, b) => (a.match_confidence || 0) - (b.match_confidence || 0));

    const missingBadges = (ev) => {
      const b = [];
      if (!ev.city) b.push(`<span class="badge red">Falta cidade</span>`);
      if (!ev.venue) b.push(`<span class="badge gold">Falta local</span>`);
      if (ev.date_precision === "unknown") b.push(`<span class="badge red">Sem data</span>`);
      else if (ev.date_precision === "year") b.push(`<span class="badge gold">Só o ano</span>`);
      else if (ev.date_precision === "month") b.push(`<span class="badge gold">Só mês/ano</span>`);
      else if (ev.date_precision === "approximate") b.push(`<span class="badge gold">Falta dia exato</span>`);
      else if (ev.date_precision === "derived") b.push(`<span class="badge blue">Data derivada</span>`);
      return b.join(" ");
    };

    document.getElementById("gaps-content").innerHTML = `
      <div class="gaps-summary-row">
        <div class="hl-card hl-gold">
          <span class="hl-label">Prioridade 1 · Brasileiros</span>
          <span class="hl-value">${brOpen.length} / 25</span>
          <span class="hl-note">Aguardando confirmação do dia exato (todos já têm local e cidade!)</span>
        </div>
        <div class="hl-card hl-blue">
          <span class="hl-label">Prioridade 2 · Regionais &amp; Locais</span>
          <span class="hl-value">${regOpen.length}</span>
          <span class="hl-note">Eventos com cidade ou data incompleta</span>
        </div>
        <div class="hl-card hl-purple">
          <span class="hl-label">Prioridade 3 · Vídeos em Revisão</span>
          <span class="hl-value">${ytRev.length}</span>
          <span class="hl-note">Vídeos vinculados com confiança abaixo de 85%</span>
        </div>
      </div>

      <section class="gap-section">
        <div class="gap-section-head">
          <div>
            <h3>1. Datas faltantes ou aproximadas nos Brasileiros (${brOpen.length})</h3>
            <p>As datas de 2002–2004 foram estimadas pelas fotos originais do arquivo. Sabe o dia exato de algum deles? Clique no lápis!</p>
          </div>
          <span class="badge gold">Prioridade alta</span>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Ano</th><th>Campeonato</th><th>Data atual</th><th>Local</th><th>Pendência</th><th class="num">Corrigir</th></tr></thead>
            <tbody>
              ${brOpen.map((e) => `
                <tr>
                  <td><strong>${e.year ?? "—"}</strong></td>
                  <td><button class="link-btn ath" data-open-event="${e.id}">${esc(e.name)}</button></td>
                  <td>${esc(fmtDate(e))}</td>
                  <td style="color:var(--muted)">${esc(e.venue || "Não informado")}</td>
                  <td><div class="badge-row">${missingBadges(e)}</div></td>
                  <td class="num">${pencilBtn("Lacuna Brasileiro", e.name, "Data exata", `Sugerir data exata do ${e.name}`)}</td>
                </tr>`).join("") || `<tr><td colspan="6" style="color:var(--muted)">Nenhuma pendência nos Brasileiros!</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>

      <section class="gap-section">
        <div class="gap-section-head">
          <div>
            <h3>2. Cidades e datas faltantes em Regionais, Estaduais e Locais (${regOpen.length})</h3>
            <p>Lista de eventos regionais, estaduais e locais que ainda precisam de cidade, local ou data exata.</p>
          </div>
          <span class="badge blue">Prioridade média</span>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Ano</th><th>Evento</th><th>Tipo</th><th>Data atual</th><th>Cidade atual</th><th>O que falta</th><th class="num">Corrigir</th></tr></thead>
            <tbody>
              ${regOpen.map((e) => `
                <tr>
                  <td>${e.year ?? "—"}</td>
                  <td><button class="link-btn ath" data-open-event="${e.id}">${esc(e.name)}</button></td>
                  <td>${typeBadge(e.event_type)}</td>
                  <td>${esc(fmtDate(e))}</td>
                  <td>${e.city ? esc(e.state_uf ? `${e.city}/${e.state_uf}` : e.city) : `<span class="badge red">ausente</span>`}</td>
                  <td><div class="badge-row">${missingBadges(e)}</div></td>
                  <td class="num">${pencilBtn("Lacuna Regional", e.name, "Data / Cidade", `Sugerir correção para ${e.name}`)}</td>
                </tr>`).join("") || `<tr><td colspan="7" style="color:var(--muted)">Nenhuma pendência em regionais!</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>

      <section class="gap-section">
        <div class="gap-section-head">
          <div>
            <h3>3. Vídeos em revisão — confiança abaixo de 85% (${ytRev.length})</h3>
            <p>Esses vídeos foram associados automaticamente, mas precisam de um olhar rápido para confirmar se atleta e evento estão certos.</p>
          </div>
          <span class="badge purple">Prioridade baixa</span>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Vídeo</th><th>Evento vinculado</th><th>Atleta vinculado</th><th class="num">Confiança</th><th class="num">Revisar</th></tr></thead>
            <tbody>
              ${ytRev.map((v) => {
                const ev = eventsById[v.event_id];
                const ath = athletesById[v.athlete_id];
                const pct = Math.round(v.match_confidence || 0);
                return `
                  <tr>
                    <td><button class="link-btn yt" data-yt-id="${esc(v.youtube_id)}" data-yt-title="${esc(v.title || "")}" data-yt-url="${esc(v.url)}">▶ ${esc((v.title || "").slice(0, 62))}</button></td>
                    <td>${ev ? `<button class="link-btn ath" data-open-event="${ev.id}">${esc(ev.name)}</button>` : "—"}</td>
                    <td>${ath ? `<button class="link-btn ath" data-open-athlete="${ath.id}">${esc(ath.canonical_name)}</button>` : "—"}</td>
                    <td class="num"><span class="badge ${pct >= 70 ? "gold" : "red"}">${pct}%</span></td>
                    <td class="num">${pencilBtn("Revisão de vídeo", v.title || v.youtube_id, "Vínculo evento/atleta", "Sugerir correção neste vídeo")}</td>
                  </tr>`;
              }).join("") || `<tr><td colspan="5" style="color:var(--muted)">Nenhum vídeo em revisão!</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>`;
  }

  // Render inicial
  renderTimeline();
  renderHighlights();
  renderEventsPerYearChart();
  renderTopChamps("all");
  renderTopStarts();
  renderVideoCoverageByEra();
  renderAthletes();
  renderEvents();
  renderGaps();
})();
