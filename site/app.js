/* MacroLens app — reads data/*.json (refreshed hourly by GitHub Actions) */
const store = {get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
               set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }};
const S = {lang: store.get("ml-lang", "both"), tab: "today", filter: "all", q: ""};
const D = {prices: [], data: [], cal: [], news: [], status: {}, upd: {}};

const W = (en, bn) => S.lang === "en" ? en : S.lang === "bn" ? bn : `${bn}<span class="en2">${en}</span>`;
const w = o => W(o.en, o.bn);
const Ws = (en, bn) => S.lang === "en" ? en : bn;
const ws = o => Ws(o.en, o.bn);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const safeUrl = u => /^https:\/\//.test(u || "") ? u : "#";
const ext = (u, t) => `<a class="ext" href="${esc(safeUrl(u))}" target="_blank" rel="noopener">${t} ↗</a>`;
const TZ = "Asia/Kolkata";
const fmtT = (iso, o) => new Intl.DateTimeFormat(S.lang === "en" ? "en-IN" : "bn-IN", Object.assign({timeZone: TZ}, o)).format(new Date(iso));
const hm = iso => new Intl.DateTimeFormat("en-US", {timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true}).format(new Date(iso)).replace(" AM", " am").replace(" PM", " pm");
const dayKey = iso => new Intl.DateTimeFormat("en-CA", {timeZone: TZ}).format(new Date(iso));
const ago = iso => { const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 60) return Ws(`${Math.max(m, 1)} min ago`, `${Math.max(m, 1)} মিনিট আগে`);
  const h = Math.round(m / 60); if (h < 24) return Ws(`${h} h ago`, `${h} ঘণ্টা আগে`);
  const d = Math.round(h / 24); return Ws(`${d} d ago`, `${d} দিন আগে`); };
const until = iso => { let m = Math.round((new Date(iso) - Date.now()) / 60000); if (m <= 0) return null;
  const d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60); m = m % 60;
  return d ? Ws(`in ${d}d ${h}h`, `${d} দিন ${h} ঘণ্টা পরে`) : h ? Ws(`in ${h}h ${m}m`, `${h} ঘণ্টা ${m} মিনিট পরে`) : Ws(`in ${m} min`, `${m} মিনিট পরে`); };

const DEC = {usdinr: 2, gold: 1, silver: 2, copper: 3, natgas: 3, brent: 2, wti: 2, aluminium: 0, vix: 2, dxy: 2, nifty: 0, banknifty: 0, us10y: 2};
const num = (v, d = 2) => v == null || isNaN(v) ? "—" : Number(v).toLocaleString("en-IN", {minimumFractionDigits: d, maximumFractionDigits: d});
const signed = (v, d) => (v > 0 ? "+" : "") + num(v, d);
const CHANGE_UNITS = {api_crude: 1, eia_crude: 1, eia_gas: 1, us_nfp: 1, cot_copper: 1, cot_gold: 1, cot_silver: 1, cot_crude: 1, cot_natgas: 1};
function dv(id, v, unit) {
  if (v == null) return "—";
  const d = /eia_crude|api_crude/.test(id) ? 3 : /cot_|_pmi|ism_|india_gdp/.test(id) ? 1 : /us_nfp|eia_gas|us_claims|rig_count/.test(id) ? 0 : 2;
  const s = CHANGE_UNITS[id] ? signed(v, d) : num(v, d);
  return unit === "%" ? s + "%" : unit ? `${s} ${esc(unit)}` : s;
}

/* ---------------- updates ---------------- */
let APPV = null;
async function checkVersion() {
  try { const r = await fetch("version.json?t=" + Date.now(), {cache: "no-store"}); const v = (await r.json()).v;
    if (APPV === null) APPV = v; else if (v !== APPV) document.getElementById("newver").hidden = false;
    return v; } catch (e) { return null; }
}
async function updateNow(btn) {
  if (btn) { btn.classList.add("spin"); btn.disabled = true; }
  try { const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (reg) await reg.update(); } catch (e) {}
  try { if (window.caches) for (const k of await caches.keys()) await caches.delete(k); } catch (e) {}
  location.replace(location.pathname + "?u=" + Date.now() + location.hash);
}
/* ---------------- loading ---------------- */
async function j(f) { const r = await fetch(`data/${f}?t=${Math.floor(Date.now() / 300000)}`); if (!r.ok) throw new Error(f); return r.json(); }
async function load() {
  const [p, d, c, n, s] = await Promise.allSettled([j("prices.json"), j("data.json"), j("calendar.json"), j("news.json"), j("status.json")]);
  if (p.value) { D.prices = p.value.items; D.upd.prices = p.value.updated; }
  if (d.value) { D.data = d.value.items; D.upd.data = d.value.updated; }
  if (c.value) { D.cal = c.value.events.filter(e => EVENTS[e.id]); }
  if (n.value) { D.news = n.value.items; }
  if (s.value) { D.status = s.value; }
  render();
}

/* ---------------- pieces ---------------- */
const imp = n => `<span class="imp" aria-label="importance ${n} of 3">${[1, 2, 3].map(i => `<span class="${i <= n ? "on" : "off"}">●</span>`).join("")}</span>`;
const chTag = c => CHAPTERS[c] ? `<button class="tag" data-ch="${c}">${CHAPTERS[c].ic} ${Ws(CHAPTERS[c].en, CHAPTERS[c].bn)}</button>` : "";
let SPK = 0;
function spark(a, bars, inv) {
  if (!a || a.length < 2) return "";
  const n = a.length;
  if (bars) { const mn = Math.min(0, ...a), mx = Math.max(0, ...a), r = mx - mn || 1, z = 32 - (0 - mn) / r * 30;
    return `<svg class="spark" viewBox="0 0 120 34" preserveAspectRatio="none" aria-hidden="true">${a.map((v, i) => { const y = 32 - (v - mn) / r * 30, x = i * (120 / n) + 1.5;
      const good = inv ? v < 0 : v > 0; return `<rect class="bar" style="animation-delay:${i * 60}ms" x="${x}" y="${Math.min(y, z)}" width="${Math.max(120 / n - 3, 2)}" height="${Math.max(1.2, Math.abs(z - y))}" rx="1.5" fill="${good ? "var(--up)" : "var(--dn)"}"/>`; }).join("")}</svg>`; }
  const mn = Math.min(...a), mx = Math.max(...a), r = mx - mn || 1, id = "sg" + (SPK++);
  const pts = a.map((v, i) => `${(i / (n - 1)) * 116 + 2},${30 - (v - mn) / r * 26}`).join(" "), c = a[n - 1] >= a[n - 2] ? "var(--up)" : "var(--dn)";
  return `<svg class="spark" viewBox="0 0 120 34" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".35"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs><polygon points="2,34 ${pts} 118,34" fill="url(#${id})"/><polyline class="ln" points="${pts}" fill="none" stroke="${c}" stroke-width="2.2" vector-effect="non-scaling-stroke"/></svg>`;
}
function tkHTML(p) {
  const c = p.pct || 0, d = DEC[p.id] ?? 2;
  return `<a class="tk${p.stale ? " stale" : ""}" href="${esc(safeUrl(p.url))}" target="_blank" rel="noopener"><b>${esc(p.name)} ↗</b><span>${num(p.price, d)}</span><i class="${c > 0 ? "up" : c < 0 ? "dn" : ""}">${c > 0 ? "▲" : c < 0 ? "▼" : "•"}${Math.abs(c).toFixed(2)}%</i></a>`;
}
function scBox(e, compact) {
  const k = EVENTS[e.id]; if (!k || !k.hi) return "";
  const pv = e.prev != null ? ` (${Ws("prev", "আগের")} ${dv(e.id === "cot" ? "cot_copper" : e.id, e.prev, e.unit)})` : "";
  return `<div class="scen"><div class="sh">🔮 ${Ws("Before release — be ready", "রিলিজের আগে — প্রস্তুত থাকুন")}</div><div class="sg">${["hi", "lo"].map(s => `<div class="sc"><div class="sl">${s === "hi" ? "⬆" : "⬇"} ${ws(k[s])}${s === "hi" ? pv : ""}</div><div class="si">${k[s].i.map(([n, u]) => `<span class="ib ${u ? "up" : "dn"}">${esc(n)} ${u ? "▲" : "▼"}</span>`).join("")}</div></div>`).join("")}</div>${k.note ? `<div class="sn">💡 ${ws(k.note)}</div>` : ""}${compact ? "" : `<div class="sn">${Ws("Usual market reaction, not a guarantee. Compare with the market forecast too — the bigger the surprise, the bigger the move.", "সাধারণ বাজার প্রতিক্রিয়া, নিশ্চয়তা নয়। বাজারের প্রত্যাশার সাথেও তুলনা করুন — চমক যত বড়, নড়াচড়া তত বড়।")} ${ext("https://tradingeconomics.com/calendar", Ws("Forecasts", "প্রত্যাশা"))}</div>`}</div>`;
}
function nums(e) {
  const id = e.id === "cot" ? "cot_copper" : e.id, past = new Date(e.ts) < Date.now();
  const pv = e.prev_exact ? esc(e.prev_exact) : e.prev != null ? dv(id, e.prev, e.unit) : e.prev_txt ? esc(e.prev_txt) : "—";
  let act = "—";
  if (e.actual != null) {
    const ref = e.fc != null && !isNaN(parseFloat(e.fc)) ? parseFloat(e.fc) : e.prev;
    const cls = ref == null ? "" : e.actual > ref ? "up" : e.actual < ref ? "dn" : "";
    act = `<b class="${cls}">${e.act_exact ? esc(e.act_exact) : dv(id, e.actual, e.unit)}</b>`;
  } else if (e.act_txt) act = `<b>${esc(e.act_txt)}</b>`;
  else if (past) act = `<span class="pend">${Ws("updating…", "আপডেট হচ্ছে…")}</span>`;
  const k = EVENTS[e.id] || {}, su = e.src_url || k.u;
  return `${Ws("Prev", "আগের")} ${pv}${e.fc ? `<br>${Ws("Fcst", "প্রত্যাশা")} <b>${esc(e.fc)}</b>` : ""}<br>${Ws("Actual", "প্রকৃত")} ${act}${su ? `<br><a class="ext srcl" href="${esc(safeUrl(su))}" target="_blank" rel="noopener">${Ws("Source", "সোর্স")}${e.src ? ": " + esc(e.src) : ""} ↗</a>` : ""}`;
}
function evRow(e) {
  const k = EVENTS[e.id], past = new Date(e.ts) < Date.now(), u = until(e.ts);
  return `<details class="x evr${past && e.actual == null ? " past" : ""}"><summary class="evh"><div class="tm">${hm(e.ts)}<br>${k.ctry}</div><div class="mid"><b>${w(k.n)}</b><div style="margin-top:3px">${imp(k.imp)} ${chTag(k.ch)} ${u ? `<span class="badge soon">${u}</span>` : past ? `<span class="badge">${Ws("released", "প্রকাশিত")}</span>` : ""} <span class="tap">🔮 ${Ws("tap", "ট্যাপ")}</span>${e.approx ? ` <span class="badge">${Ws("date approx.", "আনুমানিক তারিখ")}</span>` : ""}</div></div><div class="nums">${nums(e)}</div></summary><div class="exp"><div class="why"><b>${Ws("Why it matters", "কেন গুরুত্বপূর্ণ")}:</b> ${w(k.why)}<div style="margin-top:5px">${ext(k.u, Ws("Official release page", "অফিসিয়াল রিলিজ পেজ"))}${e.src_url && e.src_url !== k.u ? " · " + ext(e.src_url, Ws("Data source", "ডেটা সোর্স") + (e.src ? ": " + esc(e.src) : "")) : ""}</div></div>${scBox(e)}</div></details>`;
}
function newsInfo(n) {
  for (const r of NEWS_RULES) if (r.re.test(n.t)) return r;
  return {why: CH_WHY[n.ch], i: []};
}
function newsCard(n) {
  const r = newsInfo(n);
  return `<article class="card news"><div class="src">${n.official ? "🏛️ " : ""}${esc(n.s)} · ${ago(n.ts)}</div><h3><a class="hl" href="${esc(safeUrl(n.u))}" target="_blank" rel="noopener">${esc(n.t)} ↗</a></h3><div class="why"><b>${Ws("Why it matters", "কেন গুরুত্বপূর্ণ")}:</b> ${w(r.why)}</div><div class="imps">${chTag(n.ch)}${r.i.map(([k, u]) => `<span class="ib ${u ? "up" : "dn"}">${esc(k)} ${u ? "▲" : "▼"}</span>`).join("")}</div></article>`;
}
function dataCard(d) {
  const k = DATA_INFO[d.id]; if (!k) return "";
  const ch = d.prev != null ? d.value - d.prev : 0;
  return `<div class="card dc"><div class="nm">${w(k.n)}</div><div class="v">${d.value_txt ? esc(d.value_txt) : dv(d.id, d.value, d.unit)}</div><div class="pv">${Ws("Prev", "আগের")}: ${d.prev_txt ? esc(d.prev_txt) : dv(d.id, d.prev, d.unit)}${!k.bars && ch ? ` <span class="${ch > 0 ? "up" : "dn"}">${ch > 0 ? "▲" : "▼"}</span>` : ""}${d.level != null ? ` · ${Ws("level", "মোট")} ${num(d.level, 1)}` : ""}</div>${spark(d.hist, k.bars, k.inv)}<div class="upd">${esc(d.date)}${d.stale ? " ⚠" : ""} · ${ext(d.url, esc(d.src || Ws("Source", "সোর্স")))}</div></div>`;
}
function chips() {
  return `<div class="chips">${[["all", {en: "All", bn: "সব"}, "🗂️"], ...Object.entries(CHAPTERS).map(([k, v]) => [k, v, v.ic])].map(([k, v, ic]) => `<button class="chip" data-f="${k}" aria-pressed="${S.filter === k}">${ic} ${ws(v)}</button>`).join("")}</div>`;
}
const F = (a, get) => S.filter === "all" ? a : a.filter(x => get(x) === S.filter);
const upcoming = () => D.cal.filter(e => new Date(e.ts) > Date.now() - 30 * 60000);

/* ---------------- views ---------------- */
const V = {
  today() {
    const up = upcoming(), big = up.filter(e => EVENTS[e.id].imp === 3), nx = big[0] || up[0];
    const key = ["rbi_repo", "india_cpi", "india_gdp", "india_pmi", "us_nfp", "us_cpi", "ism_mfg", "china_nbs_pmi", "eia_crude", "eia_gas", "api_crude", "fed_funds"];
    const cards = key.map(id => D.data.find(d => d.id === id)).filter(Boolean);
    let h = "";
    if (nx) { const k = EVENTS[nx.id], q = k.hi.i[0];
      h += `<h2>🎯 ${W("Next big release", "পরের বড় রিলিজ")}</h2><div class="card herocard flip" id="hero"><div class="in"><div class="face"><div class="hero">
        <div class="ring"><svg viewBox="0 0 120 120"><defs><linearGradient id="rg"><stop offset="0" stop-color="#00f0ff"/><stop offset="1" stop-color="#ff2bd6"/></linearGradient></defs><circle cx="60" cy="60" r="52" fill="none" stroke="rgba(0,240,255,.12)" stroke-width="9"/><circle id="arc" cx="60" cy="60" r="52" fill="none" stroke="url(#rg)" stroke-width="9" stroke-linecap="round" stroke-dasharray="327" stroke-dashoffset="327" style="transition:stroke-dashoffset 1s"/></svg><div class="t"><div><b id="cdn" data-ts="${nx.ts}">--:--</b><small>${Ws("until release", "রিলিজ বাকি")}</small></div></div></div>
        <div><div class="ev-t">${fmtT(nx.ts, {weekday: "short", day: "numeric", month: "short"})} · ${hm(nx.ts)} IST ${k.ctry} · ${imp(k.imp)}</div><div class="ev-n">${w(k.n)}</div><div style="font-size:13px;margin:2px 0 6px">${nums(nx).split("<br>").join(" · ")}</div>${chTag(k.ch)} ${ext(k.u, Ws("Official", "অফিসিয়াল"))}</div></div>
        <div class="why" style="margin-top:10px"><b>${Ws("Why it matters", "কেন গুরুত্বপূর্ণ")}:</b> ${w(k.why)}</div>${scBox(nx, true)}
        <div class="ev-t" style="text-align:center;margin-top:8px">🔄 ${Ws("Tap the card to practise", "অনুশীলনের জন্য কার্ডে ট্যাপ করুন")}</div></div>
        <div class="face back"><div><div class="ev-t">🧠 ${Ws("PRACTICE", "অনুশীলন")}</div><div class="ev-n" style="font-size:16px">${Ws(`If ${k.n.en} comes in “${k.hi.en.toLowerCase()}”, what usually happens to ${q[0]}?`, `${k.n.bn} যদি “${k.hi.bn}” হয়, ${q[0]}-এর সাধারণত কী হয়?`)}</div><div class="sg" style="margin-top:10px"><button class="qbtn up" data-ans="${q[1] ? 1 : 0}" data-pick="1">▲ ${Ws("Rises", "বাড়ে")}</button><button class="qbtn dn" data-ans="${q[1] ? 0 : 1}" data-pick="0">▼ ${Ws("Falls", "কমে")}</button></div><div id="qres" class="ev-t" style="margin-top:10px;min-height:2.6em"></div></div></div></div></div>`; }
    // market mood from real moves: equities up / VIX down / rupee firm = risk-on
    const pc = id => (D.prices.find(p => p.id === id) || {}).pct || 0;
    const score = (pc("nifty") + pc("banknifty")) / 2 - pc("vix") / 5 - pc("usdinr") / 2 + pc("copper") / 4 - pc("gold") / 6;
    const ang = Math.max(-80, Math.min(80, score * 45)), mood = score > .3 ? W("Risk-on", "ঝুঁকি নেওয়ার মেজাজ") : score < -.3 ? W("Cautious — risk-off", "সতর্ক — ঝুঁকি এড়ানো") : W("Neutral", "নিরপেক্ষ");
    const arrow = id => { const v = pc(id); return v > 0 ? "▲" : v < 0 ? "▼" : "•"; };
    h = `<div class="dash"><div class="colA">${h}`;
    if (D.prices.length) h += `<div class="row2"><div><h2>🧭 ${W("Market mood", "বাজারের মেজাজ")}</h2><div class="card gauge"><svg viewBox="0 0 200 118"><defs><linearGradient id="gg"><stop offset="0" stop-color="#ff4d6d"/><stop offset=".5" stop-color="#ffd23f"/><stop offset="1" stop-color="#2dffa2"/></linearGradient></defs><path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="url(#gg)" stroke-width="14" stroke-linecap="round"/><g class="needle" id="needle" data-a="${ang}" style="transform:rotate(-80deg)"><line x1="100" y1="100" x2="100" y2="32" stroke="#e8f6ff" stroke-width="3.5" stroke-linecap="round"/><circle cx="100" cy="100" r="7" fill="#e8f6ff"/></g><text x="20" y="116" font-size="10" fill="#8593ab">RISK-OFF</text><text x="180" y="116" font-size="10" fill="#8593ab" text-anchor="end">RISK-ON</text></svg><div style="font-weight:800">${mood}</div><div class="ev-t">Nifty ${arrow("nifty")} · VIX ${arrow("vix")} · ${Ws("Rupee", "রুপি")} ${pc("usdinr") > 0 ? "▼" : "▲"} · Gold ${arrow("gold")}</div></div></div>
      <div><h2>🔥 ${W("Heatmap", "হিটম্যাপ")}</h2><div class="card heat">${D.prices.map(p => { const c = p.pct || 0, a = Math.min(Math.abs(c) / 2, 1), col = c >= 0 ? "45,255,162" : "255,77,109";
        return `<a class="hc" href="${esc(safeUrl(p.url))}" target="_blank" rel="noopener" style="background:rgba(${col},${.08 + a * .32});border:1px solid rgba(${col},.4)"><b>${esc(p.name)}</b><span>${c > 0 ? "+" : ""}${c.toFixed(2)}%</span></a>`; }).join("")}</div></div></div>`;
    h += `<h2>⏰ ${W("Coming up", "আসছে")}<button class="more" data-go="cal">${Ws("Calendar →", "ক্যালেন্ডার →")}</button></h2><div class="card tl">${up.filter(e => EVENTS[e.id].imp >= 2).slice(nx ? 1 : 0, 9).map(e => { const k = EVENTS[e.id];
      return `<div class="tli${k.imp === 3 ? " big" : ""}" data-go="cal"><span class="tm">${fmtT(e.ts, {weekday: "short", day: "numeric", month: "short"})} · ${hm(e.ts)} IST ${k.ctry} · <span class="cd">${until(e.ts) || ""}</span></span><b>${w(k.n)}</b></div>`; }).join("") || `<div class="empty">—</div>`}</div>`;
    h += `</div><div class="colB">`;
    h += `<h2>📈 ${W("Key numbers", "মূল সংখ্যা")}<button class="more" data-go="data">${Ws("All data →", "সব ডেটা →")}</button></h2><div class="grid">${cards.map(dataCard).join("")}</div>`;
    h += `<h2>📰 ${W("News that moves your trades", "যে খবর ট্রেড নাড়ায়")}<button class="more" data-go="news">${Ws("All →", "সব →")}</button></h2><div class="ncar">${D.news.slice(0, 8).map(newsCard).join("")}</div></div></div>`;
    return h;
  },
  cal() {
    let h = `<h2>🗓️ ${W("Release calendar (IST)", "রিলিজ ক্যালেন্ডার (IST)")}</h2>${chips()}<p style="font-size:12.5px;color:var(--mut);margin:2px 0">${W("Tap an event: why it matters + what moves if the number is higher or lower.", "ইভেন্টে ট্যাপ করুন: কেন গুরুত্বপূর্ণ + সংখ্যা বেশি বা কম হলে কী নড়বে।")}</p>`;
    const today = dayKey(new Date().toISOString()), groups = {};
    F(D.cal.filter(e => new Date(e.ts) > Date.now() - 36 * 3600000), e => EVENTS[e.id].ch).forEach(e => (groups[dayKey(e.ts)] = groups[dayKey(e.ts)] || []).push(e));
    const keys = Object.keys(groups).sort();
    if (!keys.length) h += `<div class="empty">${Ws("No events in this group.", "এই বিভাগে কোনো ইভেন্ট নেই।")}</div>`;
    keys.forEach(k => { h += `<div class="day${k === today ? " today" : ""}">${k === today ? Ws("Today · ", "আজ · ") : ""}${fmtT(groups[k][0].ts, {weekday: "long", day: "numeric", month: "short"})}</div>${groups[k].map(evRow).join("")}`; });
    return h + `<div class="note">${W("US weekly releases can shift by a day around US holidays (e.g. 25 Dec). Exact market forecasts: ", "US ছুটির আশেপাশে সাপ্তাহিক রিলিজ একদিন সরে যেতে পারে (যেমন ২৫ ডিসে)। বাজারের প্রত্যাশা: ")}${ext("https://tradingeconomics.com/calendar", "Trading Economics")} · ${ext("https://in.investing.com/economic-calendar/", "Investing.com")}</div>`;
  },
  data() {
    let h = `<h2>📊 ${W("Data by chapter", "অধ্যায় অনুযায়ী ডেটা")}</h2>${chips()}`;
    const grp = {};
    F(D.data.filter(d => DATA_INFO[d.id]), d => DATA_INFO[d.id].ch).forEach(d => (grp[DATA_INFO[d.id].ch] = grp[DATA_INFO[d.id].ch] || []).push(d));
    for (const c of Object.keys(CHAPTERS)) if (grp[c]) h += `<h2 style="font-size:14.5px">${CHAPTERS[c].ic} ${w(CHAPTERS[c])}</h2><div class="grid">${grp[c].map(dataCard).join("")}</div>`;
    const pr = F(D.prices, p => PRICE_CH[p.id]);
    if (pr.length) h += `<h2 style="font-size:14.5px">💹 ${W("Prices (delayed)", "দাম (বিলম্বিত)")}</h2><div class="grid">${pr.map(p => `<div class="card dc"><div class="nm">${esc(p.name)} ${p.unit ? `<small>(${esc(p.unit)})</small>` : ""}</div><div class="v">${num(p.price, DEC[p.id] ?? 2)}</div><div class="pv"><span class="${p.pct > 0 ? "up" : p.pct < 0 ? "dn" : ""}">${p.pct > 0 ? "▲" : p.pct < 0 ? "▼" : ""} ${Math.abs(p.pct || 0).toFixed(2)}%</span></div>${spark(p.closes)}<div class="upd">${Ws("1 month", "১ মাস")} · ${ext(p.url, Ws("Chart", "চার্ট"))}</div></div>`).join("")}</div>`;
    if (!D.data.length) h += `<div class="empty">${Ws("Data is loading for the first time…", "প্রথমবার ডেটা লোড হচ্ছে…")}</div>`;
    return h;
  },
  news() {
    const q = S.q.trim().toLowerCase();
    const list = F(D.news, n => n.ch).filter(n => !q || n.t.toLowerCase().includes(q) || (n.s || "").toLowerCase().includes(q));
    return `<h2>📰 ${W("News feed", "খবর")}</h2><input class="search" id="q" type="search" placeholder="${Ws("Search news… (e.g. copper, RBI, OPEC)", "খবর খুঁজুন… (যেমন copper, RBI, OPEC)")}" value="${esc(S.q)}">${chips()}<div class="nlist">${list.slice(0, 80).map(newsCard).join("")}</div>${list.length ? "" : `<div class="empty">${Ws("No news found.", "কোনো খবর পাওয়া যায়নি।")}</div>`}<div class="note">${W("Headlines from Google News and RBI, refreshed every hour. 'Why it matters' is added automatically from keywords — always read the full story.", "Google News ও RBI থেকে শিরোনাম, প্রতি ঘণ্টায় নতুন। 'কেন গুরুত্বপূর্ণ' কীওয়ার্ড থেকে নিজে যোগ হয় — পুরো খবর পড়ে নিন।")}</div>`;
  },
  more() {
    const src = D.status.sources || {}, names = Object.keys(src).sort(), good = names.filter(n => src[n].ok).length;
    return `<h2>📚 ${W("Your chapters", "আপনার অধ্যায়")}</h2>
 ${Object.entries(CHAPTERS).map(([k, c]) => `<div class="card chrow"><div class="ic">${c.ic}</div><div class="cn"><b>${ws(c)}</b><small>${D.data.filter(d => DATA_INFO[d.id] && DATA_INFO[d.id].ch === k).length} ${Ws("data", "ডেটা")} · ${D.news.filter(d => d.ch === k).length} ${Ws("news", "খবর")} · ${D.cal.filter(e => EVENTS[e.id].ch === k && new Date(e.ts) > Date.now()).length} ${Ws("events", "ইভেন্ট")}</small></div><button class="chip" data-f2="${k}">${Ws("News", "খবর")}</button></div>`).join("")}
 <div class="note">➕ ${W("New chapter in your book? Tell Claude — its data, events and news keywords will be added here.", "বইয়ে নতুন অধ্যায়? Claude-কে বলুন — তার ডেটা, ইভেন্ট ও খবরের কীওয়ার্ড এখানে যোগ হবে।")}</div>
 <h2>📲 ${W("Install on your phone", "ফোনে ইনস্টল করুন")}</h2><div class="card" style="font-size:13.5px">${W("Android (Chrome): menu ⋮ → <b>Add to Home screen</b> / Install app.<br>iPhone (Safari): Share → <b>Add to Home Screen</b>.<br>Computer (Chrome/Edge): install icon in the address bar.", "Android (Chrome): মেনু ⋮ → <b>Add to Home screen</b> / Install app।<br>iPhone (Safari): Share → <b>Add to Home Screen</b>।<br>কম্পিউটার (Chrome/Edge): অ্যাড্রেস বারের ইনস্টল আইকন।")}</div>
 <h2>🔌 ${W("Data sources", "ডেটা সোর্স")} <span class="badge ${good === names.length ? "live" : "soon"}">${good}/${names.length} ${Ws("working", "চালু")}</span></h2>
 <div class="card">${names.map(n => `<div class="srcrow"><span>${esc(n)}</span><em class="${src[n].ok ? "ok" : "bad"}">${src[n].ok ? "✓" : "⚠"} ${esc(src[n].msg)}</em></div>`).join("") || `<div class="empty">—</div>`}</div>
 <div class="note">${W("Updated automatically every hour by GitHub (free). Prices are delayed, not live ticks. Not investment advice — for study.", "GitHub প্রতি ঘণ্টায় নিজে আপডেট করে (ফ্রি)। দাম বিলম্বিত, লাইভ টিক নয়। বিনিয়োগ পরামর্শ নয় — পড়াশোনার জন্য।")}<br>${ext("https://github.com/shantanubhoumik66-afk/Macrolens/actions/workflows/update.yml", Ws("Collect fresh data now (GitHub → Run workflow)", "এখনই নতুন ডেটা আনুন (GitHub → Run workflow)"))}<br>${Ws("Last update", "শেষ আপডেট")}: ${D.status.updated ? fmtT(D.status.updated, {day: "numeric", month: "short"}) + " · " + hm(D.status.updated) + " IST" : "—"}</div>`;
  }
};

const NAV = [["today", {en: "Today", bn: "আজ"}, '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'],
  ["cal", {en: "Calendar", bn: "ক্যালেন্ডার"}, '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'],
  ["data", {en: "Data", bn: "ডেটা"}, '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'],
  ["news", {en: "News", bn: "খবর"}, '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h10M7 12h10M7 16h6"/>'],
  ["more", {en: "Chapters", bn: "অধ্যায়"}, '<path d="M4 5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1-2-2zM4 17a2 2 0 0 1 2-2h13"/>']];

function render() {
  document.documentElement.lang = S.lang === "en" ? "en" : "bn";
  document.getElementById("ttl").innerHTML = `MacroLens<small>${W("See the market clearly — news & data", "বাজারকে পরিষ্কার দেখুন — খবর ও ডেটা")}</small>`;
  document.querySelectorAll("[data-lang]").forEach(b => b.setAttribute("aria-pressed", b.dataset.lang === S.lang));
  const ub = document.getElementById("upbtn"); if (ub && !ub.disabled) ub.innerHTML = `<i>⟳</i> ${Ws("Update", "আপডেট")}`;
  const nv = document.getElementById("newver"); if (nv) nv.firstChild.textContent = Ws("✨ New version available ", "✨ নতুন ভার্সন এসেছে ");
  const nb = document.getElementById("newverbtn"); if (nb) nb.textContent = Ws("Update now", "এখনই আপডেট");
  document.getElementById("upd").textContent = D.upd.prices ? `${Ws("Updated", "আপডেট")} ${ago(D.upd.prices)}` : "";
  { const tk = D.prices.map(tkHTML).join(""); document.getElementById("ticker").innerHTML = tk + tk; }
  const open = [...document.querySelectorAll("details[open]")].map(d => [...d.parentNode.children].indexOf(d));
  document.getElementById("view").innerHTML = V[S.tab]();
  document.getElementById("nav").innerHTML = NAV.map(([k, l, ic]) => `<button data-go="${k}"${S.tab === k ? ' aria-current="page"' : ""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ic}</svg>${ws(l)}</button>`).join("");
  afterRender();
  const qi = document.getElementById("q");
  if (qi) qi.addEventListener("input", e => { S.q = e.target.value; const pos = e.target.selectionStart; render(); const n = document.getElementById("q"); n.focus(); n.setSelectionRange(pos, pos); });
}
const go = (tab, filter = "all") => { S.tab = tab; S.filter = filter; render(); scrollTo(0, 0); try { history.replaceState(null, "", "#" + tab); } catch (e) {} };
document.addEventListener("click", e => {
  const fl = e.target.closest(".flip");
  const t = e.target.closest("button,.tli"); 
  if (!t && fl && !e.target.closest("a")) { fl.classList.toggle("f"); return; }
  if (!t) return;
  if (t.dataset.pick != null) { e.stopPropagation(); const r = document.getElementById("qres"); r.innerHTML = t.dataset.ans === "1" ? `<span class="up">✓ ${Ws("Right!", "ঠিক!")}</span> ${Ws("Tap the card to flip back.", "ফিরতে কার্ডে ট্যাপ করুন।")}` : `<span class="dn">✗ ${Ws("Not quite — check the scenario box.", "হয়নি — সিনারিও বক্স দেখুন।")}</span>`; return; }
  if (t.id === "upbtn" || t.id === "newverbtn") { updateNow(t); return; }
  if (t.dataset.lang) { S.lang = t.dataset.lang; store.set("ml-lang", S.lang); render(); return; }
  if (t.dataset.go) { go(t.dataset.go); return; }
  if (t.dataset.f) { S.filter = t.dataset.f; render(); return; }
  if (t.dataset.f2) { go("news", t.dataset.f2); return; }
  if (t.dataset.ch) { e.preventDefault(); go(S.tab === "today" || S.tab === "more" ? "news" : S.tab, t.dataset.ch); }
});
const h0 = location.hash.slice(1); if (V[h0]) S.tab = h0;
function tick() {
  const c = document.getElementById("clock"); if (c) c.textContent = hm(new Date().toISOString()) + " IST";
  const el = document.getElementById("cdn"); if (!el) return;
  const left = Math.max(new Date(el.dataset.ts) - Date.now(), 0), d = Math.floor(left / 864e5), hh = Math.floor(left % 864e5 / 36e5), mm = Math.floor(left % 36e5 / 6e4), ss = Math.floor(left % 6e4 / 1e3);
  el.textContent = !left ? Ws("NOW", "এখন") : d ? `${d}d ${hh}h` : `${hh}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
  const arc = document.getElementById("arc"); if (arc) arc.style.strokeDashoffset = 327 * Math.min(left / (24 * 36e5), 1);
}
function afterRender() { const n = document.getElementById("needle"); if (n) requestAnimationFrame(() => requestAnimationFrame(() => { n.style.transform = `rotate(${n.dataset.a}deg)`; })); tick(); }
render(); load(); checkVersion();
setInterval(tick, 1000);
setInterval(checkVersion, 10 * 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { load(); checkVersion(); } });
setInterval(() => { if (!document.hidden && !document.querySelector("details[open]") && !document.getElementById("q") && !document.querySelector(".flip.f")) render(); }, 60000);   // refresh countdowns
setInterval(() => { if (!document.hidden) load(); }, 15 * 60000);  // pick up the hourly data
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
