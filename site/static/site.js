(() => {
  const root = document.querySelector('link[rel="icon"]').getAttribute("href").replace(/static\/favicon\.svg$/, "");
  let index = null;

  // Long game tables: filter by name and platform, sort. The HTML ships A to Z with every row shown; nothing moves until used.
  document.querySelectorAll("[data-ltools]").forEach(tools => {
    const tbody = tools.nextElementSibling && tools.nextElementSibling.querySelector("tbody");
    if (!tbody) return;
    const rows = [...tbody.rows], q = tools.querySelector("[data-lq]"), sort = tools.querySelector("[data-lsort]");
    const count = tools.querySelector("[data-lcount]"), chips = [...tools.querySelectorAll("[data-p]")];
    const fold = s => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
    const keys = { n: r => r.dataset.n, y: r => -Number(r.dataset.y), c: r => -Number(r.dataset.c) };
    let plat = "";
    const apply = () => {
      const t = fold(q.value), k = keys[sort.value];
      let shown = 0;
      rows.forEach(r => { const ok = (!t || fold(r.dataset.n).includes(t)) && (!plat || r.dataset.p.split(" ").includes(plat)); r.hidden = !ok; if (ok) shown++; });
      rows.slice().sort((x, y) => { const a = k(x), b = k(y); return a < b ? -1 : a > b ? 1 : x.dataset.n < y.dataset.n ? -1 : 1; }).forEach(r => tbody.appendChild(r));
      count.textContent = shown === rows.length ? `Showing all ${rows.length} games` : shown ? `Showing ${shown} of ${rows.length} games` : "No games match. Try another name or platform.";
    };
    q.addEventListener("input", apply);
    sort.addEventListener("change", apply);
    chips.forEach(c => c.addEventListener("click", () => { plat = c.dataset.p; chips.forEach(x => x.classList.toggle("on", x === c)); apply(); }));
  });

  // Interactive Squad Finder ("Can our squad play together?"): tap platforms, filter by genre/free/cross-save/checked,
  // render visual game cards, and share the exact squad link.
  document.querySelectorAll("[data-together]").forEach(box => {
    const chipsWrap = box.querySelector("[data-sq-chips]");
    if (!chipsWrap) return;
    const chips = [...chipsWrap.querySelectorAll("[data-sq]")];
    const list = box.querySelector("[data-list]"), count = box.querySelector("[data-count]"), more = box.querySelector("[data-more]");
    const genre = box.querySelector("[data-genre]"), onlyChecked = box.querySelector("[data-checked]"), free = box.querySelector("[data-free]"), xprog = box.querySelector("[data-xprog]");
    const label = {};
    chips.forEach(b => { label[b.dataset.sq] = b.textContent.trim(); });
    const valid = k => Object.prototype.hasOwnProperty.call(label, k);
    let data = null, shown = 12, picks;
    const sp = new URLSearchParams(location.search);
    try { picks = JSON.parse(localStorage.getItem("together") || "null"); } catch (e) { picks = null; }
    if (sp.get("p")) picks = sp.get("p").split(",").filter(valid);
    if (sp.get("g") && genre) genre.value = sp.get("g");
    if (sp.get("f") === "1" && free) free.checked = true;
    if (sp.get("xp") === "1" && xprog) xprog.checked = true;
    if (sp.get("c") === "1" && onlyChecked) onlyChecked.checked = true;
    picks = [...new Set((Array.isArray(picks) ? picks : []).filter(valid))];
    if (picks.length < 2) picks = ["ps5", "pc"];
    const esc = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const syncChips = () => chips.forEach(b => b.setAttribute("aria-pressed", picks.includes(b.dataset.sq) ? "true" : "false"));
    const run = async () => {
      syncChips();
      try { localStorage.setItem("together", JSON.stringify(picks)); } catch (e) {}
      if (!data) { count.textContent = "Loading squad matches…"; data = await fetch(box.dataset.src).then(r => r.json()); }
      const need = [...new Set(picks)];
      if (need.length === 0) {
        count.textContent = "Tap at least two platforms above to see games your squad can play together.";
        list.innerHTML = ""; more.hidden = true; return;
      }
      if (need.length === 1) {
        count.textContent = `Everyone's on ${label[need[0]]}. Tap a second platform to filter for crossplay games.`;
        list.innerHTML = ""; more.hidden = true; return;
      }
      const g = genre ? genre.value : "", oc = onlyChecked && onlyChecked.checked, fr = free && free.checked, xp = xprog && xprog.checked;
      const hits = data.games.filter(x =>
        (!g || x.h.includes(g)) && (!oc || x.c) && (!fr || x.f) && (!xp || x.xp === "yes" || x.xp === "partial") &&
        x.g.some(gr => need.every(k => gr.includes(k) || (k === "switch2" && gr.includes("switch"))))
      );
      hits.sort((a, b) => b.c - a.c);
      count.textContent = hits.length
        ? `${hits.length} game${hits.length === 1 ? "" : "s"} put ${need.map(k => label[k]).join(" + ")} in the same lobby`
        : `No games on file put ${need.map(k => label[k]).join(" + ")} in one lobby${g || oc || fr || xp ? " with these filters" : ""}.`;
      const take = hits.length > shown ? shown : hits.length;
      list.innerHTML = hits.slice(0, take).map(x => {
        const img = x.img
          ? `<img class="sq-cover" src="https://images.igdb.com/igdb/image/upload/t_cover_small/${x.img}.jpg" width="54" height="72" alt="" loading="lazy">`
          : `<div class="sq-cover cover-blank">${esc(x.t.slice(0, 2).toUpperCase())}</div>`;
        const tags = [
          x.c ? '<span class="tag v-yes">Checked</span>' : "",
          x.f ? '<span class="tag">Free</span>' : "",
          x.xp === "yes" ? '<span class="tag x-yes">Cross-save</span>' : "",
          need.some(k => x.q.includes(k)) ? '<span class="tag v-split">Limits</span>' : "",
        ].filter(Boolean).join("");
        return `<a class="sq-card" href="${data.base}${x.s}/">${img}<div class="sq-body"><span class="sq-title">${esc(x.t)}</span><div class="sq-tags">${tags || '<span class="small">View details →</span>'}</div></div></a>`;
      }).join("");
      more.hidden = hits.length <= shown;
    };
    chipsWrap.addEventListener("click", ev => {
      const b = ev.target.closest("[data-sq]");
      if (!b) return;
      const k = b.dataset.sq;
      picks = picks.includes(k) ? picks.filter(x => x !== k) : [...picks, k];
      shown = 12; run();
    });
    if (genre) genre.addEventListener("change", () => { shown = 12; run(); });
    if (onlyChecked) onlyChecked.addEventListener("change", () => { shown = 12; run(); });
    if (free) free.addEventListener("change", () => { shown = 12; run(); });
    if (xprog) xprog.addEventListener("change", () => { shown = 12; run(); });
    more.addEventListener("click", () => { shown += 16; run(); });
    document.querySelectorAll("[data-preset]").forEach(link => {
      link.addEventListener("click", ev => {
        ev.preventDefault();
        picks = link.dataset.preset.split(",").filter(valid);
        shown = 12; run();
        box.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
    const shareBtn = box.querySelector("[data-share-group]");
    if (shareBtn) shareBtn.addEventListener("click", async () => {
      const q = new URLSearchParams();
      if (picks.length) q.set("p", picks.join(","));
      if (genre && genre.value) q.set("g", genre.value);
      if (free && free.checked) q.set("f", "1");
      if (xprog && xprog.checked) q.set("xp", "1");
      if (onlyChecked && onlyChecked.checked) q.set("c", "1");
      const link = location.origin + location.pathname + "?" + q.toString() + "#squad-finder";
      const text = `Games our squad can play together (${picks.map(k => label[k]).join(" + ")})`;
      try {
        if (navigator.share) await navigator.share({ title: text, url: link });
        else {
          await navigator.clipboard.writeText(link);
          shareBtn.textContent = "Squad link copied!";
          setTimeout(() => shareBtn.textContent = "Copy squad link", 2400);
        }
      } catch (e) { /* share sheet closed */ }
    });
    run();
  });

  // Contact: the address is stored reversed as char codes and only assembled here, so it never appears
  // in the page source. Links to /contact/?about=Game become mailto links with a subject line.
  // Buttons with data-subject keep their own label and use that subject instead.
  document.querySelectorAll("[data-mail]").forEach(mailEl => {
    const addr = mailEl.dataset.mail.split(",").reverse().map(c => String.fromCharCode(+c)).join("");
    const about = new URLSearchParams(location.search).get("about");
    const subject = mailEl.dataset.subject || (about ? "Correction: " + about : "Crossplay Guide");
    if (!mailEl.dataset.subject) mailEl.textContent = addr;
    mailEl.href = "mailto:" + addr + "?subject=" + encodeURIComponent(subject);
  });

  // Search: loads a small JSON index on first focus.
  const load = () => index || (index = fetch(root + "static/search.json").then(r => r.json()));
  const norm = s => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
  document.querySelectorAll("[data-search]").forEach(input => {
    const box = input.parentElement.querySelector("[data-results]");
    let sel = -1;
    input.addEventListener("focus", load);
    input.addEventListener("input", async () => {
      const q = norm(input.value);
      if (!q) { box.hidden = true; return; }
      const data = await load();
      const words = input.value.toLowerCase().split(/\s+/).filter(Boolean).map(norm);
      const hits = data.games.filter(g => {
        const t = norm(g.t);
        return t.includes(q) || words.every(w => t.includes(w));
      }).sort((a, b) => (norm(b.t).startsWith(q) - norm(a.t).startsWith(q))).slice(0, 8);
      sel = -1;
      box.innerHTML = hits.length
        ? hits.map(g => `<a href="${data.base}${g.s}/"><span>${g.t.replace(/</g, "&lt;")}${g.d ? " (ended)" : ""}</span><small>${g.p.join(" · ")}</small></a>`).join("")
        : `<div class="none">No match yet. We track ${data.games.length} games; <a href="${root}games/">browse them all</a>.</div>`;
      box.hidden = false;
    });
    input.addEventListener("keydown", ev => {
      const links = [...box.querySelectorAll("a")];
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        sel = Math.max(0, Math.min(links.length - 1, sel + (ev.key === "ArrowDown" ? 1 : -1)));
        links.forEach((a, i) => a.classList.toggle("on", i === sel));
      } else if (ev.key === "Enter" && links.length) {
        location.href = (links[sel] || links[0]).href;
      } else if (ev.key === "Escape") {
        box.hidden = true;
      }
    });
    document.addEventListener("click", ev => { if (!input.parentElement.contains(ev.target)) box.hidden = true; });
  });

  // Game page: "How to add friends & play together" (2-dropdown setup picker).
  document.querySelectorAll("[data-checker]").forEach(el => {
    const d = JSON.parse(el.dataset.checker);
    const a = el.querySelector("[data-a]"), b = el.querySelector("[data-b]");
    const out = el.querySelector("[data-out]"), stepsEl = el.querySelector("[data-steps]");
    const esc = s => String(s || "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    if (b.options.length > 1) b.selectedIndex = 1;
    const run = () => {
      const x = a.value, y = b.value, nx = d.names[x], ny = d.names[y];
      const steps = [];
      if (x === y) {
        out.innerHTML = `<span class="yes">Yes!</span> You're both on ${esc(nx)}.`;
        steps.push(`Add each other directly on your ${esc(nx)} friends list and join the same party.`);
        if (x === "pc" && d.pcStores && d.pcStores.length) {
          steps.push(`On PC, confirmed crossplay stores include ${esc(d.pcStores.join(", "))}.`);
        }
      } else {
        const g = d.groups.find(g => g.p.includes(x) && g.p.includes(y));
        if (!g) {
          out.innerHTML = `<span class="no">No.</span> ${esc(nx)} and ${esc(ny)} players can't play ${esc(d.title)} together.`;
          steps.push(`${esc(nx)} and ${esc(ny)} are in separate matchmaking pools in ${esc(d.title)}.`);
          if (d.note) steps.push(esc(d.note));
          steps.push(`Want a game that puts ${esc(nx)} and ${esc(ny)} in the same lobby? Try the <a href="${root}who-can-i-play-with/?p=${encodeURIComponent(x + "," + y)}">Squad Finder</a>.`);
        } else {
          const partial = g.x.includes(x) || g.x.includes(y);
          out.innerHTML = partial
            ? `<span class="partial">Partly.</span> ${esc(nx)} and ${esc(ny)} can play ${esc(d.title)} together, with limits.`
            : `<span class="yes">Yes!</span> ${esc(nx)} and ${esc(ny)} players can play ${esc(d.title)} together.`;
          const stores = (g.s && g.s.length) ? g.s : (d.pcStores || []);
          if ((x === "pc" || y === "pc") && stores.length) {
            steps.push(`<strong>Check the PC store:</strong> Confirmed PC crossplay covers ${esc(stores.join(", "))}.`);
          }
          if (d.accounts && d.accounts.length) {
            steps.push(`<strong>Link &amp; add friends:</strong> Both players should link their ${esc(d.accounts.join(" / "))} and send an in-game friend invite.`);
          } else {
            steps.push(`<strong>Add in-game:</strong> Open the in-game Social / Friends menu and add each other by in-game ID or lobby code (console platform lists won't see ${esc(nx)} ↔ ${esc(ny)}).`);
          }
          if (d.toggle) {
            steps.push(`<strong>Enable crossplay:</strong> ${esc(d.toggle)}`);
          } else {
            steps.push(`<strong>Verify console settings:</strong> Make sure crossplay is enabled in-game and not blocked at the console privacy level. <a href="${esc(d.fixUrl)}">Troubleshooting guide →</a>`);
          }
          if (d.crossprog === "yes") {
            steps.push(`<strong>Cross-save bonus:</strong> Progress carries over if either of you switches between ${esc(nx)} and ${esc(ny)}.`);
          } else if (d.crossprog === "no") {
            steps.push(`<strong>Note on saves:</strong> Cross-progression is not supported, so saves stay on each platform.`);
          }
        }
      }
      if (stepsEl) stepsEl.innerHTML = steps.map(s => `<li>${s}</li>`).join("");
    };
    a.addEventListener("change", run); b.addEventListener("change", run); run();
  });

  // Live Community Patch Pulse in the game page hero (.answer).
  (() => {
    const pulse = document.querySelector("[data-pulse]");
    if (!pulse) return;
    const text = pulse.querySelector("[data-pulse-text]");
    const api = pulse.dataset.api, slug = pulse.dataset.slug;
    if (!api || !slug) return;
    const key = api + "/api/game/" + slug;
    window.__cgGameApi = window.__cgGameApi || {};
    const p = window.__cgGameApi[key] || (window.__cgGameApi[key] = fetch(key).then(r => r.json()));
    p.then(x => {
      const v = x && x.votes ? x.votes : { yes: 0, no: 0 };
      const tot = (v.yes || 0) + (v.no || 0);
      if (tot >= 1) {
        const pct = Math.round((v.yes / tot) * 100);
        pulse.classList.add(pct >= 70 ? "pulse-good" : pct >= 40 ? "pulse-warn" : "pulse-bad");
        text.innerHTML = `<strong>${pct}% working</strong> (${v.yes} of ${tot} player report${tot === 1 ? "" : "s"} on current patch)`;
      } else {
        pulse.classList.add("pulse-idle");
        text.textContent = "Live player pulse: no reports yet on this patch — played recently?";
      }
    }).catch(() => {
      pulse.classList.add("pulse-idle");
      text.textContent = "Played recently? Share if crossplay works on the current patch.";
    });
  })();

  // Home: pick two platform families.
  document.querySelectorAll("[data-pairs]").forEach(el => {
    const pairs = JSON.parse(el.dataset.pairs), fa = el.querySelector("[data-fa]"), fb = el.querySelector("[data-fb]"), go = el.querySelector("[data-go]");
    const order = [...fa.options].map(o => o.value);
    const update = () => {
      let [x, y] = [fa.value, fb.value].sort((p, q) => order.indexOf(p) - order.indexOf(q));
      const slug = `${x}-and-${y}`;
      if (x === y) { go.href = `${root}platforms/`; go.textContent = "Pick two different platforms"; }
      else if (pairs[slug]) { go.href = `${el.dataset.base}${slug}/`; go.textContent = "Show games"; }
      else { go.href = `${root}platforms/`; go.textContent = "No games yet, see all platforms"; }
    };
    fa.addEventListener("change", update); fb.addEventListener("change", update); update();
  });
  // Trailer: swap the thumbnail for YouTube's player only when pressed.
  document.querySelectorAll("[data-yt]").forEach(btn => btn.addEventListener("click", () => {
    const f = document.createElement("iframe");
    f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(btn.dataset.yt)}?autoplay=1&rel=0`;
    f.title = btn.getAttribute("aria-label");
    f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    f.allowFullscreen = true;
    btn.replaceWith(f);
  }));

  // Screenshots: open in a lightbox (arrows, swipe, Esc). Falls back to opening the image if <dialog> is missing.
  document.querySelectorAll("[data-lightbox]").forEach(box => {
    const links = [...box.querySelectorAll("a")];
    if (!window.HTMLDialogElement) return;
    const dlg = document.createElement("dialog");
    dlg.className = "lightbox";
    dlg.innerHTML = `<div class="lb-in"><img alt=""><button class="lb-prev" aria-label="Previous screenshot">‹</button>
      <button class="lb-next" aria-label="Next screenshot">›</button><button class="lb-close" aria-label="Close">×</button>
      <p class="lb-count"></p></div>`;
    document.body.appendChild(dlg);
    const img = dlg.querySelector("img"), count = dlg.querySelector(".lb-count");
    let i = 0;
    const show = n => {
      i = (n + links.length) % links.length;
      img.src = links[i].href;
      img.alt = links[i].querySelector("img").alt;
      count.textContent = `${box.dataset.title || "Screenshot"} · ${i + 1} of ${links.length}`;
    };
    links.forEach((a, n) => a.addEventListener("click", ev => { ev.preventDefault(); show(n); dlg.showModal(); }));
    dlg.querySelector(".lb-prev").addEventListener("click", () => show(i - 1));
    dlg.querySelector(".lb-next").addEventListener("click", () => show(i + 1));
    dlg.querySelector(".lb-close").addEventListener("click", () => dlg.close());
    dlg.addEventListener("click", ev => { if (ev.target === dlg || ev.target.classList.contains("lb-in")) dlg.close(); });
    dlg.addEventListener("keydown", ev => {
      if (ev.key === "ArrowLeft") show(i - 1);
      if (ev.key === "ArrowRight") show(i + 1);
    });
    let x0 = null;
    dlg.addEventListener("touchstart", ev => { x0 = ev.touches[0].clientX; }, { passive: true });
    dlg.addEventListener("touchend", ev => {
      if (x0 === null) return;
      const dx = ev.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 40) show(i + (dx < 0 ? 1 : -1));
      x0 = null;
    });
  });

  // Community: "did crossplay work for you?" votes and moderated player tips (Cloudflare Worker API).
  document.querySelectorAll("[data-community]").forEach(async el => {
    const d = JSON.parse(el.dataset.community);
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    const api = (path, body) => fetch(d.api + path, body ? {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body)
    } : {}).then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.status); return j; });
    const opts = Object.entries(d.plats).map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join("");
    const vote = el.querySelector("[data-vote]"), post = el.querySelector("[data-post]");
    vote.a.innerHTML = opts; vote.b.innerHTML = opts; post.platform.innerHTML = `<option value="">Prefer not to say</option>${opts}`;
    if (vote.b.options.length > 1) vote.b.selectedIndex = 1;
    const tally = el.querySelector("[data-tally]"), tips = el.querySelector("[data-tips]"), sent = el.querySelector("[data-sent]");
    const showTally = v => {
      const n = v.yes + v.no;
      if (!n) { tally.textContent = "No player reports yet. Be the first!"; return; }
      const pct = Math.round(100 * v.yes / n);
      tally.innerHTML = `<b>${v.yes}</b> of ${n} player${n === 1 ? "" : "s"} said crossplay worked for them.`
        + `<span class="bar" role="img" aria-label="${pct}% said it worked"><i style="width:${pct}%"></i></span>`;
    };
    try {
      const data = await api(`/api/game/${d.slug}`);
      showTally(data.votes);
      tips.innerHTML = data.tips.length ? data.tips.map(t => `<div class="tip"><p>${esc(t.body)}</p><p class="small">`
        + `${esc(t.name || "A player")}${t.platform && d.plats[t.platform] ? " on " + esc(d.plats[t.platform]) : ""}`
        + ` · ${new Date(t.created * 1000).toLocaleDateString(undefined, { month: "short", year: "numeric" })}</p></div>`).join("")
        : `<p class="small">No tips yet. Know a trick for getting crossplay working in ${esc(d.title)}? Share it below.</p>`;
      el.hidden = false;
    } catch (err) { return; }  // API down: leave the section hidden

    vote.addEventListener("submit", async ev => {
      ev.preventDefault();
      const result = ev.submitter && ev.submitter.value;
      vote.querySelectorAll("button").forEach(b => b.disabled = true);
      try {
        showTally((await api("/api/vote", { slug: d.slug, result, a: vote.a.value, b: vote.b.value })).votes);
        tally.insertAdjacentHTML("afterbegin", "<b>Thanks!</b> ");
      } catch (err) { tally.textContent = "Couldn't save that, please try again later."; }
      vote.querySelectorAll("button").forEach(b => b.disabled = false);
    });

    let tsToken = "";
    if (d.turnstile) {
      el.querySelector(".tipform").addEventListener("toggle", () => {
        if (window.turnstile || document.getElementById("ts-js")) return;
        window.onTs = () => window.turnstile.render(el.querySelector("[data-ts]"), { sitekey: d.turnstile, callback: t => tsToken = t });
        const sc = document.createElement("script");
        sc.id = "ts-js"; sc.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onTs"; sc.async = true;
        document.head.appendChild(sc);
      }, { once: true });
    }
    post.addEventListener("submit", async ev => {
      ev.preventDefault();
      const btn = post.querySelector("button"); btn.disabled = true; sent.className = "sent";
      try {
        await api("/api/post", { slug: d.slug, kind: post.kind.value, name: post.name.value, platform: post.platform.value,
          body: post.body.value, website: post.website.value, token: tsToken });
        sent.textContent = post.kind.value === "report" ? "Thanks, we'll check it." : "Thanks! Your tip will appear once it's been checked.";
        post.body.value = "";
      } catch (err) { sent.className = "sent err"; sent.textContent = "Couldn't send that: " + err.message; }
      btn.disabled = false;
    });
  });
})();

// "Your group" on game pages: the platforms saved on this device (the same list the group finder uses),
// checked against this game's crossplay groups, plus a one-tap "did it work?" vote.
(() => {
  const el = document.querySelector("[data-mine]");
  if (!el) return;
  const d = JSON.parse(el.dataset.mine);
  const get = () => { try { const v = JSON.parse(localStorage.getItem("together") || "null"); return Array.isArray(v) ? v : null; } catch (e) { return null; } };
  const put = (v) => { try { localStorage.setItem("together", JSON.stringify(v)); } catch (e) {} };
  const name = (k) => d.names[k] || k;
  const list = (ks) => ks.length < 3 ? ks.map(name).join(" and ") : ks.slice(0, -1).map(name).join(", ") + " and " + name(ks[ks.length - 1]);
  const fits = (gr, k) => gr.p.includes(k) || (k === "switch2" && gr.p.includes("switch"));
  let picks = get(), editing = !picks, voted = false, tally = null;

  const verdict = (S) => {
    const off = S.filter((k) => !d.on.includes(k));
    const offNote = off.length ? ` It isn't out on ${list(off)}.` : "";
    if (S.length === 1) return d.on.includes(S[0]) ? ["yes", `It's on ${name(S[0])}. Add your friends' platforms to check crossplay.`] : ["no", `It isn't out on ${name(S[0])}.`];
    let best = null;
    d.groups.forEach((gr) => { const c = S.filter((k) => fits(gr, k)); if (!best || c.length > best.c.length) best = { gr, c }; });
    if (best && best.c.length === S.length) {
      const lim = S.filter((k) => best.gr.x.includes(k));
      return lim.length ? ["partial", `Partly: ${list(S)} can play together, with limits on ${list(lim)}.`] : ["yes", `Yes! ${list(S)} can all play together.`];
    }
    if (best && best.c.length >= 2) {
      const out = S.filter((k) => !best.c.includes(k) && d.on.includes(k));
      return ["no", `Not all of you. ${list(best.c)} can play together${out.length ? `, but ${list(out)} ${out.length === 1 ? "is" : "are"} matched separately` : ""}.${offNote}`];
    }
    return ["no", `No: none of your platforms share a lobby in this game.${offNote}`];
  };

  const draw = () => {
    const S = [...new Set(picks || [])].filter((k) => d.names[k]);
    const chips = Object.keys(d.names).map((k) => `<button type="button" class="mchip" data-k="${k}" aria-pressed="${S.includes(k)}">${name(k)}</button>`).join("");
    let html = `<div class="mine-head"><b>Your group</b>`;
    if (S.length && !editing) html += ` <span class="mine-plats">${list(S)}</span> <button type="button" class="linkish" data-edit>Change</button>`;
    html += `</div>`;
    if (editing || !S.length) html += `<p class="small">Tap the platforms you and your friends play on. We'll remember them on this device and check every game for you.</p><div class="mchips">${chips}</div>` + (S.length ? `<button type="button" class="btn small" data-done>Done</button>` : "");
    if (S.length) {
      const [k, text] = verdict(S);
      html += `<p class="mine-out v-${k}"><span class="dot"></span>${text}</p>`;
      const vp = S.filter((x) => d.on.includes(x));
      if (d.api && vp.length >= 2 && !editing) {
        html += voted ? `<p class="small mine-vote">Thanks for reporting!</p>`
          : `<p class="mine-vote"><span class="small">Played together? Did crossplay work?</span> <button type="button" class="btn small yes" data-mv="yes">It worked</button> <button type="button" class="btn small no" data-mv="no">It didn't</button></p>`;
      }
    }
    if (tally && tally.yes + tally.no >= 3) html += `<p class="small mine-tally">${tally.yes} of ${tally.yes + tally.no} players said crossplay worked for them. <a href="#community">Tips and reports</a></p>`;
    html += `<p class="small"><a href="${d.finder}">Find every game your group can play together →</a></p>`;
    el.innerHTML = html;
    el.hidden = false;
  };

  el.addEventListener("click", async (ev) => {
    const c = ev.target.closest("[data-k]");
    if (c) {
      const k = c.dataset.k, S = [...new Set(picks || [])];
      picks = S.includes(k) ? S.filter((x) => x !== k) : [...S, k];
      if (picks.length) put(picks); else { picks = null; try { localStorage.removeItem("together"); } catch (e) {} }
      draw();
      el.querySelector(`[data-k="${k}"]`)?.focus();
      return;
    }
    if (ev.target.closest("[data-edit]")) { editing = true; draw(); return; }
    if (ev.target.closest("[data-done]")) { editing = false; draw(); return; }
    const v = ev.target.closest("[data-mv]");
    if (v) {
      const vp = [...new Set(picks)].filter((x) => d.on.includes(x));
      voted = true; draw();
      try {
        const r = await fetch(d.api + "/api/vote", { method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ slug: d.slug, result: v.dataset.mv, a: vp[0], b: vp[1] }) }).then((x) => x.json());
        if (r.votes) { tally = r.votes; draw(); }
      } catch (e) { /* the thanks still shows; the full form lower down works too */ }
      if (window.gtag) window.gtag("event", "crossplay_vote", { result: v.dataset.mv });
    }
  });
  draw();
  if (d.api) fetch(`${d.api}/api/game/${d.slug}`).then((r) => r.json()).then((x) => { tally = x.votes; draw(); }).catch(() => {});
})();

// Email signup prompts: "Tell me…" buttons open the signup box, and a small bar offers it once after a while
// on the page. The bar is easy to close and stays away for 14 days; it never shows to subscribers.
(() => {
  const box = document.querySelector(".signup");
  if (!box) return;
  const form = box.querySelector("form");
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
  const open = () => {
    box.scrollIntoView({ behavior: "smooth", block: "center" });
    box.classList.remove("flash"); void box.offsetWidth; box.classList.add("flash");
    setTimeout(() => form.querySelector('input[type="email"]').focus({ preventScroll: true }), 500);
    if (bar) bar.hidden = true;
  };
  document.addEventListener("click", (ev) => { const b = ev.target.closest("[data-signup]"); if (b) { ev.preventDefault(); open(); } });
  form.addEventListener("submit", () => {
    store("nl-subbed", "1");
    if (window.gtag) window.gtag("event", "sign_up", { method: "email", page: location.pathname });
  });
  let bar = null;
  if (store("nl-subbed") || Date.now() - (+store("nl-bar") || 0) < 14 * 864e5) return;
  bar = document.createElement("div");
  bar.className = "signup-bar";
  bar.hidden = true;
  bar.innerHTML = `<span><b>Free weekly email</b> · ${box.dataset.bar || box.querySelector("h2").textContent}</span>` +
    `<button type="button" class="go" data-signup>Sign up</button><button type="button" class="x" aria-label="No thanks">×</button>`;
  document.body.appendChild(bar);
  bar.querySelector(".x").addEventListener("click", () => { store("nl-bar", String(Date.now())); bar.remove(); });
  let inView = false, shown = false;
  new IntersectionObserver(([en]) => { inView = en.isIntersecting; if (inView) bar.hidden = true; }).observe(box);
  const show = () => {
    if (shown || inView) return;
    shown = true;
    store("nl-bar", String(Date.now()));
    bar.hidden = false;
  };
  setTimeout(show, 25000);
  addEventListener("scroll", () => { if (scrollY > (document.documentElement.scrollHeight - innerHeight) * 0.5) show(); }, { passive: true });

})();
