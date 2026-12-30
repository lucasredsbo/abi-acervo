(() => {
  // =========================================================================
  // CONFIGURAÇÃO DO FORMULÁRIO DE SUGESTÃO DE CORREÇÃO (GOOGLE FORMS)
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

  const CAT_LABELS = {
    ONLINE_1A: "1A (Online)",
    ONLINE_1A_PRO: "1A Pro (Online)",
    ONLINE_1A_AMADOR: "1A Amador (Online)",
    ONLINE_1A_AMADOR_INT: "1A Amador Int. (Online)",
    ONLINE_OPEN: "Open (Online)",
    ONLINE_OPEN_AMADOR: "Open Amador (Online)",
    ONLINE_OPEN_PRO: "Open / X-Div Pro (Online)",
    ONLINE_EIXO_FIXO: "Eixo Fixo (Online)",
    INT_1A: "1A (Int.)",
    INT_2A: "2A (Int.)",
    INT_3A: "3A (Int.)",
    INT_4A: "4A (Int.)",
    INT_5A: "5A (Int.)",
    INT_OVER40: "Over-40 (Int.)",
  };
  const fmtCat = (c) => CAT_LABELS[c] || c;
  const formatAthLoc = (a) => {
    const cityPart = a.city ? (a.state_uf ? `${a.city}/${a.state_uf}` : a.city) : null;
    const countryPart = a.country && a.country !== "Brazil" ? a.country : null;
    if (cityPart && countryPart && norm(cityPart) === norm(countryPart)) return countryPart;
    if (cityPart && countryPart && norm(cityPart) === "cingapura" && norm(countryPart) === "singapore") return "Cingapura";
    return [cityPart, countryPart].filter(Boolean).join(" · ") || "—";
  };

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 4200);
  }

  document.addEventListener("click", (e) => {
    const corr = e.target.closest?.("[data-corr-placeholder='1']");
    if (corr) {
      e.preventDefault();
      e.stopPropagation();
      showToast(`Configure GOOGLE_FORM_BASE_URL em app.js (${corr.dataset.corrInfo || ""}).`);
    }
  });

  // Índices em memória
  const byId = (arr) => Object.fromEntries(arr.map((x) => [x.id, x]));
  const eventsById = byId(DATA.events);
  const divisionsById = byId(DATA.event_divisions);
  const athletesById = byId(DATA.athletes);
  const sourcesById = byId(DATA.sources);
  const logoMap = DATA.meta?.logo_map || {};

  const isExternalEvent = (ev) => !!ev && (ev.organizer_scope === "internacional_externo" || ev.event_type === "internacional");
  const isOnlineEvent = (ev) => !!ev && (ev.modality === "online" || ev.is_online === 1);
  const isBrEvent = (ev) => !!ev && !isExternalEvent(ev) && !isOnlineEvent(ev) && ev.series === "brasileiro";

  const presEvents = DATA.events.filter((e) => !isExternalEvent(e) && !isOnlineEvent(e));
  const onlEvents = DATA.events.filter((e) => !isExternalEvent(e) && isOnlineEvent(e));
  const intEvents = DATA.events.filter((e) => isExternalEvent(e));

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

  const modalityBadge = (ev) => {
    if (isExternalEvent(ev)) {
      return isOnlineEvent(ev)
        ? `<span class="badge purple">🌎 Internacional · Online</span>`
        : `<span class="badge purple">🌎 Internacional</span>`;
    }
    return isOnlineEvent(ev)
      ? `<span class="badge gold">💻 Online</span>`
      : `<span class="badge green">📍 Presencial</span>`;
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

  // Logo do topo
  if (DATA.meta?.abi_logo) {
    const img = document.querySelector("#brand-logo-wrap img");
    if (img) img.src = DATA.meta.abi_logo;
  }

  // KPIs do topo e contadores nas abas
  const driveVidTotal = mediaItems.filter((m) => m.media_type === "video").length;
  const totalVideosCataloged = (DATA.meta?.total_videos_all ?? DATA.videos.length) + driveVidTotal;
  document.getElementById("pill-ath-cnt").textContent = String(DATA.athletes.length);
  document.getElementById("pill-pres-cnt").textContent = String(presEvents.length);
  document.getElementById("pill-onl-cnt").textContent = String(onlEvents.length);
  document.getElementById("pill-int-cnt").textContent = String(intEvents.length);
  document.getElementById("kpi-bar").innerHTML = [
    ["Presenciais", presEvents.length],
    ["Online", onlEvents.length],
    ["Internacionais", intEvents.length],
    ["Resultados", DATA.results.length],
    ["Atletas", DATA.athletes.length],
    ["Vídeos", totalVideosCataloged],
  ].map(([lbl, val]) => `<div class="kpi"><div class="val">${esc(val)}</div><div class="lbl">${esc(lbl)}</div></div>`).join("");

  // Popula dropdowns de série (Presencial, Online e Internacional separados) e categorias online
  const populateSelect = (id, values, fmt = (x) => x) => {
    const sel = document.getElementById(id);
    for (const v of values) {
      const opt = document.createElement("option");
      opt.value = v;
      opt.textContent = fmt(v);
      sel.appendChild(opt);
    }
  };
  populateSelect("pres-ev-series", [...new Set(presEvents.map((e) => e.series))].sort());
  populateSelect("onl-ev-series", [...new Set(onlEvents.map((e) => e.series))].sort());
  populateSelect("int-ev-series", [...new Set(intEvents.map((e) => e.series))].sort());
  populateSelect(
    "onl-ath-cat",
    [...new Set(DATA.event_divisions.filter((d) => d.organizer_scope !== "internacional_externo" && (d.modality === "online" || isOnlineEvent(eventsById[d.event_id]))).map((d) => d.category_canonical))].sort(),
    fmtCat,
  );

  // Navegação principal por abas
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => { b.classList.remove("active"); b.setAttribute("aria-selected", "false"); });
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
    });
  });

  // Sub-abas internas (Eventos / Ranking de Atletas) dentro de Presencial e Online
  document.querySelectorAll(".subtab-switch").forEach((sw) => {
    sw.querySelectorAll(".subtab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const scope = sw.dataset.scope;
        sw.querySelectorAll(".subtab-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        document.querySelectorAll(`#${scope}-eventos, #${scope}-atletas`).forEach((p) => p.classList.remove("active"));
        document.getElementById(btn.dataset.subtab).classList.add("active");
      });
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
  // ESTATÍSTICAS PARALELAS INDEPENDENTES (PRESENCIAL VS ONLINE)
  // =========================================================================
  function computeAthleteStats() {
    const map = {};
    for (const a of DATA.athletes) {
      map[a.id] = {
        athlete: a,
        // Presencial (ABI)
        pG: 0, pS: 0, pB: 0, pStarts: 0,
        brG: 0, brS: 0, brB: 0, brStarts: 0, brG1A: 0,
        opG: 0, opS: 0, opB: 0, opStarts: 0,
        pVids: 0,
        // Online (ABI paralelo)
        oG: 0, oS: 0, oB: 0, oStarts: 0, oVids: 0,
        oCats: {},
        // Internacional externo (apenas participações brasileiras — fora dos rankings ABI!)
        iG: 0, iS: 0, iB: 0, iFinals: 0, iStarts: 0, iBest: 9999,
      };
    }
    for (const r of DATA.results) {
      if (r.athlete_id == null || !map[r.athlete_id]) continue;
      const div = divisionsById[r.event_division_id];
      const ev = div ? eventsById[div.event_id] : null;
      if (!div || !ev) continue;
      const isFinal = div.round_type === "final";
      const ext = isExternalEvent(ev);
      const onl = isOnlineEvent(ev);
      const br = isBrEvent(ev);
      const st = map[r.athlete_id];
      const resVids = (ytByResult[r.id]?.length || 0) + (driveVidByResult[r.id]?.length || 0);

      if (ext) {
        st.iStarts++;
        if (isFinal) {
          st.iFinals++;
          if (r.rank != null && r.rank < st.iBest) st.iBest = r.rank;
          if (r.rank === 1) st.iG++;
          else if (r.rank === 2) st.iS++;
          else if (r.rank === 3) st.iB++;
        }
      } else if (onl) {
        st.oStarts++;
        st.oVids += resVids;
        const cKey = div.category_canonical;
        const cs = (st.oCats[cKey] ||= { g: 0, s: 0, b: 0, starts: 0 });
        cs.starts++;
        if (isFinal) {
          if (r.rank === 1) { st.oG++; cs.g++; }
          else if (r.rank === 2) { st.oS++; cs.s++; }
          else if (r.rank === 3) { st.oB++; cs.b++; }
        }
      } else {
        st.pStarts++;
        st.pVids += resVids;
        if (br) st.brStarts++; else st.opStarts++;
        if (isFinal) {
          if (r.rank === 1) {
            st.pG++;
            if (br) { st.brG++; if (div.category_canonical === "1A") st.brG1A++; } else st.opG++;
          } else if (r.rank === 2) {
            st.pS++;
            if (br) st.brS++; else st.opS++;
          } else if (r.rank === 3) {
            st.pB++;
            if (br) st.brB++; else st.opB++;
          }
        }
      }
    }
    return Object.values(map);
  }

  const athStatsAll = computeAthleteStats();

  // =========================================================================
  // MOTOR DE CONQUISTAS (24 PRESENCIAIS + 10 ONLINE — SEPARADAS)
  // =========================================================================
  const CURRENT_YEAR = new Date().getFullYear();
  const divSizeMap = {};
  for (const k in resultsByDiv) divSizeMap[k] = resultsByDiv[k].length;

  const ACHIEVEMENTS_PRES = [
    { id: "topo_mundo", icon: "👑", name: "Topo do mundo", tier: "mythic", desc: "Ganhou o Campeonato Mundial (1º lugar em final)" },
    { id: "lenda_viva", icon: "🌟", name: "Lenda viva", tier: "mythic", desc: "Participou do 1º Campeonato Brasileiro de Ioiô (2002)" },
    { id: "comp_intl", icon: "✈️", name: "Competidor internacional", tier: "blue", desc: "Já competiu em evento internacional fora do Brasil" },

    { id: "nac_champ", icon: "🥇", name: "Campeão Nacional", tier: "gold", desc: "1º lugar em um Campeonato Brasileiro" },
    { id: "nac_silver", icon: "🥈", name: "Prata Nacional", tier: "silver", desc: "2º lugar em um Campeonato Brasileiro" },
    { id: "nac_bronze", icon: "🥉", name: "Bronze Nacional", tier: "bronze", desc: "3º lugar em um Campeonato Brasileiro" },
    { id: "nac_top5", icon: "⭐", name: "Top 5 Nacional", tier: "blue", desc: "Top 5 em final de Brasileiro (cat. com +5 competidores)" },
    { id: "nac_top10", icon: "🎯", name: "Top 10 Nacional", tier: "green", desc: "Top 10 em final de Brasileiro (cat. com +10 competidores)" },

    { id: "reg_champ", icon: "🥇", name: "Campeão Regional", tier: "gold", desc: "1º lugar em um campeonato regional/estadual" },
    { id: "reg_silver", icon: "🥈", name: "Prata Regional", tier: "silver", desc: "2º lugar em um campeonato regional/estadual" },
    { id: "reg_bronze", icon: "🥉", name: "Bronze Regional", tier: "bronze", desc: "3º lugar em um campeonato regional/estadual" },
    { id: "reg_top5", icon: "⭐", name: "Top 5 Regional", tier: "blue", desc: "Top 5 em final regional/estadual (cat. com +5 competidores)" },
    { id: "reg_top10", icon: "🎯", name: "Top 10 Regional", tier: "green", desc: "Top 10 em final regional/estadual (cat. com +10 competidores)" },

    { id: "pres_vet", icon: "🛡️", name: "Veterano", tier: "bronze", desc: "Competiu em 5 ou mais campeonatos presenciais" },
    { id: "pres_exp", icon: "⚡", name: "Experiente", tier: "green", desc: "Competiu em 3 ou mais campeonatos presenciais" },
    { id: "pres_ini", icon: "🌱", name: "Iniciante", tier: "green", desc: "Primeira participação em campeonato presencial" },

    { id: "pres_multi", icon: "🎭", name: "Multitalentoso", tier: "silver", desc: "Competiu em 3 ou mais categorias presenciais diferentes" },
    { id: "pres_expert", icon: "🔧", name: "Expert", tier: "blue", desc: "Competiu em 2 ou mais categorias presenciais diferentes" },
    { id: "viajante", icon: "🧭", name: "Viajante", tier: "bronze", desc: "Competiu em 3 ou mais regionais/estaduais diferentes" },

    { id: "abi_25", icon: "💎", name: "25 anos de ABI", tier: "gold", desc: "Estreou há 25 anos ou mais" },
    { id: "abi_20", icon: "🔥", name: "20 anos de ABI", tier: "silver", desc: "Estreou há 20 anos ou mais" },
    { id: "abi_15", icon: "🏅", name: "15 anos de ABI", tier: "bronze", desc: "Estreou há 15 anos ou mais" },
    { id: "abi_10", icon: "📅", name: "10 anos de ABI", tier: "blue", desc: "Estreou há 10 anos ou mais" },
    { id: "abi_5", icon: "🎉", name: "5 anos de ABI", tier: "green", desc: "Estreou há 5 anos ou mais" },
  ];

  const ACHIEVEMENTS_ONL = [
    { id: "onl_champ", icon: "🥇", name: "Campeão Online", tier: "gold", desc: "1º lugar em um campeonato online" },
    { id: "onl_silver", icon: "🥈", name: "Prata Online", tier: "silver", desc: "2º lugar em um campeonato online" },
    { id: "onl_bronze", icon: "🥉", name: "Bronze Online", tier: "bronze", desc: "3º lugar em um campeonato online" },
    { id: "onl_top5", icon: "⭐", name: "Top 5 Online", tier: "blue", desc: "Top 5 em final online (cat. com +5 competidores)" },
    { id: "onl_top10", icon: "🎯", name: "Top 10 Online", tier: "green", desc: "Top 10 em final online (cat. com +10 competidores)" },

    { id: "onl_vet", icon: "🛡️", name: "Veterano Online", tier: "bronze", desc: "Competiu em 5 ou mais campeonatos online" },
    { id: "onl_exp", icon: "⚡", name: "Experiente Online", tier: "green", desc: "Competiu em 3 ou mais campeonatos online" },
    { id: "onl_ini", icon: "💻", name: "Iniciante Online", tier: "green", desc: "Primeira participação em campeonato online" },

    { id: "onl_multi", icon: "🎭", name: "Multitalentoso Online", tier: "silver", desc: "Competiu em 3 ou mais categorias online diferentes" },
    { id: "onl_expert", icon: "🔧", name: "Expert Online", tier: "blue", desc: "Competiu em 2 ou mais categorias online diferentes" },
  ];

  function computeAthleteAchievements(athId) {
    const rs = resultsByAthlete[athId] || [];
    const presEvIds = new Set(), onlEvIds = new Set(), regEvIds = new Set();
    const presCats = new Set(), onlCats = new Set();
    let minPresYear = null;
    const evPres = {}; // id -> detail string
    const evOnl = {};

    const mark = (bag, id, detail) => {
      if (!bag[id]) bag[id] = detail;
    };

    for (const r of rs) {
      const div = divisionsById[r.event_division_id];
      const ev = div ? eventsById[div.event_id] : null;
      if (!div || !ev) continue;
      const ext = isExternalEvent(ev);
      const onl = isOnlineEvent(ev);
      const br = isBrEvent(ev);
      const reg = !ext && !onl && ["regional", "estadual"].includes(ev.event_type);
      const isFin = div.round_type === "final";
      const sz = divSizeMap[div.id] || 0;
      const rk = r.rank;
      const label = `${ev.name} (${fmtCat(div.category_canonical)})`;

      if (ext) {
        mark(evPres, "comp_intl", label);
        if (ev.series === "mundial" && isFin && rk === 1) mark(evPres, "topo_mundo", label);
      } else if (onl) {
        onlEvIds.add(ev.id);
        if (div.round_type !== "exhibition") onlCats.add(div.category_canonical);
        if (isFin && rk != null) {
          if (rk <= 10 && sz > 10) mark(evOnl, "onl_top10", `${rk}º em ${label} (${sz} comp.)`);
          if (rk <= 5 && sz > 5) mark(evOnl, "onl_top5", `${rk}º em ${label} (${sz} comp.)`);
          if (rk === 3) mark(evOnl, "onl_bronze", label);
          if (rk === 2) mark(evOnl, "onl_silver", label);
          if (rk === 1) mark(evOnl, "onl_champ", label);
        }
      } else {
        presEvIds.add(ev.id);
        if (ev.year && (minPresYear === null || ev.year < minPresYear)) minPresYear = ev.year;
        if (ev.slug === "brasileiro-2002") mark(evPres, "lenda_viva", "1º Campeonato Brasileiro (2002)");
        if (div.round_type !== "exhibition") presCats.add(div.category_canonical);

        if (br && isFin && rk != null) {
          if (rk <= 10 && sz > 10) mark(evPres, "nac_top10", `${rk}º em ${label} (${sz} comp.)`);
          if (rk <= 5 && sz > 5) mark(evPres, "nac_top5", `${rk}º em ${label} (${sz} comp.)`);
          if (rk === 3) mark(evPres, "nac_bronze", label);
          if (rk === 2) mark(evPres, "nac_silver", label);
          if (rk === 1) mark(evPres, "nac_champ", label);
        }
        if (reg) {
          regEvIds.add(ev.id);
          if (isFin && rk != null) {
            if (rk <= 10 && sz > 10) mark(evPres, "reg_top10", `${rk}º em ${label} (${sz} comp.)`);
            if (rk <= 5 && sz > 5) mark(evPres, "reg_top5", `${rk}º em ${label} (${sz} comp.)`);
            if (rk === 3) mark(evPres, "reg_bronze", label);
            if (rk === 2) mark(evPres, "reg_silver", label);
            if (rk === 1) mark(evPres, "reg_champ", label);
          }
        }
      }
    }

    if (presEvIds.size >= 1) mark(evPres, "pres_ini", `${presEvIds.size} campeonato(s) presencial(is)`);
    if (presEvIds.size >= 3) mark(evPres, "pres_exp", `${presEvIds.size} campeonatos presenciais`);
    if (presEvIds.size >= 5) mark(evPres, "pres_vet", `${presEvIds.size} campeonatos presenciais`);
    if (presCats.size >= 2) mark(evPres, "pres_expert", `Categorias: ${[...presCats].join(", ")}`);
    if (presCats.size >= 3) mark(evPres, "pres_multi", `Categorias: ${[...presCats].join(", ")}`);
    if (regEvIds.size >= 3) mark(evPres, "viajante", `${regEvIds.size} regionais/estaduais`);
    if (minPresYear !== null) {
      const span = CURRENT_YEAR - minPresYear;
      if (span >= 5) mark(evPres, "abi_5", `Estreou em ${minPresYear} (${span} anos)`);
      if (span >= 10) mark(evPres, "abi_10", `Estreou em ${minPresYear} (${span} anos)`);
      if (span >= 15) mark(evPres, "abi_15", `Estreou em ${minPresYear} (${span} anos)`);
      if (span >= 20) mark(evPres, "abi_20", `Estreou em ${minPresYear} (${span} anos)`);
      if (span >= 25) mark(evPres, "abi_25", `Estreou em ${minPresYear} (${span} anos)`);
    }

    if (onlEvIds.size >= 1) mark(evOnl, "onl_ini", `${onlEvIds.size} campeonato(s) online`);
    if (onlEvIds.size >= 3) mark(evOnl, "onl_exp", `${onlEvIds.size} campeonatos online`);
    if (onlEvIds.size >= 5) mark(evOnl, "onl_vet", `${onlEvIds.size} campeonatos online`);
    if (onlCats.size >= 2) mark(evOnl, "onl_expert", `Categorias: ${[...onlCats].map(fmtCat).join(", ")}`);
    if (onlCats.size >= 3) mark(evOnl, "onl_multi", `Categorias: ${[...onlCats].map(fmtCat).join(", ")}`);

    return {
      pres: evPres,
      onl: evOnl,
      presCount: Object.keys(evPres).length,
      onlCount: Object.keys(evOnl).length,
      total: Object.keys(evPres).length + Object.keys(evOnl).length,
    };
  }

  // Hierarquias: exibe apenas a conquista MAIS ALTA alcançada em cada trilha
  const ACH_HIERARCHIES_PRES = [
    ["comp_intl", "viajante"],
    ["nac_champ", "nac_silver", "nac_bronze", "nac_top5", "nac_top10"],
    ["reg_champ", "reg_silver", "reg_bronze", "reg_top5", "reg_top10"],
    ["pres_vet", "pres_exp", "pres_ini"],
    ["pres_multi", "pres_expert"],
    ["abi_25", "abi_20", "abi_15", "abi_10", "abi_5"],
  ];
  const ACH_HIERARCHIES_ONL = [
    ["onl_champ", "onl_silver", "onl_bronze", "onl_top5", "onl_top10"],
    ["onl_vet", "onl_exp", "onl_ini"],
    ["onl_multi", "onl_expert"],
  ];

  function filterHierarchy(list, map, hierarchies) {
    const hidden = new Set();
    const superseded = new Set();
    for (const chain of hierarchies) {
      const topIdx = chain.findIndex((id) => !!map[id]);
      if (topIdx !== -1) {
        for (let i = topIdx + 1; i < chain.length; i++) {
          hidden.add(chain[i]);
          superseded.add(chain[i]);
        }
      }
    }
    const unlocked = list.filter((it) => map[it.id] && !hidden.has(it.id));
    // Nas bloqueadas, mostra apenas o que ainda não foi alcançado nem superado
    const locked = list.filter((it) => !map[it.id] && !superseded.has(it.id));
    return { unlocked, locked };
  }

  const achByAth = {};
  const achHolders = {};
  for (const st of athStatsAll) {
    const resAch = computeAthleteAchievements(st.athlete.id);
    achByAth[st.athlete.id] = resAch;
    st.achTotal = resAch.total;
    st.achPres = resAch.presCount;
    st.achOnl = resAch.onlCount;
    for (const k of Object.keys(resAch.pres)) (achHolders[k] ||= []).push(st.athlete.canonical_name);
    for (const k of Object.keys(resAch.onl)) (achHolders[k] ||= []).push(st.athlete.canonical_name);
  }

  function renderAchievementGuide() {
    const body = document.getElementById("ach-guide-body");
    const btn = document.getElementById("btn-toggle-ach-guide");
    if (!body || !btn) return;
    const renderGroup = (title, list) => `
      <div class="ach-group">
        <div class="ach-group-title">${title}</div>
        <div class="ach-guide-grid">
          ${list.map((ach) => {
            const holders = achHolders[ach.id] || [];
            const tip = holders.length && holders.length <= 5 ? holders.join(", ") : ach.desc;
            return `
              <div class="ach-guide-item" title="${esc(tip)}">
                <div>
                  <span class="ach-badge tier-${ach.tier}">${ach.icon} ${esc(ach.name)}</span>
                  <div class="ag-desc">${esc(ach.desc)}</div>
                </div>
                <span class="ag-cnt">${holders.length}</span>
              </div>`;
          }).join("")}
        </div>
      </div>`;
    body.innerHTML =
      renderGroup(`📍 Presenciais (${ACHIEVEMENTS_PRES.length})`, ACHIEVEMENTS_PRES) +
      renderGroup(`💻 Online (${ACHIEVEMENTS_ONL.length})`, ACHIEVEMENTS_ONL);

    btn.addEventListener("click", () => {
      const hidden = body.classList.toggle("hidden");
      btn.textContent = hidden ? "Expandir lista ▾" : "Recolher lista ▴";
    });
  }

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
    const brEvents = presEvents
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
              ${isExternalEvent(o) ? `<span class="badge purple" style="padding:1px 6px;font-size:10px">Int.</span>` : (isOnlineEvent(o) ? `<span class="badge gold" style="padding:1px 6px;font-size:10px">Online</span>` : typeBadge(o.event_type))}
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

    track.querySelectorAll("img[data-fallback-year]").forEach((img) => {
      img.addEventListener("error", () => {
        const box = img.parentElement;
        if (box) box.innerHTML = `<div class="tl-logo-fallback">${esc(img.dataset.fallbackYear)}<span>Brasileiro</span></div>`;
      });
    });

    track.querySelectorAll(".tl-extra-toggle").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const list = document.getElementById(`tl-extra-${btn.dataset.toggleYear}`);
        const hidden = list.classList.toggle("hidden");
        btn.querySelector(".chev").textContent = hidden ? "▾" : "▴";
      });
    });

    document.getElementById("tl-prev").addEventListener("click", () => track.scrollBy({ left: -520, behavior: "smooth" }));
    document.getElementById("tl-next").addEventListener("click", () => track.scrollBy({ left: 520, behavior: "smooth" }));
    document.querySelectorAll("[data-jump-year]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = track.querySelector(`[data-tl-year="${btn.dataset.jumpYear}"]`);
        if (target) target.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });
      });
    });
  }

  function renderHighlights() {
    const topPresPodium = [...athStatsAll].sort((a, b) => (b.pG + b.pS + b.pB) - (a.pG + a.pS + a.pB) || b.pG - a.pG)[0];
    const topOnlPodium = [...athStatsAll].sort((a, b) => (b.oG + b.oS + b.oB) - (a.oG + a.oS + a.oB) || b.oG - a.oG)[0];

    let maxPresEv = null, maxPresCnt = 0;
    for (const ev of presEvents) {
      const cnt = (resultsByEvent[ev.id] || []).length;
      if (cnt > maxPresCnt) { maxPresCnt = cnt; maxPresEv = ev; }
    }

    const resPresTotal = presEvents.reduce((acc, ev) => acc + (resultsByEvent[ev.id]?.length || 0), 0);
    const resOnlTotal = onlEvents.reduce((acc, ev) => acc + (resultsByEvent[ev.id]?.length || 0), 0);

    document.getElementById("highlights-grid").innerHTML = `
      <div class="hl-card clickable" data-open-athlete="${topPresPodium?.athlete.id || ""}">
        <span class="hl-label">Mais Pódios · Presencial</span>
        <span class="hl-value">${esc(topPresPodium?.athlete.canonical_name || "—")}</span>
        <span class="hl-note">${topPresPodium ? `${topPresPodium.pG + topPresPodium.pS + topPresPodium.pB} pódios (${topPresPodium.pG}× 1º · ${topPresPodium.pS}× 2º · ${topPresPodium.pB}× 3º)` : ""}</span>
      </div>
      <div class="hl-card hl-gold clickable" data-open-athlete="${topOnlPodium?.athlete.id || ""}">
        <span class="hl-label">Mais Pódios · Online</span>
        <span class="hl-value">${esc(topOnlPodium?.athlete.canonical_name || "—")}</span>
        <span class="hl-note">${topOnlPodium ? `${topOnlPodium.oG + topOnlPodium.oS + topOnlPodium.oB} pódios (${topOnlPodium.oG}× 1º · ${topOnlPodium.oS}× 2º · ${topOnlPodium.oB}× 3º)` : ""}</span>
      </div>
      <div class="hl-card hl-blue clickable" data-open-event="${maxPresEv?.id || ""}">
        <span class="hl-label">Maior Evento Presencial</span>
        <span class="hl-value">${maxPresCnt} resultados</span>
        <span class="hl-note">${esc(maxPresEv?.name || "—")} · Total pres.: ${resPresTotal}</span>
      </div>
      <div class="hl-card hl-purple">
        <span class="hl-label">Total Online (Paralelo)</span>
        <span class="hl-value">${onlEvents.length} eventos</span>
        <span class="hl-note">${resOnlTotal} resultados em categorias <code>ONLINE_*</code></span>
      </div>`;
  }

  function renderEventsPerYearChart() {
    const groups = [
      { key: "nacional", label: "Brasileiro (ABI)", color: "#22c57e" },
      { key: "regional", label: "Regional (ABI)", color: "#58a9ff" },
      { key: "estadual", label: "Estadual (ABI)", color: "#b794ff" },
      { key: "online", label: "Online (ABI)", color: "#f6be4f" },
      { key: "internacional", label: "Internacional (Ext.)", color: "#ff7ab8" },
      { key: "outros", label: "Local / Promo", color: "#6e8299" },
    ];
    document.getElementById("events-year-legend").innerHTML = groups
      .map((g) => `<span class="leg-item"><span class="leg-swatch" style="background:${g.color}"></span>${esc(g.label)}</span>`)
      .join("");

    const byYear = {};
    for (let y = 2002; y <= 2026; y++) byYear[y] = { nacional: 0, regional: 0, estadual: 0, online: 0, internacional: 0, outros: 0 };
    for (const ev of DATA.events) {
      if (!ev.year || ev.year < 2002 || ev.year > 2026) continue;
      let bucket = "outros";
      if (isExternalEvent(ev)) bucket = "internacional";
      else if (isOnlineEvent(ev)) bucket = "online";
      else if (["nacional", "regional", "estadual"].includes(ev.event_type)) bucket = ev.event_type;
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
      const totalYr = Object.values(byYear[yr]).reduce((a, b) => a + b, 0);
      const totLbl = totalYr ? `<text x="${cx.toFixed(1)}" y="${(pad.top + ch - acc - 5).toFixed(1)}" text-anchor="middle" fill="#a8bad0" font-size="10">${totalYr}</text>` : "";
      const xLbl = `<text x="${cx.toFixed(1)}" y="${H - 12}" text-anchor="middle" fill="#8fa2b8" font-size="10.5">${String(yr).slice(2)}</text>`;
      return `${segs}${totLbl}${xLbl}`;
    }).join("");

    document.getElementById("chart-events-year").innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Eventos realizados por ano">
        ${gridLines.join("")}
        ${bars}
      </svg>`;
  }

  function renderBarRank(containerId, list, getVal, suffix, fillCls) {
    const maxV = Math.max(1, list[0] ? getVal(list[0]) : 1);
    document.getElementById(containerId).innerHTML = list.length
      ? `<div class="bar-list">${list.map((x, i) => {
          const val = getVal(x);
          return `
            <div class="bar-row" data-open-athlete="${x.athlete.id}">
              <span class="bar-rk">${i + 1}</span>
              <span class="bar-name" title="${esc(x.athlete.canonical_name)}">${esc(x.athlete.canonical_name)}</span>
              <span class="bar-track"><span class="bar-fill ${fillCls}" style="display:block;width:${Math.round((val / maxV) * 100)}%"></span></span>
              <span class="bar-val">${val}${suffix}</span>
            </div>`;
        }).join("")}</div>`
      : `<p class="ev-meta">Sem dados registrados.</p>`;
  }

  function renderTopChamps(mode = "all") {
    const field = mode === "1A" ? "brG1A" : "brG";
    const list = [...athStatsAll]
      .filter((x) => x[field] > 0)
      .sort((a, b) => b[field] - a[field] || b.brS - a.brS || a.athlete.canonical_name.localeCompare(b.athlete.canonical_name))
      .slice(0, 10);
    renderBarRank("chart-top-champs", list, (x) => x[field], "×", "");
  }

  function renderParallelDashboardLists() {
    const onlChamps = [...athStatsAll]
      .filter((x) => x.oG > 0)
      .sort((a, b) => b.oG - a.oG || b.oS - a.oS || b.oB - a.oB)
      .slice(0, 10);
    renderBarRank("chart-top-champs-online", onlChamps, (x) => x.oG, "×", "gold");

    const presStarts = [...athStatsAll]
      .filter((x) => x.pStarts > 0)
      .sort((a, b) => b.pStarts - a.pStarts || b.pG - a.pG)
      .slice(0, 10);
    renderBarRank("chart-top-starts-pres", presStarts, (x) => x.pStarts, "", "blue");

    const onlStarts = [...athStatsAll]
      .filter((x) => x.oStarts > 0)
      .sort((a, b) => b.oStarts - a.oStarts || b.oG - a.oG)
      .slice(0, 10);
    renderBarRank("chart-top-starts-onl", onlStarts, (x) => x.oStarts, "", "gold");
  }

  function renderVideoCoverageByEra() {
    const eras = [
      { label: "2002–2008", min: 2002, max: 2008, note: "Era Mini-VHS / pré-YouTube" },
      { label: "2009–2014", min: 2009, max: 2014, note: "Consolidação no YouTube" },
      { label: "2015–2019", min: 2015, max: 2019, note: "Cobertura digital ampla" },
      { label: "2020–2026", min: 2020, max: 2026, note: "Presencial + Online" },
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
  // RENDERIZADORES COMPARTILHADOS DE EVENTOS & ATLETAS (POR MODALIDADE)
  // =========================================================================
  function getPodiumSummary(evId) {
    const divs = divsByEvent[evId] || [];
    const mainDiv =
      divs.find((d) => ["1A", "ONLINE_1A_PRO", "ONLINE_1A", "INT_1A"].includes(d.category_canonical) && d.round_type === "final") ||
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
    return `<div class="ev-podium"><span style="color:var(--muted)">${esc(fmtCat(mainDiv.category_canonical))}:</span> ${names}</div>`;
  }

  function renderEventCardsInto(containerId, countId, baseEvents, opts) {
    const q = norm(opts.q);
    let list = baseEvents.filter((ev) => {
      if (opts.type && opts.type !== "all" && ev.event_type !== opts.type) return false;
      if (opts.series && opts.series !== "all" && ev.series !== opts.series) return false;
      if (q) {
        const hay = norm(`${ev.name} ${ev.year} ${ev.series} ${ev.venue || ""} ${ev.city || ""} ${ev.state_uf || ""} ${getPodiumSummary(ev.id)}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const ya = a.year || 0, yb = b.year || 0;
      if (ya !== yb) return opts.sort === "year_desc" ? yb - ya : ya - yb;
      const da = a.start_date || "", db = b.start_date || "";
      return opts.sort === "year_desc" ? db.localeCompare(da) : da.localeCompare(db);
    });

    document.getElementById(countId).textContent = `Exibindo ${list.length} de ${baseEvents.length} eventos.`;
    document.getElementById(containerId).innerHTML = list.map((ev) => {
      const loc = isExternalEvent(ev)
        ? (isOnlineEvent(ev) ? "Online (Internacional)" : [ev.city, ev.country].filter(Boolean).join(" · ") || "Internacional")
        : (isOnlineEvent(ev)
            ? "Online (vídeo / regulamento próprio)"
            : [ev.venue, ev.city ? (ev.state_uf ? `${ev.city}/${ev.state_uf}` : ev.city) : null].filter(Boolean).join(" — ") || "Local não informado");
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
            ${modalityBadge(ev)}
            ${(!isOnlineEvent(ev) && !isExternalEvent(ev)) ? typeBadge(ev.event_type) : ""}
            ${precBadge(ev.date_precision)}
            ${statusBadge}
          </div>
          <div class="ev-meta">${isOnlineEvent(ev) ? "🌐" : (isExternalEvent(ev) ? "✈️" : "📍")} ${esc(loc)}</div>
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

  // Eventos Presenciais
  function renderPresEvents() {
    renderEventCardsInto("pres-events-list", "pres-ev-count", presEvents, {
      q: document.getElementById("pres-ev-search").value,
      type: document.getElementById("pres-ev-type").value,
      series: document.getElementById("pres-ev-series").value,
      sort: document.getElementById("pres-ev-sort").value,
    });
  }
  ["pres-ev-search", "pres-ev-type", "pres-ev-series", "pres-ev-sort"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderPresEvents);
    document.getElementById(id).addEventListener("change", renderPresEvents);
  });

  // Ranking Presencial (100% isolado!)
  function renderPresAthletes() {
    const q = norm(document.getElementById("pres-ath-search").value);
    const sort = document.getElementById("pres-ath-sort").value;
    const onlyBr = document.getElementById("pres-ath-only-br").checked;

    let list = athStatsAll.filter((x) => {
      if (x.pStarts === 0) return false;
      if (onlyBr && x.brStarts === 0) return false;
      if (q) {
        const aliases = (aliasesByAthlete[x.athlete.id] || []).map((al) => al.alias_raw).join(" ");
        const hay = norm(`${x.athlete.canonical_name} ${x.athlete.nickname || ""} ${aliases} ${x.athlete.city || ""}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sort === "wins") return b.pG - a.pG || b.pS - a.pS || b.pB - a.pB || b.pStarts - a.pStarts;
      if (sort === "podiums") return (b.pG + b.pS + b.pB) - (a.pG + a.pS + a.pB) || b.pG - a.pG;
      if (sort === "starts") return b.pStarts - a.pStarts || b.pG - a.pG;
      return a.athlete.canonical_name.localeCompare(b.athlete.canonical_name, "pt-BR");
    });

    document.getElementById("pres-ath-count").textContent = `Exibindo ${Math.min(list.length, 250)} de ${list.length} atletas com registros presenciais.`;
    document.getElementById("pres-athletes-tbody").innerHTML = list.slice(0, 250).map((x) => {
      const a = x.athlete;
      const aliases = [...new Set((aliasesByAthlete[a.id] || []).map((al) => al.alias_raw).filter((n) => norm(n) !== norm(a.canonical_name)))];
      const loc = formatAthLoc(a);
      return `
        <tr class="clickable" data-open-athlete="${a.id}">
          <td><strong>${esc(a.canonical_name)}</strong></td>
          <td style="color:var(--muted);font-size:12.2px">${esc(aliases.join(", ") || "—")}</td>
          <td style="color:var(--muted);font-size:12.2px">${esc(loc)}</td>
          <td class="num">${x.pG || "—"}</td>
          <td class="num">${x.pS || "—"}</td>
          <td class="num">${x.pB || "—"}</td>
          <td class="num">${x.pStarts}</td>
          <td class="num">${x.pVids ? `<span class="badge red">▶ ${x.pVids}</span>` : "—"}</td>
        </tr>`;
    }).join("");
  }
  ["pres-ath-search", "pres-ath-sort", "pres-ath-only-br"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderPresAthletes);
    document.getElementById(id).addEventListener("change", renderPresAthletes);
  });

  // Eventos Online
  function renderOnlEvents() {
    renderEventCardsInto("onl-events-list", "onl-ev-count", onlEvents, {
      q: document.getElementById("onl-ev-search").value,
      series: document.getElementById("onl-ev-series").value,
      sort: document.getElementById("onl-ev-sort").value,
    });
  }
  ["onl-ev-search", "onl-ev-series", "onl-ev-sort"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderOnlEvents);
    document.getElementById(id).addEventListener("change", renderOnlEvents);
  });

  // Ranking Online (100% isolado!)
  function renderOnlAthletes() {
    const q = norm(document.getElementById("onl-ath-search").value);
    const cat = document.getElementById("onl-ath-cat").value;
    const sort = document.getElementById("onl-ath-sort").value;

    let list = athStatsAll.map((x) => {
      if (cat === "all") return { x, g: x.oG, s: x.oS, b: x.oB, starts: x.oStarts };
      const cs = x.oCats[cat];
      return cs ? { x, g: cs.g, s: cs.s, b: cs.b, starts: cs.starts } : null;
    }).filter((it) => {
      if (!it || it.starts === 0) return false;
      if (q) {
        const a = it.x.athlete;
        const aliases = (aliasesByAthlete[a.id] || []).map((al) => al.alias_raw).join(" ");
        const hay = norm(`${a.canonical_name} ${a.nickname || ""} ${aliases} ${a.city || ""}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sort === "wins") return b.g - a.g || b.s - a.s || b.b - a.b || b.starts - a.starts;
      if (sort === "podiums") return (b.g + b.s + b.b) - (a.g + a.s + a.b) || b.g - a.g;
      if (sort === "starts") return b.starts - a.starts || b.g - a.g;
      return a.x.athlete.canonical_name.localeCompare(b.x.athlete.canonical_name, "pt-BR");
    });

    document.getElementById("onl-ath-count").textContent = `Exibindo ${Math.min(list.length, 250)} de ${list.length} atletas com registros online${cat !== "all" ? ` em ${fmtCat(cat)}` : ""}.`;
    document.getElementById("onl-athletes-tbody").innerHTML = list.slice(0, 250).map(({ x, g, s, b, starts }) => {
      const a = x.athlete;
      const aliases = [...new Set((aliasesByAthlete[a.id] || []).map((al) => al.alias_raw).filter((n) => norm(n) !== norm(a.canonical_name)))];
      const loc = formatAthLoc(a);
      return `
        <tr class="clickable" data-open-athlete="${a.id}">
          <td><strong>${esc(a.canonical_name)}</strong></td>
          <td style="color:var(--muted);font-size:12.2px">${esc(aliases.join(", ") || "—")}</td>
          <td style="color:var(--muted);font-size:12.2px">${esc(loc)}</td>
          <td class="num">${g || "—"}</td>
          <td class="num">${s || "—"}</td>
          <td class="num">${b || "—"}</td>
          <td class="num">${starts}</td>
          <td class="num">${x.oVids ? `<span class="badge red">▶ ${x.oVids}</span>` : "—"}</td>
        </tr>`;
    }).join("");
  }
  ["onl-ath-search", "onl-ath-cat", "onl-ath-sort"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderOnlAthletes);
    document.getElementById(id).addEventListener("change", renderOnlAthletes);
  });

  // Eventos Internacionais (Externos — fora da ABI)
  function renderIntEvents() {
    renderEventCardsInto("int-events-list", "int-ev-count", intEvents, {
      q: document.getElementById("int-ev-search").value,
      series: document.getElementById("int-ev-series").value,
      sort: document.getElementById("int-ev-sort").value,
    });
  }
  ["int-ev-search", "int-ev-series", "int-ev-sort"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderIntEvents);
    document.getElementById(id).addEventListener("change", renderIntEvents);
  });

  function renderIntAthletes() {
    const q = norm(document.getElementById("int-ath-search").value);
    const sort = document.getElementById("int-ath-sort").value;

    let list = athStatsAll.filter((x) => {
      if (x.iStarts === 0) return false;
      if (q) {
        const a = x.athlete;
        const aliases = (aliasesByAthlete[a.id] || []).map((al) => al.alias_raw).join(" ");
        const hay = norm(`${a.canonical_name} ${a.nickname || ""} ${aliases} ${a.city || ""} ${a.country || ""}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sort === "best") return a.iBest - b.iBest || (b.iG + b.iS + b.iB) - (a.iG + a.iS + a.iB) || b.iFinals - a.iFinals || b.iStarts - a.iStarts;
      if (sort === "podiums") return (b.iG + b.iS + b.iB) - (a.iG + a.iS + a.iB) || a.iBest - b.iBest;
      if (sort === "starts") return b.iStarts - a.iStarts || b.iFinals - a.iFinals;
      return a.athlete.canonical_name.localeCompare(b.athlete.canonical_name, "pt-BR");
    });

    document.getElementById("int-ath-count").textContent = `Exibindo ${list.length} atletas com participações internacionais registradas (fora dos rankings ABI).`;
    document.getElementById("int-athletes-tbody").innerHTML = list.map((x) => {
      const a = x.athlete;
      const aliases = [...new Set((aliasesByAthlete[a.id] || []).map((al) => al.alias_raw).filter((n) => norm(n) !== norm(a.canonical_name)))];
      const dualNote = (a.bio_notes || "").toLowerCase().includes("dupla nacionalidade") ? ` <span class="badge blue" title="Dupla nacionalidade United States / Brazil">US/BR</span>` : "";
      return `
        <tr class="clickable" data-open-athlete="${a.id}">
          <td><strong>${esc(a.canonical_name)}</strong>${dualNote}</td>
          <td style="color:var(--muted);font-size:12.2px">${esc(aliases.join(", ") || "—")}</td>
          <td style="color:var(--muted);font-size:12.2px">${esc(formatAthLoc(a))}</td>
          <td class="num">${x.iG || "—"}</td>
          <td class="num">${x.iS || "—"}</td>
          <td class="num">${x.iB || "—"}</td>
          <td class="num">${x.iFinals || "—"}</td>
          <td class="num">${x.iStarts}</td>
        </tr>`;
    }).join("") || `<tr><td colspan="8" style="color:var(--muted)">Nenhum atleta encontrado.</td></tr>`;
  }
  ["int-ath-search", "int-ath-sort"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderIntAthletes);
    document.getElementById(id).addEventListener("change", renderIntAthletes);
  });

  // =========================================================================
  // MODAL DO ATLETA (3 BLOCOS PARALELOS + GRÁFICO POR MODALIDADE)
  // =========================================================================
  function buildAthleteChartSvg(items, isAllCats = false) {
    const rawPts = items
      .filter((x) => x.div?.round_type === "final" && x.ev?.year && x.r.rank != null && x.r.rank > 0)
      .sort((a, b) => a.ev.year - b.ev.year || (a.ev.start_date || "").localeCompare(b.ev.start_date || ""));

    let pts;
    if (isAllCats) {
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
          _tip: `${g.year} (melhor: ${g.best.r.rank}º) — ` + g.all.map((x) => `${fmtCat(x.div.category_canonical)}: ${x.r.rank}º`).join(" · "),
        }));
    } else {
      pts = rawPts.map((p) => ({
        ...p,
        _tip: `${p.ev.year} · ${p.ev.name} (${fmtCat(p.div.category_canonical)}): ${p.r.rank}º lugar`,
      }));
    }

    if (pts.length < 2) {
      return `<p class="ev-meta" style="margin:4px 0">São necessárias pelo menos 2 finais com colocação registrada nesta modalidade/categoria para traçar o gráfico.</p>`;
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
    const yOf = (rank) => pad.top + ((rank - 1) / Math.max(1, maxRank - 1)) * ch;

    const tickVals = [...new Set([1, 2, 3, Math.ceil(maxRank / 2), maxRank])].sort((a, b) => a - b);
    const grid = tickVals.map((rk) => {
      const y = yOf(rk);
      return `<line x1="${pad.left}" x2="${W - pad.right}" y1="${y}" y2="${y}" stroke="rgba(255,255,255,0.07)" />
              <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" fill="#8fa2b8" font-size="11">${rk}º</text>`;
    }).join("");

    const pathD = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${xOf(p, i).toFixed(1)} ${yOf(p.r.rank).toFixed(1)}`).join(" ");
    const dots = pts.map((p, i) => {
      const cx = xOf(p, i), cy = yOf(p.r.rank);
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

    return `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolução das colocações ao longo dos anos">
        ${grid}
        <path d="${pathD}" fill="none" stroke="#22c57e" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" opacity="0.9" />
        ${dots}
        ${xLabelsArr.join("")}
      </svg>`;
  }

  function renderAthHistoryTable(items, athName) {
    if (!items.length) return `<p class="ev-meta">Nenhum registro nesta modalidade.</p>`;
    return `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>Ano</th><th>Evento</th><th>Categoria</th><th>#</th><th class="num">Final</th><th>Vídeos</th></tr>
          </thead>
          <tbody>
            ${items.map(({ r, div, ev }) => {
              const yts = ytByResult[r.id] || [];
              const drvs = driveVidByResult[r.id] || [];
              const rkCls = r.rank === 1 ? "rank-1" : r.rank === 2 ? "rank-2" : r.rank === 3 ? "rank-3" : "";
              const vids = [
                ...yts.map((v) => `<button class="link-btn yt" data-yt-id="${esc(v.youtube_id)}" data-yt-title="${esc(v.title || athName)}" data-yt-url="${esc(v.url)}">▶ YT</button>`),
                ...drvs.map((m) => `<a class="vid-btn drive" href="${esc(m.url)}" target="_blank" rel="noopener">💾 Drive</a>`),
              ].join("") || `<span style="color:var(--muted)">—</span>`;
              return `
                <tr>
                  <td>${ev?.year ?? "—"}</td>
                  <td><button class="link-btn ath" data-open-event="${ev?.id}" data-open-div="${div?.id}" data-close-first="athlete-modal">${esc(ev?.name || "—")}</button></td>
                  <td>${esc(fmtCat(div?.category_canonical || ""))} ${div?.round_type !== "final" ? `<span style="color:var(--muted)">(${esc(div?.round_type)})</span>` : ""}</td>
                  <td><span class="rank-pill ${rkCls}">${r.rank ?? "—"}</span></td>
                  <td class="num">${r.score_final != null ? Number(r.score_final).toFixed(2) : "—"}</td>
                  <td>${vids}</td>
                </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>`;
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

    const presRes = res.filter((x) => !isExternalEvent(x.ev) && !isOnlineEvent(x.ev));
    const onlRes = res.filter((x) => !isExternalEvent(x.ev) && isOnlineEvent(x.ev));
    const intRes = res.filter((x) => isExternalEvent(x.ev));
    const brRes = presRes.filter((x) => isBrEvent(x.ev));
    const opRes = presRes.filter((x) => !isBrEvent(x.ev));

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
    const mOp = countMedals(opRes);
    const mOnl = countMedals(onlRes);
    const mInt = countMedals(intRes);

    const photoHtml = a.photo_path ? `<img class="ath-avatar" src="${esc(a.photo_path)}" alt="${esc(a.canonical_name)}" />` : "";
    const bioHtml = a.bio ? `<p class="ath-bio">${esc(a.bio)}</p>` : "";
    const dualTag = (a.bio_notes || "").toLowerCase().includes("dupla nacionalidade")
      ? `<span class="badge blue">🌎 Dupla nacionalidade (US/BR)</span>`
      : "";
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
            ${dualTag}
            ${a.country && a.country !== "Brazil" ? `<span class="badge muted">🌎 ${esc(a.country)}</span>` : ""}
          </div>
          ${aliases.length ? `<div class="ev-meta" style="margin-top:6px">Aliases unificados: <strong>${esc(aliases.join(", "))}</strong></div>` : ""}
          ${bioHtml}
        </div>
      </div>`;

    const initMod = presRes.length ? "presencial" : (onlRes.length ? "online" : "internacional");

    document.getElementById("am-body").innerHTML = `
      <div class="ath-split-stats">
        <div class="ath-stat-panel br-panel">
          <h4>🇧🇷 Brasileiros (ABI Pres.)</h4>
          <div class="medal-strip">
            <div class="m-cell"><div class="m-num" style="color:var(--gold)">${mBr.g}</div><div class="m-lbl">1º</div></div>
            <div class="m-cell"><div class="m-num" style="color:#dce7f3">${mBr.s}</div><div class="m-lbl">2º</div></div>
            <div class="m-cell"><div class="m-num" style="color:#f1a866">${mBr.b}</div><div class="m-lbl">3º</div></div>
            <div class="m-cell"><div class="m-num">${mBr.total}</div><div class="m-lbl">Partic.</div></div>
          </div>
        </div>
        <div class="ath-stat-panel other-panel">
          <h4>📍 Outros Presenciais (ABI)</h4>
          <div class="medal-strip">
            <div class="m-cell"><div class="m-num" style="color:var(--gold)">${mOp.g}</div><div class="m-lbl">1º</div></div>
            <div class="m-cell"><div class="m-num" style="color:#dce7f3">${mOp.s}</div><div class="m-lbl">2º</div></div>
            <div class="m-cell"><div class="m-num" style="color:#f1a866">${mOp.b}</div><div class="m-lbl">3º</div></div>
            <div class="m-cell"><div class="m-num">${mOp.total}</div><div class="m-lbl">Partic.</div></div>
          </div>
        </div>
        <div class="ath-stat-panel online-panel">
          <h4>💻 Online (ABI Paralelo)</h4>
          <div class="medal-strip">
            <div class="m-cell"><div class="m-num" style="color:var(--gold)">${mOnl.g}</div><div class="m-lbl">1º</div></div>
            <div class="m-cell"><div class="m-num" style="color:#dce7f3">${mOnl.s}</div><div class="m-lbl">2º</div></div>
            <div class="m-cell"><div class="m-num" style="color:#f1a866">${mOnl.b}</div><div class="m-lbl">3º</div></div>
            <div class="m-cell"><div class="m-num">${mOnl.total}</div><div class="m-lbl">Partic.</div></div>
          </div>
        </div>
        <div class="ath-stat-panel int-panel">
          <h4>🌎 Internacionais (Exterior)</h4>
          <div class="medal-strip">
            <div class="m-cell"><div class="m-num" style="color:var(--gold)">${mInt.g}</div><div class="m-lbl">1º</div></div>
            <div class="m-cell"><div class="m-num" style="color:#dce7f3">${mInt.s}</div><div class="m-lbl">2º</div></div>
            <div class="m-cell"><div class="m-num" style="color:#f1a866">${mInt.b}</div><div class="m-lbl">3º</div></div>
            <div class="m-cell"><div class="m-num">${mInt.total}</div><div class="m-lbl">Partic.</div></div>
          </div>
        </div>
      </div>

      <div class="ach-section">
        ${(() => {
          const ua = achByAth[a.id] || { pres: {}, onl: {}, presCount: 0, onlCount: 0, total: 0 };
          const pFiltered = filterHierarchy(ACHIEVEMENTS_PRES, ua.pres, ACH_HIERARCHIES_PRES);
          const oFiltered = filterHierarchy(ACHIEVEMENTS_ONL, ua.onl, ACH_HIERARCHIES_ONL);
          const shownCount = pFiltered.unlocked.length + oFiltered.unlocked.length;
          const lockedTotal = pFiltered.locked.length + oFiltered.locked.length;

          const renderGrp = (lbl, grp, map) => {
            const uHtml = grp.unlocked.length
              ? grp.unlocked.map((it) => `<span class="ach-badge tier-${it.tier}" title="${esc(`${it.desc} — ${map[it.id]}`)}">${it.icon} ${esc(it.name)}</span>`).join("")
              : `<span class="ev-meta">Nenhuma conquistada ainda.</span>`;
            const lHtml = grp.locked.map((it) => `<span class="ach-badge locked ach-locked-item hidden" title="${esc(`Bloqueada: ${it.desc}`)}">${it.icon} ${esc(it.name)}</span>`).join("");
            return `<div class="ach-group">
              <div class="ach-group-title">${lbl} <span class="badge muted" style="font-size:10px;padding:0 6px">${grp.unlocked.length}</span></div>
              <div class="ach-grid">${uHtml}${lHtml}</div>
            </div>`;
          };

          return `
            <div class="ach-header">
              <h4>🏆 Conquistas <span class="badge blue" title="${ua.total} no total contando níveis inferiores já superados">${shownCount}</span></h4>
              ${lockedTotal ? `<button class="chip-btn" type="button" id="btn-toggle-locked-ach">Mostrar bloqueadas (${lockedTotal})</button>` : ""}
            </div>
            ${renderGrp("📍 Conquistas Presenciais", pFiltered, ua.pres)}
            ${renderGrp("💻 Conquistas Online", oFiltered, ua.onl)}`;
        })()}
      </div>

      <div class="ath-chart-box">
        <div class="ath-chart-head">
          <h4>Evolução de Colocações nas Finais (1º no topo)</h4>
          <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">
            <div class="segmented" id="ath-mod-toggle">
              <button class="seg-btn ${initMod === "presencial" ? "active" : ""}" data-ath-mod="presencial">Presencial</button>
              <button class="seg-btn ${initMod === "online" ? "active" : ""}" data-ath-mod="online">Online</button>
              ${intRes.length ? `<button class="seg-btn ${initMod === "internacional" ? "active" : ""}" data-ath-mod="internacional">Internacional</button>` : ""}
            </div>
            <div class="segmented" id="ath-cat-toggle"></div>
          </div>
        </div>
        <div id="ath-chart-container"></div>
      </div>

      ${presRes.length ? `<h3 class="ath-table-title"><span class="badge green">📍 Presencial</span> Histórico Presencial ABI (${presRes.length})</h3>${renderAthHistoryTable(presRes, a.canonical_name)}` : ""}
      ${onlRes.length ? `<h3 class="ath-table-title"><span class="badge gold">💻 Online</span> Histórico Online ABI — Contagem Paralela (${onlRes.length})</h3>${renderAthHistoryTable(onlRes, a.canonical_name)}` : ""}
      ${intRes.length ? `<h3 class="ath-table-title"><span class="badge purple">🌎 Internacional</span> Participações Internacionais — Fora da ABI (${intRes.length})</h3>${renderAthHistoryTable(intRes, a.canonical_name)}` : ""}`;

    const drawChart = (mod, cat = "all") => {
      const pool = mod === "online" ? onlRes : (mod === "internacional" ? intRes : presRes);
      const cats = [...new Set(pool.filter((x) => x.div?.round_type === "final").map((x) => x.div.category_canonical))].sort();
      const catWrap = document.getElementById("ath-cat-toggle");
      catWrap.innerHTML = [`<button class="seg-btn ${cat === "all" ? "active" : ""}" data-ath-cat="all">Todas</button>`]
        .concat(cats.map((c) => `<button class="seg-btn ${cat === c ? "active" : ""}" data-ath-cat="${esc(c)}">${esc(fmtCat(c).replace(" (Online)", "").replace(" (Int.)", ""))}</button>`))
        .join("");
      catWrap.querySelectorAll(".seg-btn").forEach((b) => {
        b.addEventListener("click", () => drawChart(mod, b.dataset.athCat));
      });
      const filtered = cat === "all" ? pool : pool.filter((x) => x.div?.category_canonical === cat);
      document.getElementById("ath-chart-container").innerHTML = buildAthleteChartSvg(filtered, cat === "all");
    };

    document.querySelectorAll("#ath-mod-toggle .seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#ath-mod-toggle .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        drawChart(btn.dataset.athMod, "all");
      });
    });

    drawChart(initMod, "all");
    const lockedBtn = document.getElementById("btn-toggle-locked-ach");
    if (lockedBtn) {
      lockedBtn.addEventListener("click", () => {
        const items = document.querySelectorAll("#athlete-modal .ach-locked-item");
        let nowHidden = true;
        items.forEach((el) => { nowHidden = el.classList.toggle("hidden"); });
        const rem = items.length;
        lockedBtn.textContent = nowHidden ? `Mostrar bloqueadas (${rem})` : `Ocultar bloqueadas (${rem})`;
      });
    }
    document.getElementById("athlete-modal").classList.remove("hidden");
  };

  // =========================================================================
  // MODAL DE EVENTO
  // =========================================================================
  window.openEventModal = (evId, focusDivId = null) => {
    const ev = eventsById[evId];
    if (!ev) return;
    const online = isOnlineEvent(ev);
    const external = isExternalEvent(ev);
    const loc = external
      ? (online ? "Online (Internacional — externo)" : [ev.city, ev.country].filter(Boolean).join(" · ") || "Internacional")
      : (online
          ? "Online (vídeo / regulamento próprio)"
          : [ev.venue, ev.address, ev.city ? (ev.state_uf ? `${ev.city}/${ev.state_uf}` : ev.city) : null].filter(Boolean).join(" · ") || "Local não informado");
    const descHtml = ev.description ? `<div class="ev-description">${esc(ev.description)}</div>` : "";
    const judges = parseJudges(ev.judges);
    const extraVideos = parseExtraVideos(ev.extra_videos);

    document.getElementById("em-header").innerHTML = `
      <div>
        <h2>${esc(ev.name)}${pencilBtn("Evento", ev.name, "Dados gerais", "Sugerir correção neste campeonato")}</h2>
        <div class="badge-row" style="margin-top:8px">
          ${modalityBadge(ev)}
          ${!online ? typeBadge(ev.event_type) : ""}
          ${precBadge(ev.date_precision)}
          <span class="badge muted">📅 ${esc(fmtDate(ev))}${ev.end_date ? ` – ${esc(ev.end_date.split("-").reverse().join("/"))}` : ""}${pencilBtn("Evento", ev.name, "Data", "Sugerir correção na data")}</span>
        </div>
        <div class="ev-meta" style="margin-top:7px">${online ? "🌐" : "📍"} ${esc(loc)}${pencilBtn("Evento", ev.name, "Local / Cidade", "Sugerir correção no local ou cidade")}</div>
        ${descHtml}
      </div>`;

    const extraBlocks = [];
    if (ev.photos_url) {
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
    const activeDivId = focusDivId || (divs.find((d) => ["1A", "ONLINE_1A_PRO", "ONLINE_1A", "INT_1A"].includes(d.category_canonical) && d.round_type === "final") || divs[0])?.id;

    const renderBody = (selDivId) => {
      const divTabs = divs.map((d) => `
        <button class="div-tab ${d.id === selDivId ? "active" : ""}" data-div-id="${d.id}" title="${esc(d.category_canonical)}">
          ${esc(fmtCat(d.category_canonical))} ${d.round_type !== "final" ? `(${esc(d.round_type)})` : ""} · ${(resultsByDiv[d.id] || []).length}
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
  // ABA 4: LACUNAS & CURADORIA
  // =========================================================================
  function renderGaps() {
    const brOpen = presEvents
      .filter((e) => e.series === "brasileiro" && (e.date_precision !== "exact" || !e.venue))
      .sort((a, b) => (a.year || 0) - (b.year || 0));

    const regOpen = presEvents
      .filter((e) => ["regional", "estadual", "local"].includes(e.event_type) && e.status === "confirmed" && (e.date_precision !== "exact" || !e.city))
      .sort((a, b) => (a.year || 0) - (b.year || 0));

    const onlOpen = onlEvents
      .filter((e) => e.status === "confirmed" && e.date_precision !== "exact")
      .sort((a, b) => (a.year || 0) - (b.year || 0));

    const ytRev = DATA.videos
      .filter((v) => v.result_id != null && (v.match_confidence ?? 0) < 85)
      .sort((a, b) => (a.match_confidence || 0) - (b.match_confidence || 0));

    const missingBadges = (ev) => {
      const b = [];
      if (!isOnlineEvent(ev) && !ev.city) b.push(`<span class="badge red">Falta cidade</span>`);
      if (!isOnlineEvent(ev) && !ev.venue) b.push(`<span class="badge gold">Falta local</span>`);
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
          <span class="hl-note">Aguardando confirmação do dia exato</span>
        </div>
        <div class="hl-card hl-blue">
          <span class="hl-label">Prioridade 2 · Presenciais Regionais</span>
          <span class="hl-value">${regOpen.length}</span>
          <span class="hl-note">Cidade, local ou data incompleta${onlOpen.length ? ` (+${onlOpen.length} online sem dia exato)` : ""}</span>
        </div>
        <div class="hl-card hl-purple">
          <span class="hl-label">Prioridade 3 · Vídeos em Revisão</span>
          <span class="hl-value">${ytRev.length}</span>
          <span class="hl-note">Match automático abaixo de 85%</span>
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
            <h3>2. Cidades e datas faltantes em Regionais, Estaduais, Locais e Online (${regOpen.length + onlOpen.length})</h3>
            <p>Eventos que ainda precisam de cidade, local ou confirmação do dia exato.</p>
          </div>
          <span class="badge blue">Prioridade média</span>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Ano</th><th>Evento</th><th>Modalidade</th><th>Data atual</th><th>Cidade atual</th><th>O que falta</th><th class="num">Corrigir</th></tr></thead>
            <tbody>
              ${[...regOpen, ...onlOpen].sort((a, b) => (a.year || 0) - (b.year || 0)).map((e) => `
                <tr>
                  <td>${e.year ?? "—"}</td>
                  <td><button class="link-btn ath" data-open-event="${e.id}">${esc(e.name)}</button></td>
                  <td>${modalityBadge(e)}</td>
                  <td>${esc(fmtDate(e))}</td>
                  <td>${isOnlineEvent(e) ? `<span class="badge muted">Online</span>` : (e.city ? esc(e.state_uf ? `${e.city}/${e.state_uf}` : e.city) : `<span class="badge red">ausente</span>`)}</td>
                  <td><div class="badge-row">${missingBadges(e)}</div></td>
                  <td class="num">${pencilBtn("Lacuna Evento", e.name, "Data / Cidade", `Sugerir correção para ${e.name}`)}</td>
                </tr>`).join("") || `<tr><td colspan="7" style="color:var(--muted)">Nenhuma pendência!</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>

      <section class="gap-section">
        <div class="gap-section-head">
          <div>
            <h3>3. Vídeos em revisão — confiança abaixo de 85% (${ytRev.length})</h3>
            <p>Vídeos associados automaticamente que precisam de revisão rápida.</p>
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

  // Diretório Geral de Atletas (todos os nomes juntos para revisão, sem misturar contagens!)
  const isForeignAth = (a) => {
    const c = String(a.country || "").trim().toLowerCase();
    return c !== "" && c !== "brazil" && c !== "brasil" && c !== "???";
  };
  const isShortAthName = (name) => {
    const s = String(name || "").trim();
    const parts = s.split(/\s+/).filter(Boolean);
    return parts.length <= 1 || s.length <= 10;
  };
  function renderAllAthletes() {
    const q = norm(document.getElementById("all-ath-search").value);
    const sort = document.getElementById("all-ath-sort").value;
    const shortOnly = document.getElementById("all-ath-short").checked;
    const foreignOnly = document.getElementById("all-ath-foreign").checked;
    const noCityOnly = document.getElementById("all-ath-nocity").checked;

    let list = athStatsAll.filter((x) => {
      const a = x.athlete;
      if (shortOnly && !isShortAthName(a.canonical_name)) return false;
      if (foreignOnly && !isForeignAth(a)) return false;
      if (noCityOnly && a.city) return false;
      if (q) {
        const aliases = (aliasesByAthlete[a.id] || []).map((al) => al.alias_raw).join(" ");
        const hay = norm(`${a.canonical_name} ${a.nickname || ""} ${aliases} ${a.city || ""} ${a.country || ""}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sort === "short_first") {
        const sa = isShortAthName(a.athlete.canonical_name) ? 0 : 1;
        const sb = isShortAthName(b.athlete.canonical_name) ? 0 : 1;
        if (sa !== sb) return sa - sb;
        return a.athlete.canonical_name.localeCompare(b.athlete.canonical_name, "pt-BR");
      }
      if (sort === "pres_starts") return b.pStarts - a.pStarts || a.athlete.canonical_name.localeCompare(b.athlete.canonical_name, "pt-BR");
      if (sort === "onl_starts") return b.oStarts - a.oStarts || a.athlete.canonical_name.localeCompare(b.athlete.canonical_name, "pt-BR");
      if (sort === "int_starts") return b.iStarts - a.iStarts || a.athlete.canonical_name.localeCompare(b.athlete.canonical_name, "pt-BR");
      if (sort === "videos") return (b.pVids + b.oVids) - (a.pVids + a.oVids) || a.athlete.canonical_name.localeCompare(b.athlete.canonical_name, "pt-BR");
      if (sort === "achievements") return b.achTotal - a.achTotal || b.pStarts - a.pStarts || a.athlete.canonical_name.localeCompare(b.athlete.canonical_name, "pt-BR");
      return norm(a.athlete.canonical_name).localeCompare(norm(b.athlete.canonical_name));
    });

    document.getElementById("all-ath-count").textContent = `Exibindo todos os ${list.length} de ${athStatsAll.length} atletas cadastrados.`;
    document.getElementById("all-athletes-tbody").innerHTML = list.map((x) => {
      const a = x.athlete;
      const aliases = [...new Set((aliasesByAthlete[a.id] || []).map((al) => al.alias_raw).filter((n) => norm(n) !== norm(a.canonical_name)))];
      const totalVids = x.pVids + x.oVids;
      const shortBadge = isShortAthName(a.canonical_name) ? ` <span class="badge gold" style="font-size:9.5px;padding:1px 5px">curto</span>` : "";
      const glob = isForeignAth(a) ? `<span title="${esc(a.country)}">🌐</span> ` : "";
      return `
        <tr class="clickable" data-open-athlete="${a.id}">
          <td>${glob}<strong>${esc(a.canonical_name)}</strong>${shortBadge}</td>
          <td style="color:var(--muted);font-size:12.2px">${esc(aliases.join(", ") || "—")}</td>
          <td style="color:var(--muted);font-size:12.2px">${esc(formatAthLoc(a))}</td>
          <td class="num">${x.pStarts || "—"}</td>
          <td class="num">${x.oStarts || "—"}</td>
          <td class="num">${x.iStarts || "—"}</td>
          <td class="num">${x.achTotal ? `<span class="badge gold" title="Presenciais: ${x.achPres} · Online: ${x.achOnl}">🏆 ${x.achTotal}</span>` : "—"}</td>
          <td class="num">${totalVids ? `<span class="badge red">▶ ${totalVids}</span>` : "—"}</td>
          <td class="num">${pencilBtn("Atleta", a.canonical_name, "Nome / Duplicata / Cidade", `Sugerir correção para ${a.canonical_name}`)}</td>
        </tr>`;
    }).join("") || `<tr><td colspan="9" style="color:var(--muted)">Nenhum atleta encontrado.</td></tr>`;
  }
  ["all-ath-search", "all-ath-sort", "all-ath-short", "all-ath-foreign", "all-ath-nocity"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderAllAthletes);
    document.getElementById(id).addEventListener("change", renderAllAthletes);
  });

  // Render inicial
  renderTimeline();
  renderHighlights();
  renderEventsPerYearChart();
  renderTopChamps("all");
  renderParallelDashboardLists();
  renderVideoCoverageByEra();
  renderAchievementGuide();
  renderAllAthletes();
  renderPresEvents();
  renderPresAthletes();
  renderOnlEvents();
  renderOnlAthletes();
  renderIntEvents();
  renderIntAthletes();
  renderGaps();
})();
