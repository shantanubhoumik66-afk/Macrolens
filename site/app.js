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
  try { if (navigator.serviceWorker) for (const reg of await navigator.serviceWorker.getRegistrations()) await reg.unregister(); } catch (e) {}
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
  return `<details class="x evr${past && e.actual == null ? " past" : ""}"><summary class="evh"><div class="tm">${hm(e.ts)}<br>${k.ctry}</div><div class="mid"><b>${w(k.n)}</b><div style="margin-top:3px">${imp(k.imp)} ${chTag(k.ch)} ${u ? `<span class="badge soon">${u}</span>` : past ? `<span class="badge">${Ws("released", "প্রকাশিত")}</span>` : ""} <span class="tap">🔮 ${Ws("tap", "ট্যাপ")}</span>${e.approx ? ` <span class="badge">${Ws("date approx.", "আনুমানিক তারিখ")}</span>` : ""}</div></div><div class="nums">${nums(e)}</div>${!past ? `<button class="bell${ALERTS[alKey(e)] ? " on" : ""}" data-bell="${esc(alKey(e))}" aria-label="Alert">${ALERTS[alKey(e)] ? (ALERTS[alKey(e)].mode === "rep3" ? "🔔×3" : "🔔") : "🔕"}</button>` : ""}</summary><div class="exp"><div class="why"><b>${Ws("Why it matters", "কেন গুরুত্বপূর্ণ")}:</b> ${w(k.why)}<div style="margin-top:5px">${ext(k.u, Ws("Official release page", "অফিসিয়াল রিলিজ পেজ"))}${e.src_url && e.src_url !== k.u ? " · " + ext(e.src_url, Ws("Data source", "ডেটা সোর্স") + (e.src ? ": " + esc(e.src) : "")) : ""}</div></div>${scBox(e)}</div></details>`;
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


/* ---------------- Signals: your API vs EIA crude rule (from COMMODITY CRUDE OIL DATA CALCULATION.xlsx) ----------------
   Difference = Actual − Previous (for API and for EIA)
   1. F of both positive and |F EIA| > |F API|  → SELL setup (only if price trades below the 10-min candle after EIA)
   2. F of both negative and |F EIA| > |F API|  → BUY setup  (only if price trades above that candle)
   3. API and EIA point different ways, or |F EIA| ≤ |F API| → NO TRADE                                                  */
function crudeRule(api, eia) {
  const r = {steps: []};
  if (!api) { r.state = "nodata"; return r; }
  r.fA = +(api.a - api.p).toFixed(3);
  r.steps.push([true, Ws(`API difference = ${fx(api.a)} − (${fx(api.p)}) = ${fx(r.fA)}`, `API পার্থক্য = ${fx(api.a)} − (${fx(api.p)}) = ${fx(r.fA)}`)]);
  if (!eia) {
    r.state = "wait";
    if (r.fA !== 0) { r.side = r.fA < 0 ? "BUY" : "SELL"; }
    return r;
  }
  r.fE = +(eia.a - eia.p).toFixed(3);
  r.steps.push([true, Ws(`EIA difference = ${fx(eia.a)} − (${fx(eia.p)}) = ${fx(r.fE)}`, `EIA পার্থক্য = ${fx(eia.a)} − (${fx(eia.p)}) = ${fx(r.fE)}`)]);
  const same = r.fA !== 0 && r.fE !== 0 && Math.sign(r.fA) === Math.sign(r.fE);
  r.steps.push([same, same ? Ws("API and EIA point the same way", "API ও EIA একই দিকে") : Ws("API and EIA are different (one up, one down) → Rule 3", "API ও EIA ভিন্ন (একটা বাড়ে, একটা কমে) → নিয়ম ৩")]);
  if (!same) { r.state = "none"; r.reason = Ws("Different data", "ভিন্ন ডেটা"); return r; }
  const stronger = Math.abs(r.fE) > Math.abs(r.fA);
  r.steps.push([stronger, stronger ? Ws(`EIA is stronger: |${fx(r.fE)}| > |${fx(r.fA)}|`, `EIA বেশি শক্তিশালী: |${fx(r.fE)}| > |${fx(r.fA)}|`) : Ws(`EIA < API: |${fx(r.fE)}| ≤ |${fx(r.fA)}| → Rule 3`, `EIA < API: |${fx(r.fE)}| ≤ |${fx(r.fA)}| → নিয়ম ৩`)]);
  if (!stronger) { r.state = "none"; r.reason = "EIA < API"; return r; }
  r.state = "trade"; r.side = r.fE > 0 ? "SELL" : "BUY";
  r.steps.push([true, r.side === "SELL" ? Ws("Difference is positive → Rule 1: SELL side", "পার্থক্য ধনাত্মক → নিয়ম ১: SELL") : Ws("Difference is negative → Rule 2: BUY side", "পার্থক্য ঋণাত্মক → নিয়ম ২: BUY")]);
  return r;
}
const fx = v => (v > 0 ? "+" : "") + Number(v).toLocaleString("en-IN", {maximumFractionDigits: 3});
let SIGREC = store.get("ml-sig-records", []);
const saveRec = () => store.set("ml-sig-records", SIGREC);
function crudeWeeks() {
  const api = (D.data.find(d => d.id === "api_crude") || {}).rows || [], eia = (D.data.find(d => d.id === "eia_crude") || {}).rows || [];
  const e = {}; eia.forEach(x => e[x.d] = x);
  return api.map(x => { let ee = e[x.d] || null, man = false;
    if (!ee) { const m = SIGREC.find(r => r.week === x.d && r.eiaA != null && r.eiaP != null); if (m) { ee = {d: x.d, a: m.eiaA, p: m.eiaP}; man = true; } }
    return {d: x.d, api: x, eia: ee, man, r: crudeRule(x, ee)}; }).reverse();
}
function decisionBadge(r, big) {
  const map = {trade: r.side === "BUY" ? ["▲ BUY setup", "▲ BUY সেটআপ", "buy"] : ["▼ SELL setup", "▼ SELL সেটআপ", "sell"], none: ["✋ NO TRADE", "✋ ট্রেড নয়", "none"],
    wait: ["⏳ Waiting for EIA", "⏳ EIA-র অপেক্ষা", "wait"], nodata: ["— No data", "— ডেটা নেই", "none"]}[r.state];
  return `<span class="dec ${map[2]}${big ? " big" : ""}">${Ws(map[0], map[1])}</span>`;
}


/* ---------------- alerts (calendar bell) ----------------
   once  : 5 minutes before the release
   rep3  : 3 times — 5, 3 and 1 minute before                                   */
const AL_OFF = {once: [5], rep3: [5, 3, 1]};
let ALERTS = store.get("ml-alerts", {});
let AUDIO = null;
const alKey = e => e.id + "|" + e.ts;
function saveAlerts() { store.set("ml-alerts", ALERTS); }
function beep(times = 3) {
  try { AUDIO = AUDIO || new (window.AudioContext || window.webkitAudioContext)(); if (AUDIO.state === "suspended") AUDIO.resume();
    for (let i = 0; i < times; i++) { const o = AUDIO.createOscillator(), g = AUDIO.createGain(), t = AUDIO.currentTime + i * .45;
      o.type = "sine"; o.frequency.setValueAtTime(i % 2 ? 660 : 880, t); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.35, t + .03); g.gain.exponentialRampToValueAtTime(.0001, t + .35);
      o.connect(g).connect(AUDIO.destination); o.start(t); o.stop(t + .4); } } catch (e) {}
}
function toast(html, ms = 12000) {
  let t = document.getElementById("toast"); if (!t) { t = document.createElement("div"); t.id = "toast"; t.className = "toast"; t.setAttribute("role", "alert"); document.body.appendChild(t); }
  t.innerHTML = html + `<button class="tx" aria-label="Close">✕</button>`; t.classList.add("show");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), ms);
}
async function notify(title, body) {
  try { if ("Notification" in window && Notification.permission === "granted") {
      const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
      if (reg && reg.showNotification) await reg.showNotification(title, {body, icon: "icon-192.png", badge: "icon-192.png", tag: title, renotify: true, requireInteraction: true, vibrate: [300, 150, 300, 150, 300]});
      else new Notification(title, {body, icon: "icon-192.png"}); } } catch (e) {}
}
function alertTick() {
  const now = Date.now(); let changed = false;
  for (const [k, v] of Object.entries(ALERTS)) {
    const [id, ts] = k.split("|"), t = new Date(ts).getTime(), ev = EVENTS[id];
    if (now > t + 60 * 60000) { delete ALERTS[k]; changed = true; continue; }
    for (const off of AL_OFF[v.mode] || []) {
      const at = t - off * 60000;
      if (now >= at && now < t + 5 * 60000 && !(v.fired || []).includes(off)) {
        (v.fired = v.fired || []).push(off); changed = true;
        const name = ev ? ws(ev.n) : id, title = `⏰ ${name}`, body = Ws(`Release in ${off} min — ${hm(ts)} IST`, `${off} মিনিট পরে রিলিজ — ${hm(ts)} IST`);
        notify(title, body); beep(3);
        toast(`<b>${esc(title)}</b><br>${esc(body)}${v.mode === "rep3" ? ` · ${Ws("alert", "অ্যালার্ট")} ${v.fired.length}/3` : ""}`);
      }
    }
  }
  if (changed) saveAlerts();
}
function icsFor(e, mode) {
  const ev = EVENTS[e.id], z = d => d.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, ""), st = new Date(e.ts), en = new Date(st.getTime() + 15 * 60000);
  const alarms = (AL_OFF[mode] || [5]).map(m => `BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:${ev.n.en} in ${m} min\r\nTRIGGER:-PT${m}M\r\nEND:VALARM`).join("\r\n");
  return `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//MacroLens//EN\r\nBEGIN:VEVENT\r\nUID:${e.id}-${z(st)}@macrolens\r\nDTSTAMP:${z(new Date())}\r\nDTSTART:${z(st)}\r\nDTEND:${z(en)}\r\nSUMMARY:${ev.n.en} (MacroLens)\r\nDESCRIPTION:${ev.why.en.replace(/[,;]/g, " ")}\\nOfficial: ${ev.u}\r\nURL:${location.origin + location.pathname}#cal\r\n${alarms}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;
}
function openBell(key) {
  const [id, ts] = key.split("|"), ev = EVENTS[id], cur = (ALERTS[key] || {}).mode || "off";
  const m = document.createElement("div"); m.className = "sheet"; m.innerHTML = `<div class="sheetbox" role="dialog" aria-label="Alert"><div class="ev-t">${fmtT(ts, {weekday: "short", day: "numeric", month: "short"})} · ${hm(ts)} IST</div><div class="ev-n">🔔 ${w(ev.n)}</div>
    <div class="opts">${[["once", Ws("One time", "একবার"), Ws("5 min before", "৫ মিনিট আগে")], ["rep3", Ws("Repeat (3 times)", "রিপিট (৩ বার)"), Ws("5, 3 and 1 min before", "৫, ৩ ও ১ মিনিট আগে")], ["off", Ws("Off", "বন্ধ"), ""]].map(([k, l, s]) => `<button class="opt${cur === k ? " on" : ""}" data-almode="${k}" data-alkey="${esc(key)}"><b>${l}</b>${s ? `<small>${s}</small>` : ""}</button>`).join("")}</div>
    <button class="opt cal" data-ics="${esc(key)}">📅 <b>${Ws("Also add to phone calendar", "ফোনের ক্যালেন্ডারেও যোগ করুন")}</b><small>${Ws("rings even when this app is closed", "অ্যাপ বন্ধ থাকলেও বাজবে")}</small></button>
    <div class="ev-t" id="permnote" style="margin-top:8px"></div><button class="opt close" data-closesheet="1">${Ws("Done", "ঠিক আছে")}</button></div>`;
  document.body.appendChild(m);
  m.addEventListener("click", ev2 => { if (ev2.target === m) m.remove(); });
  permNote();
}
function permNote() {
  const n = document.getElementById("permnote"); if (!n) return;
  const p = "Notification" in window ? Notification.permission : "unsupported";
  n.innerHTML = p === "granted" ? "✓ " + Ws("Notifications allowed. Alerts ring while MacroLens is open (also in a background tab).", "নোটিফিকেশন চালু। MacroLens খোলা থাকলে (ব্যাকগ্রাউন্ডেও) অ্যালার্ট বাজবে।")
    : p === "denied" ? "⚠ " + Ws("Notifications are blocked in your browser settings — you will still get the sound and banner while the app is open. Use the phone calendar option for closed-app alerts.", "ব্রাউজারে নোটিফিকেশন বন্ধ — অ্যাপ খোলা থাকলে শব্দ ও ব্যানার পাবেন। অ্যাপ বন্ধ অবস্থায় অ্যালার্টের জন্য ফোন ক্যালেন্ডার ব্যবহার করুন।")
    : Ws("Your browser will ask to allow notifications.", "ব্রাউজার নোটিফিকেশনের অনুমতি চাইবে।");
}
setInterval(alertTick, 10000);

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
  sig() {
    const weeks = crudeWeeks(), cur = weeks[0];
    const eiaEv = D.cal.find(e => e.id === "eia_crude" && new Date(e.ts) > Date.now() - 20 * 3600000) || D.cal.find(e => e.id === "eia_crude" && new Date(e.ts) > Date.now());
    const cs = eiaEv ? new Date(eiaEv.ts) : null, ce = cs ? new Date(cs.getTime() + 10 * 60000) : null;
    const candle = cs ? `${hm(cs.toISOString())}–${hm(ce.toISOString())}` : Ws("first 10-min candle after EIA", "EIA-র পরের প্রথম ১০ মিনিটের ক্যান্ডেল");
    let h = `<h2>⚡ ${W("Crude oil API × EIA signal", "Crude oil API × EIA সংকেত")}</h2>`;
    if (!cur) return h + `<div class="empty">${Ws("Waiting for API / EIA history…", "API / EIA তথ্যের অপেক্ষা…")}</div>`;
    const r = cur.r, eiaOut = !!cur.eia;
    // this week
    h += `<div class="card herocard"><div class="ev-t">${Ws("Week ending", "সপ্তাহ শেষ")} ${fmtT(cur.d + "T12:00:00Z", {day: "numeric", month: "short", year: "numeric"})}${eiaEv ? ` · EIA ${fmtT(eiaEv.ts, {weekday: "short", day: "numeric", month: "short"})} ${hm(eiaEv.ts)} IST` : ""}</div>
      <div style="margin:8px 0 10px">${decisionBadge(r, true)} ${eiaEv && !eiaOut && until(eiaEv.ts) ? `<span class="badge soon">EIA ${until(eiaEv.ts)}</span>` : ""}</div>
      <div class="sgrid"><div class="sbox"><b>API</b><div>${Ws("Actual", "প্রকৃত")} <b>${esc(cur.api.a_txt || fx(cur.api.a))}</b></div><div>${Ws("Previous", "আগের")} ${esc(cur.api.p_txt || fx(cur.api.p))}</div><div class="fval ${r.fA > 0 ? "dn" : "up"}">${Ws("Difference", "পার্থক্য")} = ${fx(r.fA)}</div></div>
      <div class="sbox"><b>EIA</b>${cur.man ? ` <span class="badge soon">✍ ${Ws("your entry", "আপনার এন্ট্রি")}</span>` : ""}${eiaOut ? `<div>${Ws("Actual", "প্রকৃত")} <b>${fx(cur.eia.a)}M</b></div><div>${Ws("Previous", "আগের")} ${fx(cur.eia.p)}M</div><div class="fval ${r.fE > 0 ? "dn" : "up"}">${Ws("Difference", "পার্থক্য")} = ${fx(r.fE)}</div>` : `<div class="pend">${Ws("Not released yet", "এখনো প্রকাশ হয়নি")}</div>`}</div></div>
      <div class="steps">${r.steps.map(([ok, t]) => `<div class="${ok ? "okk" : "nok"}">${ok ? "✓" : "✗"} ${t}</div>`).join("")}</div>`;
    if (r.state === "wait") {
      const eprev = (D.data.find(d => d.id === "eia_crude") || {}).value;
      if (eprev != null && r.fA !== 0) {
        const th = +(eprev + r.fA).toFixed(3);
        h += `<div class="why"><b>${Ws("What EIA must show", "EIA-কে কী দেখাতে হবে")}:</b> ${r.fA < 0
          ? Ws(`EIA previous is ${fx(eprev)}M. A <b>BUY setup</b> needs EIA actual <b>below ${fx(th)}M</b> (a bigger fall than API's). Anything above that → NO TRADE.`, `EIA-র আগের মান ${fx(eprev)}M। <b>BUY সেটআপ</b>-এর জন্য EIA প্রকৃত <b>${fx(th)}M-এর নিচে</b> হতে হবে (API-র চেয়ে বেশি কমা)। তার উপরে হলে → ট্রেড নয়।`)
          : Ws(`EIA previous is ${fx(eprev)}M. A <b>SELL setup</b> needs EIA actual <b>above ${fx(th)}M</b> (a bigger rise than API's). Anything below that → NO TRADE.`, `EIA-র আগের মান ${fx(eprev)}M। <b>SELL সেটআপ</b>-এর জন্য EIA প্রকৃত <b>${fx(th)}M-এর উপরে</b> হতে হবে (API-র চেয়ে বেশি বাড়া)। তার নিচে হলে → ট্রেড নয়।`)}</div>`;
      }
    }
    if (r.state === "trade") h += `<div class="why"><b>${Ws("Entry condition", "এন্ট্রির শর্ত")}:</b> ${r.side === "BUY"
      ? Ws(`On the MCX crude chart, mark the <b>${candle}</b> candle. Take the BUY only if price trades <b>above its high</b>.`, `MCX crude চার্টে <b>${candle}</b> ক্যান্ডেল চিহ্নিত করুন। দাম <b>তার হাই-এর উপরে</b> গেলে তবেই BUY।`)
      : Ws(`On the MCX crude chart, mark the <b>${candle}</b> candle. Take the SELL only if price trades <b>below its low</b>.`, `MCX crude চার্টে <b>${candle}</b> ক্যান্ডেল চিহ্নিত করুন। দাম <b>তার লো-এর নিচে</b> গেলে তবেই SELL।`)}
      <div style="margin-top:6px">${ext("https://www.tradingview.com/chart/?symbol=MCX%3ACRUDEOIL1%21&interval=10", Ws("Open MCX crude 10-min chart", "MCX crude ১০ মিনিট চার্ট খুলুন"))}</div></div>`;
    h += `<div class="imps">${ext("https://tradingeconomics.com/united-states/api-crude-oil-stock-change", "API source")} ${ext("https://www.eia.gov/petroleum/supply/weekly/", "EIA source")}</div></div>`;
    // manual entry + saved records
    const eiaPrevAuto = eiaOut ? cur.eia.p : ((D.data.find(d => d.id === "eia_crude") || {}).value ?? "");
    h += `<h2>✍ ${W("Manual entry — decide instantly", "ম্যানুয়াল এন্ট্রি — সঙ্গে সঙ্গে সিদ্ধান্ত")}</h2><div class="card"><p class="ev-t" style="margin:0 0 8px">${Ws("Type the numbers the moment they are released (e.g. from Trading Economics or EIA). API and EIA previous are filled in for you.", "রিলিজ হওয়ার সাথে সাথে সংখ্যা লিখুন (যেমন Trading Economics বা EIA থেকে)। API ও EIA-র আগের মান আগে থেকেই বসানো।")} ${ext("https://tradingeconomics.com/united-states/crude-oil-stocks-change", "EIA (TE)")} ${ext("https://ir.eia.gov/wpsr/table1.csv", "EIA table")}</p>
      <div class="calc">
      <label>${Ws("Week ending", "সপ্তাহ শেষ")}<input type="date" id="cW" value="${cur.d}"></label><label>${Ws("Candle result", "ক্যান্ডেল ফল")}<select id="cC"><option value="">—</option><option value="above">${Ws("Price above candle high", "দাম ক্যান্ডেল হাই-এর উপরে")}</option><option value="below">${Ws("Price below candle low", "দাম ক্যান্ডেল লো-এর নিচে")}</option><option value="inside">${Ws("Inside the candle", "ক্যান্ডেলের ভেতরে")}</option></select></label>
      <label>API ${Ws("actual", "প্রকৃত")}<input type="number" step="0.001" id="cA" value="${cur.api.a}"></label><label>API ${Ws("previous", "আগের")}<input type="number" step="0.001" id="cAp" value="${cur.api.p}"></label>
      <label>EIA ${Ws("actual", "প্রকৃত")}<input type="number" step="0.001" id="cE" value="${eiaOut ? cur.eia.a : ""}" placeholder="?"></label><label>EIA ${Ws("previous", "আগের")}<input type="number" step="0.001" id="cEp" value="${eiaPrevAuto}"></label></div>
      <label class="notel">${Ws("Note (optional)", "নোট (ঐচ্ছিক)")}<input type="text" id="cN" maxlength="120" placeholder="${Ws("e.g. entry 5,920, SL 5,890", "যেমন এন্ট্রি ৫,৯২০, SL ৫,৮৯০")}"></label>
      <div id="calcOut" style="margin-top:10px"></div>
      <button class="savebtn" id="saveRec">💾 ${Ws("Save record", "রেকর্ড সেভ করুন")}</button></div>`;
    h += `<h2>🗂️ ${W("Your saved records", "আপনার সেভ করা রেকর্ড")}</h2><div class="card" style="overflow-x:auto">${SIGREC.length ? `<table class="hist"><thead><tr><th>${Ws("Week", "সপ্তাহ")}</th><th>API ${Ws("diff", "পার্থক্য")}</th><th>EIA ${Ws("diff", "পার্থক্য")}</th><th>${Ws("Decision", "সিদ্ধান্ত")}</th><th>${Ws("Candle", "ক্যান্ডেল")}</th><th>${Ws("Note", "নোট")}</th><th></th></tr></thead><tbody>${SIGREC.slice().reverse().map(x => { const r = crudeRule({a: x.apiA, p: x.apiP}, x.eiaA != null ? {a: x.eiaA, p: x.eiaP} : null);
        const cand = {above: Ws("above high", "হাই-এর উপরে"), below: Ws("below low", "লো-এর নিচে"), inside: Ws("inside", "ভেতরে")}[x.candle] || "—";
        const ok = r.state === "trade" && ((r.side === "BUY" && x.candle === "above") || (r.side === "SELL" && x.candle === "below"));
        return `<tr><td>${esc(x.week ? fmtT(x.week + "T12:00:00Z", {day: "numeric", month: "short"}) : "—")}<br><small class="ev-t">${fmtT(x.saved, {day: "numeric", month: "short"})} ${hm(x.saved)}</small></td><td>${fx(r.fA)}</td><td>${r.fE != null ? fx(r.fE) : "—"}</td><td>${decisionBadge(r)}${ok ? ` <span class="badge live">✓ ${Ws("entry valid", "এন্ট্রি বৈধ")}</span>` : ""}</td><td>${cand}</td><td style="white-space:normal;min-width:110px">${esc(x.note || "")}</td><td><button class="bell" data-delrec="${esc(x.id)}" aria-label="Delete">🗑</button></td></tr>`; }).join("")}</tbody></table>
      <div style="margin-top:10px"><button class="chip" id="csvRec">⬇ ${Ws("Download records (CSV)", "রেকর্ড ডাউনলোড (CSV)")}</button></div>` : `<div class="empty">${Ws("No records yet — fill the manual entry and tap Save.", "এখনো রেকর্ড নেই — ম্যানুয়াল এন্ট্রি পূরণ করে সেভ করুন।")}</div>`}<p class="ev-t" style="margin:8px 0 0">${Ws("Records are saved on this device. Download the CSV to keep a copy or move it to your other device.", "রেকর্ড এই ডিভাইসে সেভ থাকে। কপি রাখতে বা অন্য ডিভাইসে নিতে CSV ডাউনলোড করুন।")}</p></div>`;
    // history
    h += `<h2>📜 ${W("Past weeks with your rule", "আগের সপ্তাহগুলো — আপনার নিয়মে")}</h2><div class="card" style="overflow-x:auto"><table class="hist"><thead><tr><th>${Ws("Week", "সপ্তাহ")}</th><th>API ${Ws("diff", "পার্থক্য")}</th><th>EIA ${Ws("diff", "পার্থক্য")}</th><th>${Ws("Decision", "সিদ্ধান্ত")}</th><th>${Ws("Reason", "কারণ")}</th></tr></thead><tbody>${weeks.map(x => `<tr><td>${fmtT(x.d + "T12:00:00Z", {day: "numeric", month: "short"})}</td><td class="${x.r.fA > 0 ? "dn" : "up"}">${fx(x.r.fA)}</td><td class="${x.r.fE > 0 ? "dn" : x.r.fE < 0 ? "up" : ""}">${x.r.fE != null ? fx(x.r.fE) : "—"}</td><td>${decisionBadge(x.r)}</td><td>${x.r.reason || (x.r.state === "trade" ? (x.r.side === "BUY" ? Ws("Rule 2", "নিয়ম ২") : Ws("Rule 1", "নিয়ম ১")) : "")}</td></tr>`).join("")}</tbody></table></div>`;
    // the rules
    h += `<h2>📘 ${W("Your rules", "আপনার নিয়ম")}</h2><div class="card rules"><p><b>${Ws("Difference (spread) = Actual − Previous", "পার্থক্য (স্প্রেড) = প্রকৃত − আগের")}</b> ${Ws("(for API and for EIA separately)", "(API ও EIA আলাদা করে)")}</p><ol>
      <li>${Ws(`Difference positive and EIA > API → <b class="dn">SELL</b> (only if price trades below the ${candle} candle)`, `পার্থক্য ধনাত্মক ও EIA > API → <b class="dn">SELL</b> (দাম ${candle} ক্যান্ডেলের নিচে থাকলে তবেই)`)}</li>
      <li>${Ws(`Difference negative and EIA > API → <b class="up">BUY</b> (only if price trades above the ${candle} candle)`, `পার্থক্য ঋণাত্মক ও EIA > API → <b class="up">BUY</b> (দাম ${candle} ক্যান্ডেলের উপরে থাকলে তবেই)`)}</li>
      <li>${Ws("API and EIA different, or EIA < API → <b>NO TRADE</b>", "API ও EIA ভিন্ন, অথবা EIA < API → <b>ট্রেড নয়</b>")}</li></ol>
      <p class="ev-t">${Ws("“EIA > API” means EIA's change is bigger in size (ignoring the minus sign). Positive difference = more oil in storage than last week → bearish; negative difference = less oil → bullish. The app cannot see the 10-minute candle — confirm it on your chart. For study, not investment advice.", "“EIA > API” মানে EIA-র পরিবর্তনের মাপ বড় (মাইনাস চিহ্ন বাদে)। ধনাত্মক পার্থক্য = গত সপ্তাহের চেয়ে বেশি তেল মজুদ → Bearish; ঋণাত্মক পার্থক্য = কম তেল → Bullish। অ্যাপ ১০ মিনিটের ক্যান্ডেল দেখতে পায় না — চার্টে নিশ্চিত করুন। পড়াশোনার জন্য, বিনিয়োগ পরামর্শ নয়।")}</p></div>`;
    return h;
  },
  cal() {
    let h = `<h2>🗓️ ${W("Release calendar (IST)", "রিলিজ ক্যালেন্ডার (IST)")}</h2>${chips()}${(() => { const act = Object.entries(ALERTS).filter(([k]) => new Date(k.split("|")[1]) > Date.now() - 5 * 60000);
      return act.length ? `<div class="card alist"><b>🔔 ${Ws("Your alerts", "আপনার অ্যালার্ট")}</b>${act.map(([k, v]) => { const [id, ts] = k.split("|"); return `<div class="arow"><span>${EVENTS[id] ? ws(EVENTS[id].n) : id}<small>${fmtT(ts, {weekday: "short", day: "numeric", month: "short"})} · ${hm(ts)} · ${v.mode === "rep3" ? Ws("3 times", "৩ বার") : Ws("one time", "একবার")}</small></span><button class="bell on" data-bell="${esc(k)}">✎</button></div>`; }).join("")}</div>` : `<div class="note" style="margin:6px 0">🔕 ${Ws("Tap the bell on any upcoming release to get an alert before it.", "যেকোনো আসন্ন রিলিজের ঘণ্টায় ট্যাপ করে আগে অ্যালার্ট নিন।")}</div>`; })()}
    <p style="font-size:12.5px;color:var(--mut);margin:2px 0">${W("Tap an event: why it matters + what moves if the number is higher or lower.", "ইভেন্টে ট্যাপ করুন: কেন গুরুত্বপূর্ণ + সংখ্যা বেশি বা কম হলে কী নড়বে।")}</p>`;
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
 ${Object.entries(CHAPTERS).map(([k, c]) => { const nd = D.data.filter(d => DATA_INFO[d.id] && DATA_INFO[d.id].ch === k).length + D.prices.filter(p => PRICE_CH[p.id] === k).length,
      nn = D.news.filter(d => d.ch === k).length, ne = D.cal.filter(e => EVENTS[e.id] && EVENTS[e.id].ch === k && new Date(e.ts) > Date.now() - 36 * 3600000).length;
    return `<div class="card chrow"><div class="ic">${c.ic}</div><div class="cn"><b>${ws(c)}</b><div class="chbtns"><button class="chip" data-f3="data|${k}">📊 ${nd} ${Ws("Data", "ডেটা")}</button><button class="chip" data-f3="news|${k}">📰 ${nn} ${Ws("News", "খবর")}</button><button class="chip" data-f3="cal|${k}">🗓️ ${ne} ${Ws("Events", "ইভেন্ট")}</button></div></div></div>`; }).join("")}
 <div class="note">➕ ${W("New chapter in your book? Tell Claude — its data, events and news keywords will be added here.", "বইয়ে নতুন অধ্যায়? Claude-কে বলুন — তার ডেটা, ইভেন্ট ও খবরের কীওয়ার্ড এখানে যোগ হবে।")}</div>
 <h2>📲 ${W("Install on your phone", "ফোনে ইনস্টল করুন")}</h2><div class="card" style="font-size:13.5px">${W("Android (Chrome): menu ⋮ → <b>Add to Home screen</b> / Install app.<br>iPhone (Safari): Share → <b>Add to Home Screen</b>.<br>Computer (Chrome/Edge): install icon in the address bar.", "Android (Chrome): মেনু ⋮ → <b>Add to Home screen</b> / Install app।<br>iPhone (Safari): Share → <b>Add to Home Screen</b>।<br>কম্পিউটার (Chrome/Edge): অ্যাড্রেস বারের ইনস্টল আইকন।")}</div>
 <h2>🔌 ${W("Data sources", "ডেটা সোর্স")} <span class="badge ${good === names.length ? "live" : "soon"}">${good}/${names.length} ${Ws("working", "চালু")}</span></h2>
 <div class="card">${names.map(n => `<div class="srcrow"><span>${esc(n)}</span><em class="${src[n].ok ? "ok" : "bad"}">${src[n].ok ? "✓" : "⚠"} ${esc(src[n].msg)}</em></div>`).join("") || `<div class="empty">—</div>`}</div>
 <div class="note">${W("Updated automatically every hour by GitHub (free). Prices are delayed, not live ticks. Not investment advice — for study.", "GitHub প্রতি ঘণ্টায় নিজে আপডেট করে (ফ্রি)। দাম বিলম্বিত, লাইভ টিক নয়। বিনিয়োগ পরামর্শ নয় — পড়াশোনার জন্য।")}<br>${ext("https://github.com/shantanubhoumik66-afk/Macrolens/actions/workflows/update.yml", Ws("Collect fresh data now (GitHub → Run workflow)", "এখনই নতুন ডেটা আনুন (GitHub → Run workflow)"))}<br>${Ws("Last update", "শেষ আপডেট")}: ${D.status.updated ? fmtT(D.status.updated, {day: "numeric", month: "short"}) + " · " + hm(D.status.updated) + " IST" : "—"}</div>`;
  }
};

const NAV = [["today", {en: "Today", bn: "আজ"}, '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'],
  ["sig", {en: "Signals", bn: "সংকেত"}, '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'],
  ["cal", {en: "Calendar", bn: "ক্যালেন্ডার"}, '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'],
  ["data", {en: "Data", bn: "ডেটা"}, '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'],
  ["news", {en: "News", bn: "খবর"}, '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h10M7 12h10M7 16h6"/>'],
  ["more", {en: "Chapters", bn: "অধ্যায়"}, '<path d="M4 5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1-2-2zM4 17a2 2 0 0 1 2-2h13"/>']];

function render() {
  document.documentElement.lang = S.lang === "en" ? "en" : "bn";
  document.getElementById("ttl").innerHTML = `MacroLens<small>${W("See the market clearly — news & data", "বাজারকে পরিষ্কার দেখুন — খবর ও ডেটা")}</small>`;
  document.querySelectorAll("[data-lang]").forEach(b => b.setAttribute("aria-pressed", b.dataset.lang === S.lang));
  const bk = document.getElementById("backbtn"); if (bk) { bk.hidden = DEPTH === 0 && S.tab === "today"; bk.innerHTML = `← <span>${Ws("Back", "পেছনে")}</span>`; }
  const ub = document.getElementById("upbtn"); if (ub && !ub.disabled) ub.innerHTML = `<i>⟳</i> ${Ws("Update", "আপডেট")}`;
  const nv = document.getElementById("newver"); if (nv) nv.firstChild.textContent = Ws("✨ New version available ", "✨ নতুন ভার্সন এসেছে ");
  const nb = document.getElementById("newverbtn"); if (nb) nb.textContent = Ws("Update now", "এখনই আপডেট");
  document.getElementById("upd").textContent = D.upd.prices ? `${Ws("Updated", "আপডেট")} ${ago(D.upd.prices)}` : "";
  { const tk = D.prices.map(tkHTML).join(""); document.getElementById("ticker").innerHTML = tk + tk; }
  const open = [...document.querySelectorAll("details[open]")].map(d => [...d.parentNode.children].indexOf(d));
  document.getElementById("view").innerHTML = V[S.tab]();
  document.getElementById("nav").innerHTML = NAV.map(([k, l, ic]) => `<button data-go="${k}"${S.tab === k ? ' aria-current="page"' : ""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ic}</svg>${ws(l)}</button>`).join("") + `<button id="navback" class="navback"${DEPTH === 0 && S.tab === "today" ? " disabled" : ""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>${Ws("Back", "পেছনে")}</button>`;
  afterRender();
  const calc = () => { const g = id => { const el = document.getElementById(id); return el && el.value !== "" ? parseFloat(el.value) : null; };
    const A = g("cA"), Ap = g("cAp"), E = g("cE"), Ep = g("cEp"), out = document.getElementById("calcOut"); if (!out) return;
    if (A == null || Ap == null) { out.innerHTML = ""; return; }
    const r = crudeRule({a: A, p: Ap}, E != null && Ep != null ? {a: E, p: Ep} : null);
    out.innerHTML = `${decisionBadge(r, true)}<div class="steps">${r.steps.map(([ok, t]) => `<div class="${ok ? "okk" : "nok"}">${ok ? "✓" : "✗"} ${t}</div>`).join("")}</div>`; };
  ["cA", "cAp", "cE", "cEp", "cC"].forEach(id => { const el = document.getElementById(id); if (el) el.addEventListener("input", calc); }); calc();
  const qi = document.getElementById("q");
  if (qi) qi.addEventListener("input", e => { S.q = e.target.value; const pos = e.target.selectionStart; render(); const n = document.getElementById("q"); n.focus(); n.setSelectionRange(pos, pos); });
}
let DEPTH = 0;  // how many in-app pages we can go back
const go = (tab, filter = "all") => {
  if (tab === S.tab && filter === S.filter) { scrollTo(0, 0); return; }
  try { history.replaceState({tab: S.tab, filter: S.filter, y: scrollY, d: DEPTH}, "", "#" + S.tab); history.pushState({tab, filter, y: 0, d: DEPTH + 1}, "", "#" + tab); DEPTH++; } catch (e) {}
  S.tab = tab; S.filter = filter; render(); scrollTo(0, 0);
};
window.addEventListener("popstate", ev => {
  const st = ev.state; if (!st || !V[st.tab]) return;
  const s = document.querySelector(".sheet"); if (s) s.remove();
  S.tab = st.tab; S.filter = st.filter || "all"; DEPTH = st.d || 0; render(); scrollTo(0, st.y || 0);
});
try { history.replaceState({tab: S.tab, filter: "all", y: 0, d: 0}, "", location.hash || "#" + S.tab); } catch (e) {}
document.addEventListener("click", e => {
  const bb = e.target.closest("[data-bell]");
  if (bb) { e.preventDefault(); e.stopPropagation(); beep(0); openBell(bb.dataset.bell); return; }
  const om = e.target.closest("[data-almode]");
  if (om) { const k = om.dataset.alkey, md = om.dataset.almode;
    if (md === "off") delete ALERTS[k]; else ALERTS[k] = {mode: md, fired: []};
    saveAlerts(); document.querySelectorAll(".sheet .opt[data-almode]").forEach(x => x.classList.toggle("on", x === om));
    if (md !== "off" && "Notification" in window && Notification.permission === "default") Notification.requestPermission().then(permNote);
    toast(md === "off" ? Ws("Alert removed", "অ্যালার্ট বন্ধ") : Ws("✓ Alert set", "✓ অ্যালার্ট সেট হয়েছে"), 2500); return; }
  const ic = e.target.closest("[data-ics]");
  if (ic) { const k = ic.dataset.ics, [id, ts] = k.split("|"), mode = (ALERTS[k] || {}).mode || "once";
    const url = URL.createObjectURL(new Blob([icsFor({id, ts}, mode)], {type: "text/calendar"})), l = document.createElement("a");
    l.href = url; l.download = `macrolens-${id}-${ts.slice(0, 10)}.ics`; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); return; }
  if (e.target.closest("[data-closesheet]")) { const s = document.querySelector(".sheet"); if (s) s.remove(); render(); return; }
  if (e.target.closest(".toast .tx")) { document.getElementById("toast").classList.remove("show"); return; }
  const fl = e.target.closest(".flip");
  const t = e.target.closest("button,.tli"); 
  if (!t && fl && !e.target.closest("a")) { fl.classList.toggle("f"); return; }
  if (!t) return;
  if (t.dataset.pick != null) { e.stopPropagation(); const r = document.getElementById("qres"); r.innerHTML = t.dataset.ans === "1" ? `<span class="up">✓ ${Ws("Right!", "ঠিক!")}</span> ${Ws("Tap the card to flip back.", "ফিরতে কার্ডে ট্যাপ করুন।")}` : `<span class="dn">✗ ${Ws("Not quite — check the scenario box.", "হয়নি — সিনারিও বক্স দেখুন।")}</span>`; return; }
  if (t.id === "upbtn" || t.id === "newverbtn") { updateNow(t); return; }
  if (t.id === "saveRec") { const g = id => { const el = document.getElementById(id); return el && el.value !== "" ? parseFloat(el.value) : null; };
    const rec = {id: Date.now().toString(36), saved: new Date().toISOString(), week: (document.getElementById("cW") || {}).value || "", apiA: g("cA"), apiP: g("cAp"), eiaA: g("cE"), eiaP: g("cEp"),
      candle: (document.getElementById("cC") || {}).value || "", note: ((document.getElementById("cN") || {}).value || "").trim()};
    if (rec.apiA == null || rec.apiP == null) { toast(Ws("Enter API actual and previous first.", "আগে API প্রকৃত ও আগের মান দিন।"), 3000); return; }
    const r = crudeRule({a: rec.apiA, p: rec.apiP}, rec.eiaA != null && rec.eiaP != null ? {a: rec.eiaA, p: rec.eiaP} : null);
    rec.decision = r.state === "trade" ? r.side : r.state; SIGREC.push(rec); saveRec(); toast("💾 " + Ws("Record saved", "রেকর্ড সেভ হয়েছে"), 2500); render(); return; }
  if (t.dataset.delrec) { if (confirm(Ws("Delete this record?", "এই রেকর্ড মুছবেন?"))) { SIGREC = SIGREC.filter(x => x.id !== t.dataset.delrec); saveRec(); render(); } return; }
  if (t.id === "csvRec") { const rows = [["saved", "week_ending", "api_actual", "api_previous", "api_diff", "eia_actual", "eia_previous", "eia_diff", "decision", "candle", "note"]].concat(SIGREC.map(x => { const r = crudeRule({a: x.apiA, p: x.apiP}, x.eiaA != null ? {a: x.eiaA, p: x.eiaP} : null);
      return [x.saved, x.week, x.apiA, x.apiP, r.fA, x.eiaA ?? "", x.eiaP ?? "", r.fE ?? "", r.state === "trade" ? r.side : r.state === "none" ? "NO TRADE" : "WAIT", x.candle, x.note]; }));
    const csv = "\ufeff" + rows.map(r => r.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const u = URL.createObjectURL(new Blob([csv], {type: "text/csv"})), l = document.createElement("a"); l.href = u; l.download = "macrolens-signal-records.csv"; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); return; }
  if (t.id === "backbtn" || t.id === "navback") { if (DEPTH > 0) history.back(); else go("today"); return; }
  if (t.dataset.lang) { S.lang = t.dataset.lang; store.set("ml-lang", S.lang); render(); return; }
  if (t.dataset.go) { go(t.dataset.go); return; }
  if (t.dataset.f) { go(S.tab, t.dataset.f); return; }
  if (t.dataset.f2) { go("news", t.dataset.f2); return; }
  if (t.dataset.f3) { const [tab, ch] = t.dataset.f3.split("|"); go(tab, ch); return; }
  if (t.dataset.ch) { e.preventDefault(); go(S.tab === "today" || S.tab === "more" ? "news" : S.tab, t.dataset.ch); }
});
const h0 = location.hash.slice(1); if (V[h0]) S.tab = h0;
function tick() {
  const c = document.getElementById("clock");
  if (c) { const p = new Intl.DateTimeFormat("en-US", {timeZone: TZ, hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true}).formatToParts(new Date()), g = t => (p.find(x => x.type === t) || {}).value || "";
    c.innerHTML = `${g("hour").padStart(2, "0")}<span class="col">:</span>${g("minute")}<span class="col">:</span>${g("second")}`;
    document.getElementById("campm").textContent = g("dayPeriod").toUpperCase();
    const cd = document.getElementById("cdate"); if (cd) cd.textContent = new Intl.DateTimeFormat("en-GB", {timeZone: TZ, weekday: "short", day: "2-digit", month: "short"}).format(new Date()).toUpperCase() + " · IST"; }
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
setInterval(() => { if (!document.hidden && !document.querySelector("details[open]") && !document.getElementById("q") && !document.querySelector(".flip.f") && S.tab !== "sig" && !document.querySelector(".sheet")) render(); }, 60000);   // refresh countdowns
setInterval(() => { if (!document.hidden) load(); }, 15 * 60000);  // pick up the hourly data
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js", {updateViaCache: "none"}).then(r => r.update()).catch(() => {});
