(() => {
  const DATA = window.ABI_DATA;
  if (!DATA) {
    document.body.innerHTML = "<p style='padding:24px;color:#fff'>Erro: data.js não encontrado. Execute <code>03-scripts/05_export_db.py</code> primeiro.</p>";
    return;
  }

  // Índices em memória para buscas instantâneas
  const byId = (arr) => Object.fromEntries(arr.map((x) => [x.id, x]));
  const eventsById = byId(DATA.events);
  const divisionsById = byId(DATA.event_divisions);
  const athletesById = byId(DATA.athletes);
  const sourcesById = byId(DATA.sources);

  const divsByEvent = {};
  for (const d of DATA.event_divisions) (divsByEvent[d.event_id] ||= []).push(d);

  const resultsByDiv = {};
  const resultsByAthlete = {};
  for (const r of DATA.results) {
    (resultsByDiv[r.event_division_id] ||= []).push(r);
    if (r.athlete_id != null) (resultsByAthlete[r.athlete_id] ||= []).push(r);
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

  // Utilitários
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

  const fmtDate = (ev) => {
    if (!ev.start_date) return ev.year ? `${ev.year}` : "Data desconhecida";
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
      approximate: ["gold", "data aprox. (Drive)"],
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

  // KPIs do topo
  const ytStrong = DATA.videos.filter((v) => v.result_id != null && (v.match_confidence ?? 0) >= 85).length;
  const driveVidLinked = mediaItems.filter((m) => m.media_type === "video" && m.result_id != null).length;
  const pressCnt = mediaItems.filter((m) => m.media_type !== "video").length;
  document.getElementById("kpi-bar").innerHTML = [
    ["Eventos", DATA.events.length],
    ["Resultados", DATA.results.length],
    ["Atletas", DATA.athletes.length],
    ["Cliques", DATA.judge_clicks.length],
    ["YouTube ★", ytStrong],
    ["Drive/Mídia", `${driveVidLinked}v / ${pressCnt}p`],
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

  // Abrir player YouTube
  window.openYt = (ytId, title, url) => {
    document.getElementById("vm-header").innerHTML = `<h2>${esc(title)}</h2><a class="vid-btn yt" href="${esc(url)}" target="_blank" rel="noopener">Abrir no YouTube ↗</a>`;
    document.getElementById("vm-body").innerHTML = `<div class="yt-frame"><iframe src="https://www.youtube.com/embed/${esc(ytId)}?autoplay=1" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>`;
    document.getElementById("video-modal").classList.remove("hidden");
  };

  // --- ABA 1: EVENTOS ---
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
    const label = mainDiv.category_canonical;
    const names = top3.map((r) => {
      const a = athletesById[r.athlete_id];
      const n = a ? a.canonical_name : r.athlete_name_raw;
      return `<strong>${r.rank}º</strong> ${esc(n)}`;
    }).join(" · ");
    return `<div class="ev-podium"><span style="color:var(--muted)">${esc(label)}:</span> ${names}</div>`;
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
        <article class="event-card" data-ev-id="${ev.id}">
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
            ${ytCnt ? `<span style="color:#ff8e99">▶ ${ytCnt} YT</span>` : ""}
            ${drvCnt ? `<span style="color:#82beff">💾 ${drvCnt} Drive</span>` : ""}
            <span>🔗 ${srcCnt} fontes</span>
          </div>
        </article>`;
    }).join("");

    document.querySelectorAll(".event-card").forEach((card) => {
      card.addEventListener("click", () => openEventModal(Number(card.dataset.evId)));
    });
  }

  ["ev-search", "ev-type", "ev-series", "ev-sort"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderEvents);
    document.getElementById(id).addEventListener("change", renderEvents);
  });

  // --- MODAL DE EVENTO ---
  window.openEventModal = (evId, focusDivId = null) => {
    const ev = eventsById[evId];
    if (!ev) return;
    const loc = [ev.venue, ev.address, ev.city ? (ev.state_uf ? `${ev.city}/${ev.state_uf}` : ev.city) : null].filter(Boolean).join(" · ") || (ev.is_online ? "Online" : "—");
    document.getElementById("em-header").innerHTML = `
      <div>
        <h2>${esc(ev.name)}</h2>
        <div class="badge-row" style="margin-top:6px">
          ${typeBadge(ev.event_type)}
          ${precBadge(ev.date_precision)}
          <span class="badge muted">📅 ${esc(fmtDate(ev))}${ev.end_date ? ` – ${esc(ev.end_date.split("-").reverse().join("/"))}` : ""}</span>
        </div>
        <div class="ev-meta" style="margin-top:6px">📍 ${esc(loc)}</div>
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
                    `<button class="link-btn yt" onclick='event.stopPropagation(); openYt(${JSON.stringify(v.youtube_id)}, ${JSON.stringify(v.title || athName)}, ${JSON.stringify(v.url)})'>▶ YouTube</button>`
                  ),
                  ...drvs.slice(0, 2).map((m) =>
                    `<a class="vid-btn drive" href="${esc(m.url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">💾 Assistir (Acervo Drive)</a>`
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
                  const clicksHtml = clicks.length ? `
                    <div style="margin-top:6px"><strong>Cliques por jurado:</strong>
                      ${clicks.map((c) => `<span class="sub-chip">${esc(c.judge_name)}: +${c.clicks_plus ?? "—"} / -${c.clicks_minus ?? "—"} = <strong>${c.clicks_total ?? "—"}</strong> (norm: ${c.tech_norm != null ? Number(c.tech_norm).toFixed(1) : "—"})</span>`).join(" ")}
                    </div>` : "";
                  detailHtml = `<tr class="details-row hidden" id="det-${r.id}"><td colspan="7"><div class="subscore-grid">${chips}</div>${clicksHtml}</td></tr>`;
                }

                return `
                  <tr>
                    <td><span class="rank-pill ${rkCls}">${r.rank ?? "—"}</span></td>
                    <td>
                      ${ath ? `<button class="link-btn ath" onclick="openAthleteModal(${ath.id})">${esc(athName)}</button>` : esc(athName)}
                      ${r.style_declared ? `<span class="badge muted">${esc(r.style_declared)}</span>` : ""}
                      ${hasSubs ? `<button class="link-btn sub" onclick="document.getElementById('det-${r.id}').classList.toggle('hidden')">+ notas</button>` : ""}
                    </td>
                    <td class="num">${r.score_tech != null ? Number(r.score_tech).toFixed(1) : "—"}</td>
                    <td class="num">${r.score_eval_total != null ? Number(r.score_eval_total).toFixed(1) : "—"}</td>
                    <td class="num">${r.score_penalties != null ? Number(r.score_penalties).toFixed(1) : "—"}</td>
                    <td class="num"><strong>${r.score_final != null ? Number(r.score_final).toFixed(2) : "—"}</strong></td>
                    <td>${vidBtns}</td>
                  </tr>
                  ${detailHtml}`;
              }).join("")}
            </tbody>
          </table>
        </div>` : `<p class="ev-meta">Nenhum resultado tabulado para esta edição ainda.</p>`;

      // Outros vídeos ligados ao evento (sem match direto em atleta)
      const unlinkedYt = (ytByEvent[evId] || []).filter((v) => v.result_id == null);
      const unlinkedDrv = (driveVidByEvent[evId] || []).filter((m) => m.result_id == null);
      const extraVids = (unlinkedYt.length || unlinkedDrv.length) ? `
        <div class="section-block">
          <h3>Outros vídeos do evento (${unlinkedYt.length} YouTube · ${unlinkedDrv.length} Drive)</h3>
          <div class="source-list">
            ${unlinkedYt.slice(0, 30).map((v) => `<button class="link-btn yt" onclick='openYt(${JSON.stringify(v.youtube_id)}, ${JSON.stringify(v.title || "")}, ${JSON.stringify(v.url)})'>▶ ${esc((v.title || "").slice(0, 65))}</button>`).join("")}
            ${unlinkedDrv.slice(0, 20).map((m) => `<a class="vid-btn drive" href="${esc(m.url)}" target="_blank" rel="noopener">💾 ${esc(m.filename)}</a>`).join("")}
          </div>
        </div>` : "";

      const srcs = sourcesByEvent[evId] || [];
      const srcHtml = srcs.length ? `
        <div class="section-block">
          <h3>Fontes verificadas (${srcs.length})</h3>
          <div class="source-list">
            ${srcs.slice(0, 24).map((s) => s.url ? `<a class="vid-btn" href="${esc(s.archive_url || s.url)}" target="_blank" rel="noopener">${esc(s.source_type)}: ${esc((s.title || "").slice(0, 50))}</a>` : `<span class="badge muted">${esc(s.source_type)}: ${esc(s.title)}</span>`).join("")}
          </div>
        </div>` : "";

      const notesHtml = ev.notes ? `<div class="section-block"><h3>Notas de curadoria</h3><p class="ev-meta">${esc(ev.notes)}</p></div>` : "";

      document.getElementById("em-body").innerHTML = `${divs.length ? `<div class="div-tabs">${divTabs}</div>` : ""}${tableHtml}${extraVids}${srcHtml}${notesHtml}`;
      document.querySelectorAll("#em-body .div-tab").forEach((tb) => {
        tb.addEventListener("click", () => renderBody(Number(tb.dataset.divId)));
      });
    };

    renderBody(activeDivId);
    document.getElementById("event-modal").classList.remove("hidden");
  };

  // --- ABA 2: ATLETAS ---
  const athleteStats = DATA.athletes.map((a) => {
    const res = resultsByAthlete[a.id] || [];
    const resBr = res.filter((r) => eventsById[divisionsById[r.event_division_id]?.event_id]?.series === "brasileiro");
    const aliases = (aliasesByAthlete[a.id] || []).map((x) => x.alias_raw).filter((x) => norm(x) !== norm(a.canonical_name));
    const uniqAliases = [...new Set([a.nickname, ...aliases].filter(Boolean))];
    return {
      a,
      res,
      resBr,
      aliases: uniqAliases,
      searchKey: norm([a.canonical_name, ...uniqAliases, a.city || "", a.country || ""].join(" ")),
      vidCount: (ytByAthlete[a.id] || []).length + (driveVidByAthlete[a.id] || []).length,
    };
  });

  function renderAthletes() {
    const q = norm(document.getElementById("ath-search").value);
    const sort = document.getElementById("ath-sort").value;
    const onlyBr = document.getElementById("ath-only-br").checked;

    let rows = athleteStats.map((st) => {
      const list = onlyBr ? st.resBr : st.res;
      const finals = list.filter((r) => divisionsById[r.event_division_id]?.round_type === "final");
      return {
        ...st,
        g: finals.filter((r) => r.rank === 1).length,
        s: finals.filter((r) => r.rank === 2).length,
        b: finals.filter((r) => r.rank === 3).length,
        starts: list.length,
      };
    }).filter((x) => (!onlyBr || x.starts > 0) && (!q || x.searchKey.includes(q)));

    rows.sort((a, b) => {
      if (sort === "name") return a.a.canonical_name.localeCompare(b.a.canonical_name, "pt-BR");
      if (sort === "starts") return b.starts - a.starts || b.g - a.g;
      if (sort === "podiums") return (b.g + b.s + b.b) - (a.g + a.s + a.b) || b.g - a.g;
      return b.g - a.g || b.s - a.s || b.b - a.b || b.starts - a.starts;
    });

    document.getElementById("ath-count").textContent = `Exibindo ${Math.min(rows.length, 250)} de ${rows.length} atletas.`;
    document.getElementById("athletes-tbody").innerHTML = rows.slice(0, 250).map((x) => {
      const loc = [x.a.city ? (x.a.state_uf ? `${x.a.city}/${x.a.state_uf}` : x.a.city) : null, x.a.country && x.a.country !== "Brazil" ? x.a.country : null].filter(Boolean).join(" · ") || "—";
      return `
        <tr class="clickable" onclick="openAthleteModal(${x.a.id})">
          <td><strong>${esc(x.a.canonical_name)}</strong></td>
          <td style="color:var(--muted);font-size:12px">${esc(x.aliases.slice(0, 4).join(", ") || "—")}</td>
          <td style="color:var(--muted);font-size:12.5px">${esc(loc)}</td>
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

  window.openAthleteModal = (athId) => {
    const a = athletesById[athId];
    if (!a) return;
    const aliases = [...new Set((aliasesByAthlete[athId] || []).map((x) => x.alias_raw).filter((x) => norm(x) !== norm(a.canonical_name)))];
    const res = (resultsByAthlete[athId] || []).map((r) => {
      const div = divisionsById[r.event_division_id];
      const ev = div ? eventsById[div.event_id] : null;
      return { r, div, ev };
    }).sort((x, y) => (y.ev?.year || 0) - (x.ev?.year || 0));

    const finals = res.filter((x) => x.div?.round_type === "final");
    const g = finals.filter((x) => x.r.rank === 1).length;
    const s = finals.filter((x) => x.r.rank === 2).length;
    const b = finals.filter((x) => x.r.rank === 3).length;

    document.getElementById("am-header").innerHTML = `
      <div>
        <h2>${esc(a.canonical_name)}</h2>
        <div class="badge-row" style="margin-top:6px">
          <span class="badge gold">🥇 ${g}</span>
          <span class="badge muted">🥈 ${s}</span>
          <span class="badge muted">🥉 ${b}</span>
          <span class="badge blue">${res.length} participações</span>
          ${a.city ? `<span class="badge muted">📍 ${esc(a.city)}${a.state_uf ? `/${esc(a.state_uf)}` : ""}</span>` : ""}
          ${a.country && a.country !== "Brazil" ? `<span class="badge muted">🌎 ${esc(a.country)}</span>` : ""}
        </div>
        ${aliases.length ? `<div class="ev-meta" style="margin-top:6px">Aliases unificados: <strong>${esc(aliases.join(", "))}</strong></div>` : ""}
      </div>`;

    document.getElementById("am-body").innerHTML = `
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
                ...yts.map((v) => `<button class="link-btn yt" onclick='openYt(${JSON.stringify(v.youtube_id)}, ${JSON.stringify(v.title || a.canonical_name)}, ${JSON.stringify(v.url)})'>▶ YT</button>`),
                ...drvs.map((m) => `<a class="vid-btn drive" href="${esc(m.url)}" target="_blank" rel="noopener">💾 Drive</a>`),
              ].join("") || "—";
              return `
                <tr>
                  <td>${ev?.year ?? "—"}</td>
                  <td><button class="link-btn ath" onclick="closeAllAndOpenEvent(${ev?.id}, ${div?.id})">${esc(ev?.name || "—")}</button></td>
                  <td>${esc(div?.category_canonical || "")} ${div?.round_type !== "final" ? `(${esc(div?.round_type)})` : ""}</td>
                  <td><span class="rank-pill ${rkCls}">${r.rank ?? "—"}</span></td>
                  <td class="num">${r.score_final != null ? Number(r.score_final).toFixed(2) : "—"}</td>
                  <td>${vids}</td>
                </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>`;
    document.getElementById("athlete-modal").classList.remove("hidden");
  };

  window.closeAllAndOpenEvent = (evId, divId) => {
    closeModal("athlete-modal");
    openEventModal(evId, divId);
  };

  // --- ABA 3: MÍDIA & ARQUIVO ---
  function renderMedia() {
    const q = norm(document.getElementById("med-search").value);
    const t = document.getElementById("med-type").value;
    const onlyMatched = document.getElementById("med-only-matched").checked;

    const list = mediaItems.filter((m) => {
      if (t !== "all" && m.media_type !== t) return false;
      if (onlyMatched && m.event_id == null && m.athlete_id == null) return false;
      if (q) {
        const ev = eventsById[m.event_id];
        const ath = athletesById[m.athlete_id];
        const hay = norm(`${m.filename} ${m.folder_path} ${ev?.name || ""} ${ath?.canonical_name || ""}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    document.getElementById("med-count").textContent = `Exibindo ${Math.min(list.length, 300)} de ${list.length} arquivos catalogados (nenhum arquivo baixado localmente).`;
    document.getElementById("media-tbody").innerHTML = list.slice(0, 300).map((m) => {
      const ev = eventsById[m.event_id];
      const ath = athletesById[m.athlete_id];
      const badgeCls = m.media_type === "video" ? "blue" : m.media_type === "tv" ? "purple" : m.media_type === "jornal" ? "gold" : "green";
      return `
        <tr>
          <td><span class="badge ${badgeCls}">${esc(m.media_type)}</span></td>
          <td><strong>${esc(m.filename || m.title)}</strong></td>
          <td style="color:var(--muted);font-size:12px">${esc(m.folder_path || "—")}</td>
          <td>${ev ? `<button class="link-btn ath" onclick="openEventModal(${ev.id})">${esc(ev.name)}</button>` : "—"}</td>
          <td>${ath ? `<button class="link-btn ath" onclick="openAthleteModal(${ath.id})">${esc(ath.canonical_name)}</button>` : "—"}</td>
          <td style="color:var(--muted);font-size:12px">${esc(m.last_modified || "—")}</td>
          <td><a class="vid-btn drive" href="${esc(m.url)}" target="_blank" rel="noopener">Abrir Drive ↗</a></td>
        </tr>`;
    }).join("");
  }

  ["med-search", "med-type", "med-only-matched"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderMedia);
    document.getElementById(id).addEventListener("change", renderMedia);
  });

  // --- ABA 4: LACUNAS & CURADORIA ---
  function renderGaps() {
    const brOpen = DATA.events.filter((e) => e.series === "brasileiro" && (e.date_precision !== "exact" || !e.venue));
    const regOpen = DATA.events.filter((e) => ["regional", "estadual", "local"].includes(e.event_type) && e.status === "confirmed" && (e.date_precision !== "exact" || !e.city));
    const ytRev = DATA.videos.filter((v) => v.result_id != null && (v.match_confidence ?? 0) < 85);

    document.getElementById("gaps-content").innerHTML = `
      <div class="gap-grid">
        <div class="gap-card">
          <h3>🇧🇷 Brasileiros com data aproximada (${brOpen.length}/25)</h3>
          <p class="ev-meta">Todos os 25 Brasileiros (2002–2026) já têm local e cidade confirmados! Faltam apenas os dias exatos abaixo:</p>
          <ul class="gap-list">
            ${brOpen.map((e) => `<li><strong>${esc(e.name)}</strong>: ${esc(fmtDate(e))} (<code>${esc(e.date_precision)}</code>) · ${esc(e.venue || "—")}</li>`).join("") || "<li>Nenhuma lacuna!</li>"}
          </ul>
        </div>
        <div class="gap-card">
          <h3>📍 Regionais / Estaduais / Locais pendentes (${regOpen.length})</h3>
          <ul class="gap-list">
            ${regOpen.map((e) => `<li><button class="link-btn ath" onclick="openEventModal(${e.id})">${esc(e.name)}</button> — data: <code>${esc(e.date_precision)}</code> (${esc(fmtDate(e))}), cidade: ${esc(e.city || "<em>ausente</em>")}</li>`).join("")}
          </ul>
        </div>
        <div class="gap-card">
          <h3>🎬 Matches de vídeo em revisão (${ytRev.length})</h3>
          <ul class="gap-list">
            ${ytRev.map((v) => `<li><button class="link-btn yt" onclick='openYt(${JSON.stringify(v.youtube_id)}, ${JSON.stringify(v.title || "")}, ${JSON.stringify(v.url)})'>▶ ${esc(v.title)}</button> <span class="badge muted">${Math.round(v.match_confidence || 0)}%</span></li>`).join("") || "<li>Nenhum match em revisão!</li>"}
          </ul>
        </div>
      </div>`;
  }

  // Render inicial
  renderEvents();
  renderAthletes();
  renderMedia();
  renderGaps();
})();
