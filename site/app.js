/* MacroLens app — reads data/*.json (refreshed hourly by GitHub Actions) */
const store = {get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
               set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }};
const S = {lang: store.get("ml-lang", "both"), tab: "today", filter: "all", q: ""};
const D = {prices: [], data: [], cal: [], news: [], status: {}, upd: {}, fut: null, eco: null};
const FS = {q: "", st: "all", ty: "all", liq: true, sort: "b", dir: 1};
const FSEL = new Set((() => { try { return JSON.parse(localStorage.getItem("ml-fut-sel") || "[]"); } catch (e) { return []; } })());
const saveSel = () => { try { localStorage.setItem("ml-fut-sel", JSON.stringify([...FSEL])); } catch (e) {} };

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
const BUILD_V = "__V__";  // stamped with the commit id at deploy time
let APPV = BUILD_V.startsWith("__") ? null : BUILD_V, NEWV = false;
async function checkVersion(auto) {
  try { const r = await fetch("version.json?t=" + Date.now(), {cache: "no-store"}); const v = (await r.json()).v;
    if (APPV === null) APPV = v; else if (v !== APPV) { NEWV = true; document.getElementById("newver").hidden = false;
      let tried = ""; try { tried = sessionStorage.getItem("ml-upd") || ""; } catch (e) {}
      if (auto && tried !== v) { try { sessionStorage.setItem("ml-upd", v); } catch (e) {} updateNow(); } }
    return v; } catch (e) { return null; }
}
async function updateNow(btn) {
  if (btn) { btn.classList.add("spin"); btn.disabled = true; }
  try { if (navigator.serviceWorker) for (const reg of await navigator.serviceWorker.getRegistrations()) await reg.unregister(); } catch (e) {}
  try { if (window.caches) for (const k of await caches.keys()) await caches.delete(k); } catch (e) {}
  location.replace(location.pathname + "?u=" + Date.now() + location.hash);
}
/* ---------------- loading ---------------- */
let J_BUST = 0;
async function j(f) { const r = await fetch(`data/${f}?t=${J_BUST || Math.floor(Date.now() / 300000)}`, J_BUST ? {cache: "no-store"} : undefined); if (!r.ok) throw new Error(f); return r.json(); }
async function load() {
  const [p, d, c, n, s, f, ec, tr, mt, kr, chs] = await Promise.allSettled([j("prices.json"), j("data.json"), j("calendar.json"), j("news.json"), j("status.json"), j("futures.json"), j("economy.json"), j("trade.json"), j("metals.json"), j("keyrel.json"), j("charts.json")]);
  if (f.value) D.fut = f.value;
  if (ec.value) D.eco = ec.value;
  if (tr.value) D.trade = tr.value;
  if (mt.value) D.met = mt.value;
  if (kr.value) D.kr = kr.value;
  if (chs.value) D.charts = chs.value;
  if (p.value) { D.prices = p.value.items; D.upd.prices = p.value.updated; }
  if (d.value) { D.data = d.value.items; D.upd.data = d.value.updated; }
  if (c.value) { D.cal = c.value.events.filter(e => EVENTS[e.id]); }
  if (n.value) { D.news = n.value.items; }
  if (s.value) { D.status = s.value; }
  D.checked = new Date().toISOString();
  if (D.live && D.live.ok) applyLive(D.live);
  render();
  if (!D.live) pollLive();
}


/* ---------------- futures / backwardation ---------------- */
const FST = {back: {en: "Backwardation", bn: "ব্যাকওয়ার্ডেশন", c: "up"}, cont: {en: "Contango", bn: "কনট্যাঙ্গো", c: "mut"}, flat: {en: "Flat", bn: "সমান", c: "mut"}};
const pc2 = v => v == null ? "—" : (v > 0 ? "+" : "") + Number(v).toFixed(2) + "%";
const isNew = x => x.st === "back" && x.was && x.was !== "back";
const liquid = x => x.t === "com" ? x.c[0].oi > 0 : (typeof x.c[0].tv === "number" ? x.c[0].tv : 10) >= 10;
const fname = x => x.t === "com" ? `${x.name} <small class="ev-t">MCX</small>` : esc(x.s);
const stBadge = x => `<span class="fst ${x.st}">${ws(FST[x.st])}</span>${isNew(x) ? ` <span class="badge soon">${Ws("NEW", "নতুন")}</span>` : ""}`;

const MONC = "FGHJKMNQUVXZ";
const TVIDX = {NIFTY: "NIFTY", BANKNIFTY: "BANKNIFTY", FINNIFTY: "CNXFINANCE", MIDCPNIFTY: "NIFTY_MID_SELECT", NIFTYNXT50: "NIFTYJR"};
const tvSym = s => s.replace(/[&-]/g, "_");
const tvUrl = t => `https://www.tradingview.com/symbols/${t.replace(":", "-")}/`;
const contractT = (x, c) => c.tk || (typeof c.tv === "string" && c.tv.includes(":") ? c.tv : null) || `${x.t === "com" ? "MCX" : "NSE"}:${x.t === "com" ? x.s : tvSym(x.s)}${MONC[+c.x.slice(5, 7) - 1]}${c.x.slice(0, 4)}`;
function spotLink(x) {
  if (x.t === "stk") return `https://www.nseindia.com/get-quotes/equity?symbol=${encodeURIComponent(x.s)}`;
  if (x.t === "idx") return tvUrl("NSE:" + (TVIDX[x.s] || x.s));
  if (/GOLD|SILVER/.test(x.s)) return "https://ibjarates.com/";
  return tvUrl({CRUDEOIL: "NYMEX:CL1!", NATURALGAS: "NYMEX:NG1!", COPPER: "LME:CA1!", ALUMINIUM: "LME:AH1!", ZINC: "LME:ZS1!", LEAD: "LME:PB1!", NICKEL: "LME:NI1!"}[x.s] || "MCX:" + x.s + "1!");
}
const hmF = t => t ? fmtT(t, {hour: "numeric", minute: "2-digit", hour12: true}) : "—";
function liveBar() {
  const F = D.fut || {}, lt = F.live_ts, fresh = lt && Date.now() - new Date(lt) < 20 * 60000, open = fresh && (F.live_nse || F.live_mcx);
  const what = open ? (F.live_nse ? Ws("NSE (15-min delay) + MCX (real-time)", "NSE (১৫ মিনিট দেরি) + MCX (রিয়েল-টাইম)") : Ws("MCX real-time · NSE closed", "MCX রিয়েল-টাইম · NSE বন্ধ")) : "";
  return `<div class="livebar ${open ? "on" : ""}"><span>${open ? "🟢 " + Ws("Live", "লাইভ") + " · " + what + " · " + Ws("prices at", "দাম") + " " + hmF(lt) + " · " + Ws("updates every ~5 min", "প্রায় ৫ মিনিটে আপডেট")
    : "⚪ " + Ws("Market closed", "বাজার বন্ধ") + (lt ? " · " + Ws("last live prices", "শেষ লাইভ দাম") + " " + fmtT(lt, {day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true}) : "") + " · NSE EOD " + (F.nse_date || "—")}</span><button class="chip" data-futre="1">↻ ${Ws("Refresh", "রিফ্রেশ")}</button></div>`;
}
async function reloadFut(force) {
  try { const r = await fetch(`data/futures.json?t=${Date.now()}`, {cache: "no-store"}); if (r.ok) D.fut = await r.json(); } catch (e) {}
  if (S.tab === "fut" && document.activeElement?.id !== "fq") render();
  if (force) toast(Ws("Prices reloaded", "দাম রিলোড হয়েছে"));
}
setInterval(() => { if (!document.hidden && S.tab === "fut") reloadFut(); }, 120000);
/* lot size and rupee profit/loss for a 1-point (₹1) move in the near future, per 1 lot */
const MCX_LOT = {CRUDEOIL: [100, "bbl", 100], NATURALGAS: [1250, "mmBtu", 1250], GOLD: [1, "kg", 100], GOLDM: [100, "g", 10], SILVER: [30, "kg", 30], SILVERM: [5, "kg", 5],
  COPPER: [2500, "kg", 2500], ZINC: [5000, "kg", 5000], ALUMINIUM: [5000, "kg", 5000], LEAD: [5000, "kg", 5000], NICKEL: [250, "kg", 250]};
function lotOf(x) {
  if (x.t === "com") { const m = MCX_LOT[x.s]; return m ? {lot: m[0], u: m[1], pt: m[2]} : null; }
  return x.lot ? {lot: x.lot, u: x.t === "idx" ? Ws("units", "ইউনিট") : Ws("shares", "শেয়ার"), pt: x.lot} : null;
}
const lotTxt = L => L ? `${num(L.lot, 0)} <small class="ev-t">${L.u}</small>` : "—";
const ptTxt = L => L ? `₹${num(L.pt, 0)}` : "—";
/* "Trade backwardation": only the NEAR month is below spot, the NEXT month is back above (e.g. spot 1000, near 960, next 1020) */
const isTB = x => !!(x.spot && x.c[0] && x.c[1] && x.c[0].p < x.spot && (FS.tbl ? x.c[1].p > x.c[0].p : x.c[1].p > x.spot));
function futList() {
  const all = (D.fut && D.fut.items) || [], q = FS.q.trim().toUpperCase();
  let a = all.filter(x => (FS.ty === "sel" ? FSEL.has(x.s) : (FS.ty === "all" || x.t === FS.ty || (FS.ty === "new" && isNew(x)))) && (FS.st === "all" || (FS.st === "trade" ? isTB(x) : x.st === FS.st)) && (FS.ty === "sel" || !FS.liq || q || liquid(x)) &&
    (!q || x.s.includes(q) || (x.name || "").toUpperCase().includes(q)));
  const key = {b: x => x.b, ann: x => x.ann ?? x.b, cv: x => x.cv ?? 0, s: x => x.s, oi: x => -(x.c[0].doi || 0) / Math.max(1, x.c[0].oi)}[FS.sort];
  a.sort((m, n) => { const u = key(m), v = key(n); return (u < v ? -1 : u > v ? 1 : 0) * FS.dir; });
  return a;
}
function lineSVG(pts, opt = {}) {  // pts: [{l, v}]
  if (pts.length < 2) return "";
  const W0 = 320, H0 = 150, px = 36, py = 22, vs = pts.map(p => p.v), lo = Math.min(...vs), hi = Math.max(...vs), r = hi - lo || hi * .001 || 1;
  const X = i => px + i * (W0 - 2 * px) / (pts.length - 1), Y = v => H0 - py - (v - lo) / r * (H0 - 2 * py);
  const col = opt.col || "var(--a1)";
  return `<svg viewBox="0 0 ${W0} ${H0}" class="fchart" role="img" aria-label="${esc(opt.label || "")}"><polyline fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round" points="${pts.map((p, i) => X(i) + "," + Y(p.v)).join(" ")}" style="filter:drop-shadow(0 0 4px ${col})"/>${pts.map((p, i) => `<circle cx="${X(i)}" cy="${Y(p.v)}" r="4.5" fill="${i === 0 && opt.firstHollow ? "var(--bg)" : col}" stroke="${col}" stroke-width="2"/><text x="${X(i)}" y="${Y(p.v) - 9}" text-anchor="middle" class="fv">${num(p.v, opt.d ?? 2)}</text><text x="${X(i)}" y="${H0 - 4}" text-anchor="middle" class="fl">${esc(p.l)}</text>`).join("")}</svg>`;
}
function barSVG(h) {  // basis history [[day, b]]
  if (!h.length) return "";
  const W0 = 320, H0 = 130, m = Math.max(.05, ...h.map(x => Math.abs(x[1]))), mid = H0 / 2 - 6, bw = Math.min(22, (W0 - 20) / h.length - 3);
  return `<svg viewBox="0 0 ${W0} ${H0}" class="fchart" role="img" aria-label="basis history"><line x1="6" x2="${W0 - 6}" y1="${mid}" y2="${mid}" stroke="var(--line)"/>${h.map((x, i) => { const hh = Math.abs(x[1]) / m * (mid - 14), xx = 10 + i * (bw + 3), neg = x[1] < 0;
    return `<rect x="${xx}" y="${neg ? mid : mid - hh}" width="${bw}" height="${Math.max(1, hh)}" rx="3" fill="${neg ? "var(--up)" : "var(--dn)"}" opacity=".85"><title>${x[0]}: ${pc2(x[1])}</title></rect>`; }).join("")}<text x="8" y="12" class="fl" text-anchor="start">${pc2(m)}</text><text x="8" y="${H0 - 18}" class="fl" text-anchor="start">${pc2(-m)}</text><text x="10" y="${H0 - 3}" class="fl" text-anchor="start">${esc(h[0][0].slice(5))}</text><text x="${W0 - 8}" y="${H0 - 3}" class="fl" text-anchor="end">${esc(h[h.length - 1][0].slice(5))}</text></svg>`;
}

/* ---------- live quote panel inside a futures instrument: spot + near + next, refreshed every 10 s ---------- */
const LQ = {sym: null, data: null, ts: null, err: null, timer: null, busy: false};
const LQ_SPOT = {CRUDEOIL: ["NYMEX:CL1!", 1], NATURALGAS: ["NYMEX:NG1!", 1], COPPER: ["LME:CA1!", 1000], ALUMINIUM: ["LME:AH1!", 1000], ZINC: ["LME:ZS1!", 1000], LEAD: ["LME:PB1!", 1000], NICKEL: ["LME:NI1!", 1000]};
function lqRows(x) {
  const mon = d => new Date(d + "T00:00:00Z").toLocaleString("en-IN", {month: "short", year: "2-digit", timeZone: "UTC"});
  const rows = [];
  if (x.t === "stk") rows.push({k: "spot", l: Ws("Spot (NSE cash)", "স্পট (NSE ক্যাশ)"), t: "NSE:" + tvSym(x.s), link: `https://www.nseindia.com/get-quotes/equity?symbol=${encodeURIComponent(x.s)}`});
  else if (x.t === "idx") rows.push({k: "spot", l: Ws("Spot (index)", "স্পট (ইনডেক্স)"), t: "NSE:" + (TVIDX[x.s] || x.s)});
  else { const m = LQ_SPOT[x.s] || LQ_SPOT[x.s.replace(/(MINI|M)$/, "")];
    if (m) rows.push({k: "spot", l: Ws("Spot ≈ world price × ₹/$", "স্পট ≈ বিশ্ব দাম × ₹/$"), t: m[0], div: m[1], fx: true, link: tvUrl(m[0])});
    else if (x.spot) rows.push({k: "spot", l: Ws("Spot (IBJA daily rate)", "স্পট (IBJA দৈনিক রেট)"), fixed: x.spot, link: "https://ibjarates.com/"}); }
  x.c.slice(0, 2).forEach((c, i) => { const t = contractT(x, c); rows.push({k: i ? "next" : "near", l: (i ? Ws("Next future", "নেক্সট ফিউচার") : Ws("Near future", "নিয়ার ফিউচার")) + " · " + mon(c.x), t, store: c.p}); });
  rows.forEach(r => { if (!r.link && r.t) r.link = tvUrl(r.t); });
  return rows;
}
const lqMode = m => !m ? "" : m === "streaming" ? Ws("real-time", "রিয়েল-টাইম") : /delayed_streaming_(\d+)/.test(m) ? Ws(`${+RegExp.$1 / 60} min delayed`, `${+RegExp.$1 / 60} মিনিট দেরি`) : m === "endofday" ? Ws("end of day", "দিনের শেষ") : esc(m);
function lqHTML(x) {
  const rows = lqRows(x), Q = LQ.sym === x.s && LQ.data ? LQ.data : null, fx = Q && Q["FX_IDC:USDINR"] && Q["FX_IDC:USDINR"].p;
  const val = r => { if (r.fixed) return {p: r.fixed, live: false};
    const q = Q && Q[r.t]; if (q && q.p) return {p: r.fx ? (fx ? q.p * fx / r.div : null) : q.p, chg: q.chg, mode: q.mode, live: true};
    if (r.k === "spot") return {p: x.spot, live: false}; return {p: r.store, live: false}; };
  const V = Object.fromEntries(rows.map(r => [r.k, val(r)])), dec = (V.near.p || 0) > 5000 ? 1 : 2;
  const basis = V.spot && V.spot.p && V.near.p ? (V.near.p - V.spot.p) / V.spot.p * 100 : null, nn = V.near.p && V.next && V.next.p ? (V.next.p - V.near.p) / V.near.p * 100 : null;
  const key = x.t === "com" ? nn : basis, back = key != null && key < 0;
  const mode = (Q && Q[rows.find(r => r.k === "near").t] || {}).mode;
  const status = !Q ? (LQ.err ? `<div class="lqmsg">⚠️ ${LQ.err}</div>` : `<div class="lqmsg">⏳ ${Ws("Getting live prices…", "লাইভ দাম আনা হচ্ছে…")}</div>`)
    : `<div class="lqmsg ok">🔴 ${Ws("LIVE", "লাইভ")} · ${Ws("updated", "আপডেট")} ${new Date(LQ.ts).toLocaleTimeString("en-IN", {hour: "numeric", minute: "2-digit", second: "2-digit"})} · ${lqMode(mode)} · TradingView · ${Ws("refreshes every 10 s", "প্রতি ১০ সেকেন্ডে রিফ্রেশ")}</div>`;
  return `<div class="sh">📡 ${Ws("Live prices — spot, near & next", "লাইভ দাম — স্পট, নিয়ার ও নেক্সট")}</div>${status}
  <div class="lqgrid">${rows.map(r => { const v = V[r.k];
    return `<a class="lqrow ${r.k}" href="${r.link}" target="_blank" rel="noopener"><span class="lql">${r.l}<small>${r.t ? esc(r.t) : ""}${!v.live && Q ? " · " + Ws("app data", "অ্যাপের ডেটা") : ""}</small></span><b>${v.p == null ? "—" : num(v.p, dec)}</b><span class="${v.chg > 0 ? "up" : v.chg < 0 ? "dn" : "mut"}">${v.chg == null ? "" : (v.chg > 0 ? "▲" : v.chg < 0 ? "▼" : "") + num(Math.abs(v.chg), 2) + "%"}</span><i>↗</i></a>`; }).join("")}</div>
  <div class="lqsum">${basis != null ? `<div><small>${Ws("Basis now (near − spot)", "এখনকার বেসিস (নিয়ার − স্পট)")}</small><b class="${basis < 0 ? "up" : "dn"}">${basis > 0 ? "+" : ""}${num(basis, 2)}%</b></div>` : ""}${nn != null ? `<div><small>${Ws("Next − near", "নেক্সট − নিয়ার")}</small><b class="${nn < 0 ? "up" : "dn"}">${nn > 0 ? "+" : ""}${num(nn, 2)}%</b></div>` : ""}
  ${lotOf(x) ? `<div><small>${Ws("1 lot · ₹ per 1 pt", "১ লট · ১ পয়েন্টে ₹")}</small><b>${num(lotOf(x).lot, 0)} · ₹${num(lotOf(x).pt, 0)}</b></div>` : ""}
  ${key != null ? `<div><small>${Ws("Right now", "এই মুহূর্তে")}</small><b class="${back ? "up" : "mut"}">${back ? Ws("Backwardation", "ব্যাকওয়ার্ডেশন") : Ws("Contango", "কন্টাঙ্গো")}</b></div>` : ""}</div>
  <p class="ev-t">${Ws("Tap any row to open that exact contract live on TradingView (or NSE for the stock). NSE prices are 15 min delayed; MCX is real-time.", "যেকোনো সারিতে ট্যাপ করে TradingView-তে (শেয়ারের জন্য NSE-তে) ঠিক সেই কন্ট্র্যাক্ট লাইভ খুলুন। NSE দাম ১৫ মিনিট দেরিতে; MCX রিয়েল-টাইম।")}${x.t === "com" && x.ch === "metal" ? " " + Ws("Base-metal spot = LME × ₹/$ without import duty, so MCX trades above it.", "বেস-মেটাল স্পট = LME × ₹/$, আমদানি শুল্ক ছাড়া, তাই MCX এর উপরে থাকে।") : ""}</p>`;
}
async function lqTick() {
  const el = document.getElementById("lq");
  if (!el) { clearInterval(LQ.timer); LQ.timer = null; return; }
  if (document.hidden || LQ.busy) return;
  const x = ((D.fut && D.fut.items) || []).find(i => i.s === el.dataset.sym); if (!x) return;
  const rows = lqRows(x), t = rows.filter(r => r.t).map(r => r.t); if (rows.some(r => r.fx)) t.push("FX_IDC:USDINR");
  LQ.busy = true;
  try {
    const r = await fetch(liveUrl() + "/quote?t=" + encodeURIComponent(t.join(",")), {cache: "no-store"});
    const j = r.ok ? await r.json() : null;
    if (j && j.ok && Object.keys(j.q || {}).length) { LQ.data = j.q; LQ.ts = j.ts; LQ.err = null; }
    else LQ.err = r.status === 404 || (j && j.app) ? Ws("Live quotes need the updated helper (see the Data status tab → Live helper). Showing the app's 5-minute prices; tap a row to see it live.", "লাইভ দামের জন্য হেল্পার আপডেট দরকার। এখন অ্যাপের ৫-মিনিটের দাম দেখাচ্ছে; সারিতে ট্যাপ করে লাইভ দেখুন।") : Ws("Live source didn't answer — retrying. Tap a row to see it live.", "লাইভ সোর্স উত্তর দেয়নি — আবার চেষ্টা হচ্ছে। সারিতে ট্যাপ করে লাইভ দেখুন।");
  } catch (e) { LQ.err = Ws("No connection to the live helper — retrying. Tap a row to see it live.", "লাইভ হেল্পারে সংযোগ নেই — আবার চেষ্টা হচ্ছে। সারিতে ট্যাপ করে লাইভ দেখুন।"); }
  LQ.busy = false;
  const el2 = document.getElementById("lq"); if (el2 && el2.dataset.sym === x.s) el2.innerHTML = lqHTML(x);
}
function lqStart() {
  const el = document.getElementById("lq");
  if (!el) { if (LQ.timer) { clearInterval(LQ.timer); LQ.timer = null; } return; }
  if (LQ.sym !== el.dataset.sym) { LQ.sym = el.dataset.sym; LQ.data = null; LQ.err = null; LQ.ts = null; lqTick(); }
  if (!LQ.timer) LQ.timer = setInterval(lqTick, 10000);
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && document.getElementById("lq")) lqTick(); });


/* ---------- Live Chart tab: line or candles for Nifty, Bank Nifty, Sensex, gold, silver, crude, Nasdaq, DXY, US 10Y + any NSE stock, and a 2-chart compare ---------- */
const LC_DEF = [["^NSEI", "Nifty 50", "NSE:NIFTY"], ["^NSEBANK", "Bank Nifty", "NSE:BANKNIFTY"], ["^BSESN", "Sensex", "BSE:SENSEX"], ["GC=F", "Gold", "COMEX:GC1!"], ["SI=F", "Silver", "COMEX:SI1!"],
  ["CL=F", "Crude oil", "NYMEX:CL1!"], ["^IXIC", "Nasdaq", "NASDAQ:IXIC"], ["DX-Y.NYB", "Dollar index (DXY)", "TVC:DXY"], ["^TNX", "US 10Y yield", "TVC:US10Y"]];
const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch (e) { return d; } }, lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const LCH = {s: "^NSEI", r: "1d", type: lsGet("ml-chart-type", "line"), data: null, src: null, err: null, timer: null, busy: false, mine: lsGet("ml-chart-syms", [])};
const CMP = {a: "^NSEI", b: "GC=F", r: "1y", da: null, db: null, err: null, busy: false};
const lcSave = () => lsSet("ml-chart-syms", LCH.mine);
const lcName = s => (LC_DEF.find(x => x[0] === s) || [])[1] || s.replace(/\.NS$/, "");
const lcTV = s => (LC_DEF.find(x => x[0] === s) || [])[2] || "NSE:" + tvSym(s.replace(/\.NS$/, ""));
const LC_NEED = () => Ws("Live charts need the updated live helper on Cloudflare (paste the new helper code once). Meanwhile tap TradingView ↗ to see this chart live.", "লাইভ চার্টের জন্য Cloudflare-এর লাইভ হেল্পার আপডেট দরকার (নতুন কোড একবার পেস্ট করুন)। ততক্ষণ TradingView ↗ চেপে লাইভ চার্ট দেখুন।");
async function lcFetch(s, r) {
  const res = await fetch(liveUrl() + "/chart?s=" + encodeURIComponent(s) + "&r=" + r, {cache: "no-store"});
  const j2 = res.ok || res.status === 404 ? await res.json().catch(() => null) : null;
  if (j2 && j2.ok && Array.isArray(j2.rows)) return Object.assign(j2, {s, r});
  throw new Error(j2 && j2.err && !j2.app ? j2.err : "helper");
}
const lcDec = v => Math.abs(v) >= 1000 ? 2 : Math.abs(v) >= 50 ? 2 : 3;
const lcLab = (r, t, tz) => { const dt = new Date(t * 1000); return r === "1d" || r === "5d" ? dt.toLocaleTimeString("en-IN", {hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata"}) : dt.toLocaleDateString("en-IN", {day: "numeric", month: "short", year: r === "5y" || r === "1y" ? "2-digit" : undefined, timeZone: tz || "Asia/Kolkata"}); };
const LG = {W: 640, H: 340, pl: 8, pr: 76, pt: 12, pb: 28};
function lcSvg(d, type) {
  const rows = (d && d.rows) || []; if (rows.length < 2) return `<div class="empty">${Ws("No chart data for this range yet.", "এই সময়ের চার্ট ডেটা এখনও নেই।")}</div>`;
  const {W: W0, H: H0, pl, pr, pt, pb} = LG, c = rows.map(r => r[4]), pc = d.r === "1d" && d.prev ? d.prev : null;
  const lo0 = Math.min(...rows.map(r => r[3] ?? r[4]), pc ?? Infinity), hi0 = Math.max(...rows.map(r => r[2] ?? r[4]), pc ?? -Infinity);
  const pad = (hi0 - lo0) * .06 || 1, lo = lo0 - pad, hi = hi0 + pad, X = i => pl + (i + .5) / rows.length * (W0 - pl - pr), Y = v => pt + (hi - v) / (hi - lo) * (H0 - pt - pb);
  const base = pc ?? c[0], col = c[c.length - 1] >= base ? "#2dffa2" : "#ff4d6d", dec = hi > 1000 ? 0 : hi > 50 ? 1 : 2;
  let plot;
  if (type === "candle") {
    const bw = Math.max(1.2, (W0 - pl - pr) / rows.length * .66);
    plot = rows.map((r, i) => { const o = r[1] ?? r[4], cl = r[4], h = r[2] ?? Math.max(o, cl), l = r[3] ?? Math.min(o, cl), up = cl >= o, k = up ? "#2dffa2" : "#ff4d6d", x = X(i);
      return `<line x1="${x}" x2="${x}" y1="${Y(h)}" y2="${Y(l)}" stroke="${k}" stroke-width="1"/><rect x="${x - bw / 2}" y="${Y(Math.max(o, cl))}" width="${bw}" height="${Math.max(1, Math.abs(Y(o) - Y(cl)))}" fill="${up ? k : k}" fill-opacity="${up ? .85 : 1}"/>`; }).join("");
  } else {
    const line = rows.map((r, i) => (i ? "L" : "M") + X(i).toFixed(1) + "," + Y(r[4]).toFixed(1)).join("");
    plot = `<defs><linearGradient id="lcg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".35"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs><path d="${line}L${X(rows.length - 1)},${H0 - pb}L${X(0)},${H0 - pb}Z" fill="url(#lcg)"/><path d="${line}" fill="none" stroke="${col}" stroke-width="2"/>
      <circle cx="${X(rows.length - 1)}" cy="${Y(c[c.length - 1])}" r="4" fill="${col}"><animate attributeName="r" values="3;7;3" dur="1.6s" repeatCount="indefinite"/></circle>`;
  }
  const ticks = [0, .25, .5, .75, 1].map(f => lo + (hi - lo) * f), xs = [0, Math.floor(rows.length / 3), Math.floor(rows.length * 2 / 3), rows.length - 1];
  return `<svg viewBox="0 0 ${W0} ${H0}" class="lcsvg" id="lcsvg" role="img" aria-label="${esc(lcName(d.s))} chart" data-lo="${lo}" data-hi="${hi}">
    ${ticks.map(v => `<line x1="${pl}" x2="${W0 - pr}" y1="${Y(v)}" y2="${Y(v)}" stroke="rgba(133,147,171,.15)"/><text x="${W0 - pr + 6}" y="${Y(v) + 4}" font-size="12.5" fill="#8593ab">${num(v, dec)}</text>`).join("")}
    ${pc ? `<line x1="${pl}" x2="${W0 - pr}" y1="${Y(pc)}" y2="${Y(pc)}" stroke="#8593ab" stroke-dasharray="4 4"/><text x="${pl + 4}" y="${Y(pc) - 4}" font-size="11" fill="#8593ab">${Ws("prev close", "আগের ক্লোজ")}</text>` : ""}
    ${plot}${xs.map(i => `<text x="${Math.min(Math.max(X(i), 30), W0 - pr - 30)}" y="${H0 - 8}" font-size="12" fill="#8593ab" text-anchor="middle">${lcLab(d.r, rows[i][0], d.tz)}</text>`).join("")}
    <g id="lchov" style="display:none"><line id="lchl" y1="${pt}" y2="${H0 - pb}" stroke="#e8f6ff" stroke-opacity=".5"/><circle id="lchc" r="4.5" fill="#e8f6ff"/></g></svg>`;
}
function lcHead(d) {
  if (!d || !d.rows || !d.rows.length) return "";
  const last = d.rows[d.rows.length - 1][4], base = d.r === "1d" && d.prev ? d.prev : d.rows[0][4], ch = last - base, pc = ch / base * 100, dec = lcDec(last);
  const t = new Date(d.rows[d.rows.length - 1][0] * 1000).toLocaleString("en-IN", {day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata"});
  return `<div class="lchead"><div><div class="lcn">${esc(lcName(d.s))}</div><div class="ev-t">${esc(d.name || "")}${d.cur ? " · " + esc(d.cur) : ""}</div></div><div class="lcp"><b>${num(last, dec)}</b><span class="${ch >= 0 ? "up" : "dn"}">${ch >= 0 ? "▲" : "▼"} ${num(Math.abs(ch), dec)} (${num(Math.abs(pc), 2)}%)</span><small class="ev-t">${t} IST · ${d.r === "1d" ? Ws("vs prev close", "আগের ক্লোজের তুলনায়") : Ws("over range", "পুরো সময়ে")}</small></div></div>`;
}
const lcSyms = () => LC_DEF.map(x => x[0]).concat(LCH.mine);
function lcBody() {
  const d = LCH.data && LCH.data.s === LCH.s && LCH.data.r === LCH.r ? LCH.data : null;
  const srcTxt = LCH.src === "live" ? `🔴 ${Ws("LIVE · refreshes every 30 s", "লাইভ · প্রতি ৩০ সেকেন্ডে রিফ্রেশ")} · ` : "";
  return `${lcHead(d)}<div class="lcwrap">${d ? lcSvg(d, LCH.type) : `<div class="empty">${LCH.err || Ws("Loading chart…", "চার্ট লোড হচ্ছে…")}</div>`}<div class="lctip" id="lctip" hidden></div></div><div class="ev-t lcsrc">${srcTxt}${Ws("Data: Yahoo Finance (NSE ~1 min delay)", "ডেটা: Yahoo Finance (NSE ~১ মিনিট দেরি)")}</div>`;
}
function chartView() {
  const chip = s => `<button class="chip lcchip" aria-pressed="${LCH.s === s}" data-lcs="${esc(s)}">${esc(lcName(s))}${LCH.mine.includes(s) ? ` <i data-lcdel="${esc(s)}" title="remove">✕</i>` : ""}</button>`;
  const rg = [["1d", "1D"], ["5d", "5D"], ["1mo", "1M"], ["6mo", "6M"], ["1y", "1Y"], ["5y", "5Y"]];
  const stocks = ((D.fut && D.fut.items) || []).filter(x => x.t === "stk").map(x => x.s).sort();
  const opt = sel => lcSyms().map(s => `<option value="${esc(s)}" ${s === sel ? "selected" : ""}>${esc(lcName(s))}</option>`).join("");
  return `<h2>📉 ${W("Live Chart", "লাইভ চার্ট")}</h2><div class="card lccard" id="lccard">
    <div class="chips lcchips">${lcSyms().map(chip).join("")}</div>
    <div class="lcadd"><input id="lcin" list="lclist" placeholder="${Ws("Add any NSE stock, e.g. RELIANCE", "যেকোনো NSE শেয়ার লিখুন, যেমন RELIANCE")}" autocomplete="off" autocapitalize="characters"><datalist id="lclist">${stocks.map(x => `<option value="${esc(x)}">`).join("")}</datalist><button class="chip" data-lcadd="1">＋ ${Ws("Add", "যোগ")}</button></div>
    <div class="chips lcr"><span class="lcseg">${[["line", "📈 " + Ws("Line", "লাইন")], ["candle", "🕯 " + Ws("Candles", "ক্যান্ডেল")]].map(([k, l]) => `<button class="chip" aria-pressed="${LCH.type === k}" data-lct="${k}">${l}</button>`).join("")}</span></div>
    <div id="lcbody">${lcBody()}</div>
    <div class="chips lcr">${rg.map(([k, l]) => `<button class="chip" aria-pressed="${LCH.r === k}" data-lcr="${k}">${l}</button>`).join("")}<a class="chip" href="https://www.tradingview.com/chart/?symbol=${encodeURIComponent(lcTV(LCH.s))}" target="_blank" rel="noopener">TradingView ↗</a></div></div>
  <h2>⚖️ ${W("Compare two charts", "দুটি চার্ট তুলনা")}</h2><div class="card lccard" id="cmpcard">
    <div class="cmpsel"><label><span class="cmpdot a"></span><select id="cmpA">${opt(CMP.a)}</select></label><span class="ev-t">vs</span><label><span class="cmpdot b"></span><select id="cmpB">${opt(CMP.b)}</select></label></div>
    <div class="chips lcr">${[["1mo", "1M"], ["6mo", "6M"], ["1y", "1Y"], ["5y", "5Y"]].map(([k, l]) => `<button class="chip" aria-pressed="${CMP.r === k}" data-cmpr="${k}">${l}</button>`).join("")}</div>
    <div id="cmpbody">${cmpBody()}</div></div>`;
}
/* ---- compare: both rebased to 0% at the start of the range ---- */
function cmpStats(a, b) {
  const da = new Map(a.rows.map(r => [new Date(r[0] * 1000).toISOString().slice(0, 10), r[4]])), db = new Map(b.rows.map(r => [new Date(r[0] * 1000).toISOString().slice(0, 10), r[4]]));
  const days = [...da.keys()].filter(k => db.has(k)).sort(), ra = [], rb = [];
  for (let i = 1; i < days.length; i++) { ra.push(da.get(days[i]) / da.get(days[i - 1]) - 1); rb.push(db.get(days[i]) / db.get(days[i - 1]) - 1); }
  if (ra.length < 8) return null;
  const m = v => v.reduce((s, x) => s + x, 0) / v.length, ma = m(ra), mb = m(rb);
  let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < ra.length; i++) { sab += (ra[i] - ma) * (rb[i] - mb); saa += (ra[i] - ma) ** 2; sbb += (rb[i] - mb) ** 2; }
  return {corr: sab / Math.sqrt(saa * sbb), n: ra.length};
}
function cmpBody() {
  const a = CMP.da && CMP.da.s === CMP.a && CMP.da.r === CMP.r ? CMP.da : null, b = CMP.db && CMP.db.s === CMP.b && CMP.db.r === CMP.r ? CMP.db : null;
  if (!a || !b) return `<div class="empty">${CMP.err || Ws("Loading both charts…", "দুটি চার্ট লোড হচ্ছে…")}</div>`;
  const {W: W0, H: H0, pl, pr, pt, pb} = LG, pa = a.rows.map(r => [r[0], (r[4] / a.rows[0][4] - 1) * 100]), pbv = b.rows.map(r => [r[0], (r[4] / b.rows[0][4] - 1) * 100]);
  const t0 = Math.min(pa[0][0], pbv[0][0]), t1 = Math.max(pa[pa.length - 1][0], pbv[pbv.length - 1][0]), all = pa.concat(pbv).map(x => x[1]);
  const lo0 = Math.min(0, ...all), hi0 = Math.max(0, ...all), pad = (hi0 - lo0) * .08 || 1, lo = lo0 - pad, hi = hi0 + pad;
  const X = t => pl + (t - t0) / (t1 - t0 || 1) * (W0 - pl - pr), Y = v => pt + (hi - v) / (hi - lo) * (H0 - pt - pb);
  const path = p => p.map((q, i) => (i ? "L" : "M") + X(q[0]).toFixed(1) + "," + Y(q[1]).toFixed(1)).join("");
  const ticks = [0, .25, .5, .75, 1].map(f => lo + (hi - lo) * f), fa = pa[pa.length - 1][1], fb = pbv[pbv.length - 1][1], st = cmpStats(a, b);
  const xs = [t0, t0 + (t1 - t0) / 3, t0 + (t1 - t0) * 2 / 3, t1];
  const svg = `<svg viewBox="0 0 ${W0} ${H0}" class="lcsvg" id="cmpsvg" role="img" aria-label="compare chart">
    ${ticks.map(v => `<line x1="${pl}" x2="${W0 - pr}" y1="${Y(v)}" y2="${Y(v)}" stroke="rgba(133,147,171,.15)"/><text x="${W0 - pr + 6}" y="${Y(v) + 4}" font-size="12.5" fill="#8593ab">${v > 0 ? "+" : ""}${num(v, 1)}%</text>`).join("")}
    <line x1="${pl}" x2="${W0 - pr}" y1="${Y(0)}" y2="${Y(0)}" stroke="#8593ab" stroke-dasharray="4 4"/>
    <path d="${path(pa)}" fill="none" stroke="#00f0ff" stroke-width="2.2"/><path d="${path(pbv)}" fill="none" stroke="#ffb020" stroke-width="2.2"/>
    ${xs.map(t => `<text x="${Math.min(Math.max(X(t), 30), W0 - pr - 30)}" y="${H0 - 8}" font-size="12" fill="#8593ab" text-anchor="middle">${lcLab(CMP.r, t)}</text>`).join("")}
    <g id="cmphov" style="display:none"><line id="cmphl" y1="${pt}" y2="${H0 - pb}" stroke="#e8f6ff" stroke-opacity=".5"/></g></svg>`;
  const lead = fa === fb ? "" : W(`<b>${esc(lcName(fa > fb ? a.s : b.s))}</b> did better by <b>${num(Math.abs(fa - fb), 1)} points</b> over this period.`, `এই সময়ে <b>${esc(lcName(fa > fb ? a.s : b.s))}</b> <b>${num(Math.abs(fa - fb), 1)} পয়েন্ট</b> বেশি ভালো করেছে।`);
  const cw = st ? (st.corr > .6 ? Ws("move strongly together", "খুব একসাথে চলে") : st.corr > .25 ? Ws("tend to move together", "মোটামুটি একসাথে চলে") : st.corr > -.25 ? Ws("move mostly independently", "প্রায় আলাদা চলে") : st.corr > -.6 ? Ws("tend to move opposite", "উল্টো দিকে চলার প্রবণতা") : Ws("move strongly opposite", "খুব উল্টো চলে")) : "";
  return `<div class="cmpleg"><span><i class="cmpdot a"></i>${esc(lcName(a.s))} <b class="${fa >= 0 ? "up" : "dn"}">${fa >= 0 ? "+" : ""}${num(fa, 2)}%</b></span><span><i class="cmpdot b"></i>${esc(lcName(b.s))} <b class="${fb >= 0 ? "up" : "dn"}">${fb >= 0 ? "+" : ""}${num(fb, 2)}%</b></span></div>
    <div class="lcwrap">${svg}<div class="lctip" id="cmptip" hidden></div></div>
    <p class="ev-t">${lead}${st ? " " + W(`Correlation of daily moves: <b>${num(st.corr, 2)}</b> — they ${cw} (${st.n} common days).`, `দৈনিক ওঠানামার Correlation: <b>${num(st.corr, 2)}</b> — এরা ${cw} (${st.n}টি একই দিন)।`) : ""} ${Ws("Both lines start at 0% so different prices can be compared.", "দুটি লাইনই ০% থেকে শুরু, তাই আলাদা দামের জিনিসও তুলনা করা যায়।")}</p>`;
}
async function cmpLoad() {
  if (CMP.busy) return; CMP.busy = true;
  const a = CMP.a, b = CMP.b, r = CMP.r;
  try { const [x, y] = await Promise.all([lcFetch(a, r), lcFetch(b, r)]); CMP.da = x; CMP.db = y; CMP.err = null; }
  catch (e) { CMP.da = CMP.db = null; CMP.err = e.message === "helper" ? LC_NEED() : Ws("Chart not available right now: ", "এখন চার্ট পাওয়া যাচ্ছে না: ") + esc(e.message); }
  CMP.busy = false;
  if (a === CMP.a && b === CMP.b && r === CMP.r) { const el = document.getElementById("cmpbody"); if (el) { el.innerHTML = cmpBody(); cmpBind(); } }
}
function cmpBind() {
  const svg = document.getElementById("cmpsvg"), a = CMP.da, b = CMP.db; if (!svg || !a || !b) return;
  const tip = document.getElementById("cmptip"), hov = document.getElementById("cmphov"), t0 = Math.min(a.rows[0][0], b.rows[0][0]), t1 = Math.max(a.rows[a.rows.length - 1][0], b.rows[b.rows.length - 1][0]);
  const near = (rows, t) => rows.reduce((p, q) => Math.abs(q[0] - t) < Math.abs(p[0] - t) ? q : p, rows[0]);
  const move = ev => { const r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * LG.W, t = t0 + (x - LG.pl) / (LG.W - LG.pl - LG.pr) * (t1 - t0);
    const qa = near(a.rows, t), qb = near(b.rows, t), va = (qa[4] / a.rows[0][4] - 1) * 100, vb = (qb[4] / b.rows[0][4] - 1) * 100;
    hov.style.display = ""; const l = document.getElementById("cmphl"); l.setAttribute("x1", x); l.setAttribute("x2", x);
    tip.hidden = false; tip.textContent = `${lcLab(CMP.r, t)} · ${lcName(a.s)} ${va >= 0 ? "+" : ""}${va.toFixed(1)}% · ${lcName(b.s)} ${vb >= 0 ? "+" : ""}${vb.toFixed(1)}%`;
    tip.style.left = Math.min(Math.max(x / LG.W * r.width - 90, 0), r.width - 230) + "px"; };
  svg.addEventListener("pointermove", move); svg.addEventListener("pointerdown", move); svg.addEventListener("pointerleave", () => { hov.style.display = "none"; tip.hidden = true; });
}
async function lcLoad() {
  if (LCH.busy) return; LCH.busy = true;
  const s = LCH.s, r = LCH.r;
  try { LCH.data = await lcFetch(s, r); LCH.src = "live"; LCH.err = null; }
  catch (e) { LCH.data = null; LCH.src = null; LCH.err = e.message === "helper" ? LC_NEED() : Ws("Chart not available right now: ", "এখন চার্ট পাওয়া যাচ্ছে না: ") + esc(e.message); }
  LCH.busy = false;
  if (s === LCH.s && r === LCH.r) { const b = document.getElementById("lcbody"); if (b) { b.innerHTML = lcBody(); lcBind(); } }
}
function lcBind() {
  const svg = document.getElementById("lcsvg"), d = LCH.data; if (!svg || !d) return;
  const tip = document.getElementById("lctip"), hov = document.getElementById("lchov"), rows = d.rows, lo = +svg.dataset.lo, hi = +svg.dataset.hi, {W: W0, H: H0, pl, pr, pt, pb} = LG;
  const move = ev => { const r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * W0, i = Math.max(0, Math.min(rows.length - 1, Math.floor((x - pl) / (W0 - pl - pr) * rows.length)));
    const row = rows[i], X = pl + (i + .5) / rows.length * (W0 - pl - pr), Y = pt + (hi - row[4]) / (hi - lo) * (H0 - pt - pb);
    hov.style.display = ""; const l = document.getElementById("lchl"), c = document.getElementById("lchc"); l.setAttribute("x1", X); l.setAttribute("x2", X); c.setAttribute("cx", X); c.setAttribute("cy", Y);
    const intr = ["1d", "5d", "1mo"].includes(d.r), dt = new Date(row[0] * 1000).toLocaleString("en-IN", {day: "numeric", month: "short", year: intr ? undefined : "2-digit", hour: intr ? "numeric" : undefined, minute: intr ? "2-digit" : undefined, timeZone: "Asia/Kolkata"}), dc = lcDec(row[4]);
    tip.hidden = false; tip.textContent = LCH.type === "candle" && row[1] != null ? `${dt} · O ${num(row[1], dc)} H ${num(row[2], dc)} L ${num(row[3], dc)} C ${num(row[4], dc)}` : `${dt} · ${num(row[4], dc)}`;
    tip.style.left = Math.min(Math.max(X / W0 * r.width - 70, 0), r.width - (LCH.type === "candle" ? 260 : 150)) + "px"; };
  svg.addEventListener("pointermove", move); svg.addEventListener("pointerdown", move); svg.addEventListener("pointerleave", () => { hov.style.display = "none"; tip.hidden = true; });
}
function lcStart() {
  if (!document.getElementById("lccard")) { if (LCH.timer) { clearInterval(LCH.timer); LCH.timer = null; } return; }
  if (!LCH.data || LCH.data.s !== LCH.s || LCH.data.r !== LCH.r) lcLoad(); else lcBind();
  if (document.getElementById("cmpcard")) { if (!CMP.da || !CMP.db || CMP.da.s !== CMP.a || CMP.db.s !== CMP.b || CMP.da.r !== CMP.r) cmpLoad(); else cmpBind(); }
  const sa = document.getElementById("cmpA"), sb = document.getElementById("cmpB");
  if (sa) sa.onchange = e => { CMP.a = e.target.value; render(); };
  if (sb) sb.onchange = e => { CMP.b = e.target.value; render(); };
  if (!LCH.timer) LCH.timer = setInterval(() => { if (!document.getElementById("lccard")) { clearInterval(LCH.timer); LCH.timer = null; return; } if (!document.hidden && LCH.r === "1d") lcLoad(); }, 30000);
}

function futDetail(sym) {
  const x = ((D.fut && D.fut.items) || []).find(i => i.s === sym);
  if (!x) return `<div class="empty">${Ws("Not found.", "পাওয়া যায়নি।")}</div>`;
  const mon = d => new Date(d + "T00:00:00Z").toLocaleString("en-IN", {month: "short", timeZone: "UTC"});
  const inCurve = x.spot && !(x.t === "com" && x.ch === "metal");
  const pts = (inCurve ? [{l: Ws("Spot", "স্পট"), v: x.spot}] : []).concat(x.c.map((c, i) => ({l: [Ws("Near", "নিয়ার"), Ws("Next", "নেক্সট"), Ws("Far", "ফার"), "4th"][i] + " " + mon(c.x), v: c.p})));
  const com = x.t === "com", dec = x.spot && x.spot > 5000 ? 1 : 2;
  const link = com ? `https://www.tradingview.com/symbols/MCX-${x.s}1!/` : `https://www.nseindia.com/get-quotes/derivatives?symbol=${encodeURIComponent(x.s)}`;
  const curveCol = x.st === "back" ? "var(--up)" : "var(--a1)";
  return `<h2>⏳ ${fname(x)} ${stBadge(x)}</h2><div class="card lq" id="lq" data-sym="${esc(x.s)}">${lqHTML(x)}</div>${liveBar()}
  <div class="card"><div class="fkpi"><div><small>${com ? Ws("Next − Near", "নেক্সট − নিয়ার") : Ws("Basis (Near − Spot)", "বেসিস (নিয়ার − স্পট)")}</small><b class="${x.b < 0 ? "up" : x.b > 0 ? "dn" : ""}">${pc2(x.b)}</b></div>${com && x.spot ? `<div><small>${Ws("Spot", "স্পট")} · ${esc(x.ssrc || "")}</small><b>${x.sref ? "≈" : ""}${num(x.spot, 2)}</b></div><div><small>${Ws("Near − Spot", "নিয়ার − স্পট")}</small><b>${pc2(x.sb)}</b></div>` : ""}${com ? "" : `<div><small>${Ws("Annualised", "বার্ষিক হারে")}</small><b>${pc2(x.ann)}</b></div><div><small>${Ws("Next futures", "নেক্সট ফিউচার")}${x.c[1] ? " · " + new Date(x.c[1].x + "T00:00:00Z").toLocaleString("en-IN", {month: "short", timeZone: "UTC"}) : ""}</small><b>${x.c[1] ? num(x.c[1].p, 2) : "—"}</b></div>`}<div><small>${Ws("Days to expiry", "এক্সপায়ারি বাকি")}</small><b>${x.dte}</b></div></div>
  <div class="sh" style="margin-top:12px">📈 ${Ws("Term structure", "টার্ম স্ট্রাকচার")} ${com ? "" : Ws("(spot → futures)", "(স্পট → ফিউচার)")}</div>${lineSVG(pts, {col: curveCol, firstHollow: !!inCurve, d: dec, label: "term structure"})}
  <p class="ev-t">${x.st === "back" ? Ws("Curve slopes DOWN — later contracts are cheaper. Buyers want it NOW: tight supply or strong near-term demand.", "কার্ভ নিচের দিকে — পরের কন্ট্র্যাক্ট সস্তা। এখনই চাহিদা বেশি: সাপ্লাই টাইট বা কাছের চাহিদা শক্ত।") : Ws("Curve slopes UP — later contracts cost more (cost of carry: interest, storage). This is the normal state.", "কার্ভ উপরের দিকে — পরের কন্ট্র্যাক্ট দামি (ক্যারি খরচ: সুদ, স্টোরেজ)। এটাই স্বাভাবিক অবস্থা।")}</p></div>
  <div class="card"><div class="sh">📊 ${Ws("Basis history (last 20 days)", "বেসিস ইতিহাস (শেষ ২০ দিন)")}</div>${x.h.length > 1 ? barSVG(x.h) : `<div class="empty" style="padding:16px">${Ws("History builds up one bar per trading day — come back tomorrow.", "প্রতি ট্রেডিং দিনে একটা করে বার যোগ হবে — কাল আবার দেখুন।")}</div>`}<p class="ev-t">${Ws("Green bar = backwardation that day, red = contango.", "সবুজ বার = সেদিন ব্যাকওয়ার্ডেশন, লাল = কনট্যাঙ্গো।")}</p></div>
  <div class="card" style="overflow-x:auto"><div class="sh">💹 ${Ws("Real prices — tap Check to verify", "আসল দাম — যাচাই করতে Check চাপুন")}</div><table class="hist"><thead><tr><th>${Ws("Contract", "কন্ট্র্যাক্ট")}</th><th>${Ws("Price", "দাম")}</th><th>OI</th>${com ? "" : `<th>${Ws("OI chg", "OI পরিবর্তন")}</th>`}<th>${Ws("Volume", "ভলিউম")}</th><th>${Ws("Verify", "যাচাই")}</th></tr></thead><tbody>${x.spot ? `<tr><td>${Ws("Spot", "স্পট")}${x.ssrc ? ` <small class="ev-t">${esc(x.ssrc)}</small>` : ""}</td><td><b>${x.sref ? "≈" : ""}${num(x.spot, 2)}</b></td><td>—</td>${com ? "" : "<td>—</td>"}<td>—</td><td>${ext(spotLink(x), "Check")}</td></tr>` : ""}${x.c.map((c, i) => `<tr><td>${fmtT(c.x + "T06:00:00Z", {day: "numeric", month: "short", year: "2-digit"})}${com && i === x.act ? ` <span class="badge live">${Ws("most active", "সবচেয়ে সক্রিয়")}</span>` : ""}</td><td><b>${num(c.p, 2)}</b></td><td>${(c.oi || 0).toLocaleString("en-IN")}</td>${com ? "" : `<td class="${c.doi > 0 ? "up" : c.doi < 0 ? "dn" : ""}">${c.doi > 0 ? "+" : ""}${(c.doi || 0).toLocaleString("en-IN")}</td>`}<td>${(c.v || 0).toLocaleString("en-IN")}</td><td>${ext(tvUrl(contractT(x, c)), "Check")}</td></tr>`).join("")}</tbody></table>
  <div class="upd">${x.lt ? Ws("Prices as of", "দাম সময়") + " " + hmF(x.lt) + (x.lm === "streaming" ? Ws(" · real-time", " · রিয়েল-টাইম") : Ws(" · up to 15 min delayed", " · সর্বোচ্চ ১৫ মিনিট দেরি")) + " (TradingView)" : com ? Ws("MCX prices via TradingView", "MCX দাম, TradingView থেকে") : Ws("NSE end-of-day file", "NSE দিনের শেষের ফাইল") + " " + (D.fut.nse_date || "")} · ${Ws("Official", "অফিসিয়াল")}: ${ext(link, com ? "MCX / TradingView" : "NSE")}${com ? " · " + ext("https://www.mcxindia.com/market-data/market-watch", "MCX market watch") : ""}</div>
  <p class="ev-t" style="margin:6px 0 0">${Ws("OI change is from the NSE end-of-day file. NSE pages may ask you to open nseindia.com once before quotes load.", "OI পরিবর্তন NSE দিনের শেষের ফাইল থেকে। NSE পেজে দাম দেখাতে আগে একবার nseindia.com খুলতে হতে পারে।")}</p></div>
  ${com ? `<div class="note">${Ws("Spot: gold & silver = IBJA Indian bullion rate (gold 995 per 10 g, silver 999 per kg, without GST). Crude & natural gas ≈ NYMEX price × USD/INR (how MCX values them). Base metals ≈ LME price × USD/INR — it leaves out Indian import duty and premium, so MCX trades well above it; that's why the status for commodities uses Next vs Near (next cheaper than near = backwardation), not spot.", "স্পট: সোনা ও রুপা = IBJA ভারতীয় বুলিয়ন রেট (সোনা ৯৯৫ প্রতি ১০ গ্রাম, রুপা ৯৯৯ প্রতি কেজি, GST ছাড়া)। Crude ও প্রাকৃতিক গ্যাস ≈ NYMEX দাম × USD/INR (MCX এভাবেই মূল্য ধরে)। বেস মেটাল ≈ LME দাম × USD/INR — এতে ভারতের আমদানি শুল্ক ও প্রিমিয়াম নেই, তাই MCX এর চেয়ে বেশ উপরে চলে; সেজন্য কমোডিটির অবস্থা স্পট নয়, নেক্সট বনাম নিয়ার দিয়ে মাপা হয় (নেক্সট নিয়ারের চেয়ে সস্তা = ব্যাকওয়ার্ডেশন)।")}${x.ch === "crude" && x.s.startsWith("NATURAL") ? "<br>" + Ws("Natural gas is seasonal: winter months are usually priced above spring months every year, so a big gap here is partly normal.", "প্রাকৃতিক গ্যাস মৌসুমি: প্রতি বছর শীতের মাসের দাম সাধারণত বসন্তের মাসের চেয়ে বেশি থাকে, তাই এখানে বড় ফারাক আংশিক স্বাভাবিক।") : ""}</div>` : `<div class="note">${Ws("In stocks, futures below spot often means heavy short selling, a dividend coming before expiry, or arbitrage selling. Check news and OI change before reading it as a signal. For study, not investment advice.", "শেয়ারে ফিউচার স্পটের নিচে মানে প্রায়ই বেশি শর্ট সেলিং, এক্সপায়ারির আগে ডিভিডেন্ড, বা আর্বিট্রাজ বিক্রি। সংকেত ধরার আগে খবর ও OI পরিবর্তন দেখুন। পড়াশোনার জন্য, বিনিয়োগ পরামর্শ নয়।")}</div>`}`;
}


/* ---------------- economy view (India, US, China, Japan) ---------------- */
const ECO = {c: "IN", p: "m"};
const ECO_CTRY = {IN: {f: "🇮🇳", en: "India", bn: "ভারত", tgt: 4, tgtTxt: {en: "RBI target 4% (band 2–6%)", bn: "RBI লক্ষ্য ৪% (সীমা ২–৬%)"}, cur: "₹ per US$", bank: "RBI"},
  US: {f: "🇺🇸", en: "US", bn: "আমেরিকা", tgt: 2, tgtTxt: {en: "Fed target 2%", bn: "Fed লক্ষ্য ২%"}, cur: "US dollar index", bank: "Fed"},
  CN: {f: "🇨🇳", en: "China", bn: "চীন", tgt: 2, tgtTxt: {en: "PBoC aims for about 2%", bn: "PBoC-র লক্ষ্য প্রায় ২%"}, cur: "yuan per US$", bank: "PBoC"},
  JP: {f: "🇯🇵", en: "Japan", bn: "জাপান", tgt: 2, tgtTxt: {en: "BoJ target 2%", bn: "BoJ লক্ষ্য ২%"}, cur: "yen per US$", bank: "BoJ"}};
const ECO_IND = [  // key, freq, chart type, name, unit, how to aggregate (avg | last)
  ["gdp", "q", "bar", {en: "Real GDP growth", bn: "প্রকৃত GDP বৃদ্ধি"}, "% YoY", "avg"],
  ["cpi", "m", "line", {en: "CPI inflation", bn: "CPI মুদ্রাস্ফীতি"}, "% YoY", "avg"],
  ["core", "m", "line", {en: "Core CPI inflation", bn: "কোর CPI মুদ্রাস্ফীতি"}, "% YoY", "avg"],
  ["rate", "m", "line", {en: "Policy rate", bn: "পলিসি রেট"}, "%", "last"],
  ["real", "m", "bar", {en: "Real policy rate (rate − CPI)", bn: "প্রকৃত পলিসি রেট (রেট − CPI)"}, "%", "avg"],
  ["unemp", "m", "line", {en: "Unemployment rate", bn: "বেকারত্বের হার"}, "%", "avg"],
  ["ip", "m", "bar", {en: "Industrial production", bn: "শিল্প উৎপাদন"}, "% YoY", "avg"],
  ["exp", "m", "bar", {en: "Merchandise exports", bn: "পণ্য রপ্তানি"}, "% YoY", "avg"],
  ["y10", "m", "line", {en: "10-year bond yield", bn: "১০ বছরের বন্ড ইল্ড"}, "%", "avg"],
  ["pmi", "m", "line", {en: "Manufacturing PMI", bn: "ম্যানুফ্যাকচারিং PMI"}, "index (50 = no change)", "avg"],
  ["fx", "m", "line", {en: "Currency", bn: "মুদ্রা"}, "", "avg"]];
const ECO_A = [["NGDP_RPCH", {en: "GDP growth", bn: "GDP বৃদ্ধি"}, "%"], ["PCPIPCH", {en: "Inflation", bn: "মুদ্রাস্ফীতি"}, "%"], ["LUR", {en: "Unemployment", bn: "বেকারত্ব"}, "%"],
  ["GGXCNL_NGDP", {en: "Govt. fiscal balance", bn: "সরকারি রাজকোষ ব্যালান্স"}, "% of GDP"], ["GGXWDG_NGDP", {en: "Govt. debt", bn: "সরকারি ঋণ"}, "% of GDP"],
  ["BCA_NGDPD", {en: "Current account", bn: "কারেন্ট অ্যাকাউন্ট"}, "% of GDP"], ["NGDPDPC", {en: "GDP per person", bn: "মাথাপিছু GDP"}, "US$"]];
const PERIODS = {m: {en: "Monthly", bn: "মাসিক"}, q: {en: "Quarterly", bn: "ত্রৈমাসিক"}, y: {en: "Yearly", bn: "বার্ষিক"}};
const MON3 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const yNow = () => new Date().getFullYear();

function ecoSeries(C, key) {  // raw [[period, value]]
  if (key === "real") {
    const r = Object.fromEntries(C.m.rate || []), c = C.m.cpi || [];
    return c.filter(x => r[x[0]] != null).map(x => [x[0], +(r[x[0]] - x[1]).toFixed(2)]);
  }
  return (C.m[key] || C.q[key] || []);
}
function ecoAgg(C, ind, per) {  // -> [{l, v, k, f}]
  const [key, freq, , , , how] = ind, raw = ecoSeries(C, key);
  if (!raw.length) return [];
  const qOf = p => p.includes("Q") ? p : p.slice(0, 4) + "-Q" + (Math.floor((+p.slice(5, 7) - 1) / 3) + 1);
  const grp = (kf) => { const g = new Map(); for (const [p, v] of raw) { const k = kf(p); (g.get(k) || g.set(k, []).get(k)).push(v); }
    return [...g].map(([k, a]) => ({k, v: +(how === "last" ? a[a.length - 1] : a.reduce((s, x) => s + x, 0) / a.length).toFixed(2), n: a.length})); };
  if (per === "m") {
    if (freq === "q") return raw.slice(-10).map(([k, v]) => ({k, v, l: k.replace("-", " ")}));
    return raw.slice(-24).map(([k, v]) => ({k, v, l: MON3[+k.slice(5, 7) - 1] + " " + k.slice(2, 4)}));
  }
  if (per === "q") return grp(qOf).slice(-12).map(x => ({...x, l: x.k.slice(5) + " " + x.k.slice(2, 4), part: freq === "m" && x.n < 3}));
  let ys = grp(p => p.slice(0, 4)).map(x => ({...x, l: x.k, part: x.k === String(yNow()) && (freq === "m" ? x.n < 12 : x.n < 4)}));
  const imf = {gdp: "NGDP_RPCH", cpi: "PCPIPCH", unemp: "LUR"}[key], A = imf && C.a[imf];
  if (A) {  // yearly GDP, inflation and unemployment follow the IMF annual series, with its forecasts for the next two years
    const have = new Set(ys.filter(x => !x.part).map(x => x.k));
    const fy = A.filter(([y]) => !have.has(y) && +y <= yNow() + 2 && +y >= 2016).map(([y, v]) => ({k: y, l: y, v, f: +y >= yNow()}));
    ys = ys.filter(x => !x.part || !A.some(a => a[0] === x.k)).concat(fy).sort((a, b) => a.k.localeCompare(b.k));
  }
  return ys.slice(-12);
}
function ecoChart(pts, type, unit, label, d = 2) {
  if (pts.length < 2) return `<div class="empty" style="padding:14px">${Ws("Not enough data for this view.", "এই ভিউয়ের জন্য যথেষ্ট ডেটা নেই।")}</div>`;
  const W0 = 340, H0 = 175, L = 34, Rm = 8, T = 18, B = 26, vs = pts.map(p => p.v);
  let lo = Math.min(...vs), hi = Math.max(...vs); if (type === "bar") { lo = Math.min(0, lo); hi = Math.max(0, hi); }
  const pad = (hi - lo) * .12 || Math.abs(hi) * .1 || 1; lo -= type === "bar" && lo === 0 ? 0 : pad; hi += pad;
  const X = i => L + (i + .5) * (W0 - L - Rm) / pts.length, Y = v => T + (hi - v) / (hi - lo) * (H0 - T - B), bw = Math.max(3, (W0 - L - Rm) / pts.length * .62);
  const ticks = [hi - pad * .5, (hi + lo) / 2, lo + pad * .5].map(v => `<text x="${L - 4}" y="${Y(v) + 3}" class="fl" text-anchor="end">${num(v, Math.abs(v) >= 100 ? 0 : 1)}</text><line x1="${L}" x2="${W0 - Rm}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" stroke-dasharray="2 4"/>`).join("");
  const zero = lo < 0 && hi > 0 ? `<line x1="${L}" x2="${W0 - Rm}" y1="${Y(0)}" y2="${Y(0)}" stroke="#5b6680"/>` : "";
  const every = Math.ceil(pts.length / 7), lab = pts.map((p, i) => (i % every === (pts.length - 1) % every) ? `<text x="${X(i)}" y="${H0 - 8}" class="fl" text-anchor="middle">${esc(p.l)}</text>` : "").join("");
  const tip = p => `<title>${esc(p.l)}: ${num(p.v, d)}${unit.startsWith("%") ? "%" : ""}${p.f ? " (" + (p.fs || "IMF forecast") + ")" : p.part ? " (so far)" : ""}</title>`;
  let marks;
  if (type === "bar") marks = pts.map((p, i) => { const y0 = Y(Math.max(0, p.v)), h = Math.max(1, Math.abs(Y(p.v) - Y(0)));
    return `<rect x="${X(i) - bw / 2}" y="${p.v >= 0 ? y0 : Y(0)}" width="${bw}" height="${h}" rx="2" fill="${p.v >= 0 ? "var(--a1)" : "var(--dn)"}" opacity="${p.f || p.part ? .38 : .9}" ${p.f ? 'stroke="var(--a1)" stroke-dasharray="3 2"' : ""}>${tip(p)}</rect>`; }).join("");
  else { const real = pts.filter(p => !p.f), fc = pts.slice(Math.max(0, real.length - 1));
    marks = `<polyline fill="none" stroke="var(--a1)" stroke-width="2.4" stroke-linejoin="round" points="${real.map((p) => X(pts.indexOf(p)) + "," + Y(p.v)).join(" ")}" style="filter:drop-shadow(0 0 4px var(--a1))"/>` +
      (fc.length > 1 && pts.some(p => p.f) ? `<polyline fill="none" stroke="var(--a1)" stroke-width="2" stroke-dasharray="5 4" opacity=".7" points="${fc.map(p => X(pts.indexOf(p)) + "," + Y(p.v)).join(" ")}"/>` : "") +
      pts.map((p, i) => `<circle cx="${X(i)}" cy="${Y(p.v)}" r="${i === pts.length - 1 ? 4 : 2.6}" fill="${p.f ? "var(--bg)" : "var(--a1)"}" stroke="var(--a1)" stroke-width="1.5">${tip(p)}</circle>`).join(""); }
  const lp = pts[pts.length - 1];
  return `<svg viewBox="0 0 ${W0} ${H0}" class="fchart eco" role="img" aria-label="${esc(label)}">${ticks}${zero}${marks}<text x="${X(pts.length - 1) - 7}" y="${Y(lp.v) - 9}" text-anchor="end" class="fv">${num(lp.v, d)}</text>${lab}</svg>`;
}
const ecoLast = (C, key) => { const s = ecoSeries(C, key); return s.length ? {k: s[s.length - 1][0], v: s[s.length - 1][1], s} : null; };
const perL = k => !k ? "" : k.includes("Q") ? k.slice(5) + " " + k.slice(0, 4) : MON3[+k.slice(5, 7) - 1] + " " + k.slice(0, 4);
function ecoAnalysis(c, C) {
  const I = ECO_CTRY[c], g = ecoLast(C, "gdp"), p = ecoLast(C, "cpi"), r = ecoLast(C, "rate"), u = ecoLast(C, "unemp"), x = ecoLast(C, "exp"), f = ecoLast(C, "fx");
  const A = k => Object.fromEntries(C.a[k] || []), wg = A("NGDP_RPCH"), trend = wg[String(yNow() + 5)] ?? wg[String(yNow() + 4)];
  const out = [], sc = [];
  const avg = a => a.reduce((s, v) => s + v, 0) / a.length;
  let phase = null;
  if (g) {
    const prev4 = avg(g.s.slice(-5, -1).map(v => v[1])), dir = g.v - prev4 > .3 ? 1 : g.v - prev4 < -.3 ? -1 : 0, abv = trend != null ? g.v >= trend : null;
    phase = abv == null ? null : abv && dir >= 0 ? "exp" : abv ? "peak" : dir < 0 ? "con" : "rec";
    out.push(W(`<b>Growth:</b> real GDP grew <b>${num(g.v, 1)}%</b> in ${perL(g.k)} — ${dir > 0 ? "faster than" : dir < 0 ? "slower than" : "close to"} the past year's average (${num(prev4, 1)}%)${trend != null ? `, and ${abv ? "above" : "below"} the IMF's long-run trend of about ${num(trend, 1)}%` : ""}.`,
      `<b>বৃদ্ধি:</b> ${perL(g.k)}-এ প্রকৃত GDP বেড়েছে <b>${num(g.v, 1)}%</b> — গত এক বছরের গড়ের (${num(prev4, 1)}%) ${dir > 0 ? "চেয়ে দ্রুত" : dir < 0 ? "চেয়ে ধীরে" : "কাছাকাছি"}${trend != null ? `, এবং IMF-এর দীর্ঘমেয়াদি প্রবণতা (~${num(trend, 1)}%)-র ${abv ? "উপরে" : "নিচে"}` : ""}।`));
    if (trend != null) sc.push([30, Math.max(0, Math.min(100, 50 + (g.v - trend) * 15 + dir * 10))]);
  }
  if (p) {
    const p3 = p.s.slice(-4, -1).map(v => v[1]), dir = p.v - avg(p3) > .2 ? 1 : p.v - avg(p3) < -.2 ? -1 : 0, gap = p.v - I.tgt;
    out.push(W(`<b>Inflation:</b> ${num(p.v, 2)}% in ${perL(p.k)} (${I.tgtTxt.en}) — ${gap > 1 ? "above target" : gap < -1 ? "below target" : "near target"}, and ${dir > 0 ? "rising" : dir < 0 ? "easing" : "steady"} over the last 3 months.`,
      `<b>মুদ্রাস্ফীতি:</b> ${perL(p.k)}-এ ${num(p.v, 2)}% (${I.tgtTxt.bn}) — ${gap > 1 ? "লক্ষ্যের উপরে" : gap < -1 ? "লক্ষ্যের নিচে" : "লক্ষ্যের কাছে"}, এবং গত ৩ মাসে ${dir > 0 ? "বাড়ছে" : dir < 0 ? "কমছে" : "স্থির"}।`));
    sc.push([20, Math.max(0, 100 - Math.abs(gap) * 22 - (gap > 0 && dir > 0 ? 10 : 0))]);
  }
  if (r && p) {
    const real = r.v - p.v;
    out.push(W(`<b>Policy:</b> ${I.bank} rate ${num(r.v, 2)}%, so the real rate is about <b>${num(real, 2)}%</b> — ${real > 1.5 ? "tight (slows borrowing and spending)" : real >= 0 ? "roughly neutral" : "loose (cheap money supports activity but can feed prices)"}.`,
      `<b>নীতি:</b> ${I.bank} রেট ${num(r.v, 2)}%, তাই প্রকৃত রেট প্রায় <b>${num(real, 2)}%</b> — ${real > 1.5 ? "কড়া (ঋণ ও খরচ কমায়)" : real >= 0 ? "মোটামুটি নিরপেক্ষ" : "শিথিল (সস্তা টাকা কাজকর্মে সাহায্য করে, তবে দাম বাড়াতে পারে)"}।`));
  }
  if (u && u.s.length > 13) {
    const d = u.v - u.s[u.s.length - 13][1];
    out.push(W(`<b>Jobs:</b> unemployment ${num(u.v, 1)}% (${perL(u.k)}), ${d > .2 ? "up" : d < -.2 ? "down" : "little changed"} from a year ago.`, `<b>চাকরি:</b> বেকারত্ব ${num(u.v, 1)}% (${perL(u.k)}), এক বছর আগের তুলনায় ${d > .2 ? "বেড়েছে" : d < -.2 ? "কমেছে" : "প্রায় একই"}।`));
    sc.push([15, Math.max(0, Math.min(100, 60 - d * 60))]);
  }
  if (x) {
    const m3 = avg(x.s.slice(-3).map(v => v[1]));
    out.push(W(`<b>Trade:</b> goods exports ${m3 >= 0 ? "up" : "down"} ${num(Math.abs(m3), 1)}% a year on average over the last 3 months (to ${perL(x.k)}, in US$).`, `<b>বাণিজ্য:</b> গত ৩ মাসে (${perL(x.k)} পর্যন্ত, ডলারে) পণ্য রপ্তানি গড়ে বছরে ${num(Math.abs(m3), 1)}% ${m3 >= 0 ? "বেড়েছে" : "কমেছে"}।`));
    sc.push([15, Math.max(0, Math.min(100, 50 + m3 * 2.5))]);
  }
  if (f && f.s.length > 13) {
    const ch = (f.v / f.s[f.s.length - 13][1] - 1) * 100;
    out.push(c === "US" ? W(`<b>Dollar:</b> the broad dollar index is ${ch >= 0 ? "up" : "down"} ${num(Math.abs(ch), 1)}% in a year.`, `<b>ডলার:</b> ব্রড ডলার ইনডেক্স এক বছরে ${num(Math.abs(ch), 1)}% ${ch >= 0 ? "বেড়েছে" : "কমেছে"}।`)
      : W(`<b>Currency:</b> ${num(f.v, 2)} ${I.cur} — the ${c === "IN" ? "rupee" : c === "CN" ? "yuan" : "yen"} has ${ch > 0 ? "weakened" : "strengthened"} ${num(Math.abs(ch), 1)}% against the dollar in a year.`, `<b>মুদ্রা:</b> ${num(f.v, 2)} ${I.cur} — এক বছরে ডলারের বিপরীতে ${c === "IN" ? "রুপি" : c === "CN" ? "ইউয়ান" : "ইয়েন"} ${num(Math.abs(ch), 1)}% ${ch > 0 ? "দুর্বল" : "শক্তিশালী"} হয়েছে।`));
  }
  const fb = A("GGXCNL_NGDP")[String(yNow())];
  if (fb != null) sc.push([10, Math.max(0, Math.min(100, 60 + (fb + 3) * 8))]);
  const ng = wg[String(yNow() + 1)], tg = wg[String(yNow())];
  if (ng != null && tg != null) out.push(W(`<b>Outlook (IMF):</b> growth ${num(tg, 1)}% this year and ${num(ng, 1)}% next year — ${ng > tg + .2 ? "expected to pick up" : ng < tg - .2 ? "expected to slow" : "expected to stay steady"}.`, `<b>পূর্বাভাস (IMF):</b> এ বছর বৃদ্ধি ${num(tg, 1)}% ও পরের বছর ${num(ng, 1)}% — ${ng > tg + .2 ? "গতি বাড়ার আশা" : ng < tg - .2 ? "ধীর হওয়ার আশা" : "স্থির থাকার আশা"}।`));
  const wsum = sc.reduce((s, x) => s + x[0], 0), score = wsum ? Math.round(sc.reduce((s, x) => s + x[0] * x[1], 0) / wsum) : null;
  return {out, score, phase};
}
const PHASES = {exp: {en: "Expansion", bn: "সম্প্রসারণ", c: "up", t: {en: "growing above trend and holding up", bn: "প্রবণতার উপরে বাড়ছে ও টিকে আছে"}},
  peak: {en: "Slowing from a high", bn: "উঁচু থেকে ধীর হচ্ছে", c: "warn", t: {en: "still above trend but losing speed", bn: "এখনও প্রবণতার উপরে, তবে গতি কমছে"}},
  con: {en: "Slowdown", bn: "মন্দাভাব", c: "dn", t: {en: "below trend and weakening", bn: "প্রবণতার নিচে ও দুর্বল হচ্ছে"}},
  rec: {en: "Recovery", bn: "পুনরুদ্ধার", c: "up", t: {en: "below trend but improving", bn: "প্রবণতার নিচে, তবে উন্নতি হচ্ছে"}}};

const FRED_ID = {US: {cpi: "CPIAUCSL", core: "CPILFESL", unemp: "UNRATE", y10: "GS10", ip: "INDPRO", fx: "TWEXBGSMTH", exp: "XTEXVA01USM667S"},
  JP: {unemp: "LRUN64TTJPM156S", y10: "IRLTLT01JPM156N", fx: "EXJPUS", exp: "XTEXVA01JPM667S"}, IN: {fx: "EXINUS", exp: "XTEXVA01INM667S"}, CN: {fx: "EXCHUS", exp: "XTEXVA01CNM667S"}};
const OFFICIAL = {
  IN: {gdp: "https://www.mospi.gov.in/", cpi: "https://cpi.mospi.gov.in/", rate: "https://www.rbi.org.in/", fx: "https://www.fbil.org.in/", exp: "https://www.commerce.gov.in/trade-statistics/"},
  US: {gdp: "https://www.bea.gov/data/gdp/gross-domestic-product", cpi: "https://www.bls.gov/cpi/", core: "https://www.bls.gov/cpi/", unemp: "https://www.bls.gov/cps/", rate: "https://www.federalreserve.gov/monetarypolicy/openmarket.htm",
    y10: "https://home.treasury.gov/resource-center/data-chart-center/interest-rates", ip: "https://www.federalreserve.gov/releases/g17/current/", fx: "https://www.federalreserve.gov/releases/h10/current/", exp: "https://www.census.gov/foreign-trade/"},
  CN: {gdp: "https://www.stats.gov.cn/english/", cpi: "https://www.stats.gov.cn/english/", rate: "https://www.pbc.gov.cn/en/3688006/index.html", fx: "https://www.chinamoney.com.cn/english/", exp: "http://english.customs.gov.cn/"},
  JP: {gdp: "https://www.esri.cao.go.jp/en/sna/menu.html", cpi: "https://www.stat.go.jp/english/data/cpi/", unemp: "https://www.stat.go.jp/english/data/roudou/", rate: "https://www.boj.or.jp/en/mopo/mpmdeci/index.htm",
    y10: "https://www.mof.go.jp/english/policy/jgbs/reference/interest_rate/", fx: "https://www.federalreserve.gov/releases/h10/current/", exp: "https://www.customs.go.jp/toukei/info/index_e.htm"}};
const ECO_ISO = {IN: "IND", US: "USA", CN: "CHN", JP: "JPN"};
const TE_SLUG = {IN: "india", US: "united-states", CN: "china", JP: "japan"};
const TE_PAGE = {gdp: "gdp-growth-annual", cpi: "inflation-cpi", core: "core-inflation-rate", rate: "interest-rate", unemp: "unemployment-rate", ip: "industrial-production",
  exp: "exports", fx: "currency", y10: "government-bond-yield", pmi: "manufacturing-pmi"};
function ecoLinks(c, key) {  // [[label, url]] — Trading Economics first, then the dataset used for older history, then the official publisher
  if (key === "real") return [["Trading Economics", `https://tradingeconomics.com/${TE_SLUG[c]}/interest-rate`], ["TE inflation", `https://tradingeconomics.com/${TE_SLUG[c]}/inflation-cpi`]];
  const L = [["Trading Economics", `https://tradingeconomics.com/${TE_SLUG[c]}/${TE_PAGE[key]}`]], f = (FRED_ID[c] || {})[key];
  if (f) L.push(["FRED " + f, "https://fred.stlouisfed.org/series/" + f]);
  else if (key === "cpi") L.push(["IMF CPI", "https://data.imf.org/en/datasets/IMF.STA:CPI"]);
  else if (key === "rate") L.push(["BIS policy rates", "https://data.bis.org/topics/CBPOL"]);
  else if (key === "gdp") L.push(["OECD G20 GDP", "https://data-explorer.oecd.org/vis?df[ds]=dsDisseminateFinalDMZ&df[id]=DSD_NAMAIN1%40DF_QNA_EXPENDITURE_GROWTH_G20&df[ag]=OECD.SDD.NAD"]);
  const o = (OFFICIAL[c] || {})[key]; if (o) L.push([Ws("Official", "অফিসিয়াল"), o]);
  return L;
}
function ecoFresh(k, freq) {  // how old the latest period is
  if (!k) return "";
  const now = new Date(), y = +k.slice(0, 4), m = k.includes("Q") ? (+k.slice(-1)) * 3 : +k.slice(5, 7);
  const age = (now.getFullYear() - y) * 12 + now.getMonth() + 1 - m, lim = freq === "q" ? 7 : 4;
  return age > lim ? ` <span class="stale">⚠ ${Ws("older data", "পুরোনো ডেটা")} (${age} ${Ws("months", "মাস")})</span>` : ` <span class="fresh">✓ ${Ws("current", "সাম্প্রতিক")}</span>`;
}

/* ---------------- overall economy composite + compare ---------------- */
ECO.view = "country"; ECO.cm = "lvl"; ECO.span = "5"; ECO.sel = ["IN", "US", "CN", "JP"];
const ECO_COL = {IN: "#00f0ff", US: "#ff4dd8", CN: "#ffd166", JP: "#2dffa2"};
const COMP_PARTS = [  // key, weight (from the study guide's scorecard), how a reading becomes "better for the economy"
  ["gdp", 30, {en: "GDP growth", bn: "GDP বৃদ্ধি"}, (v) => v], ["cpi", 20, {en: "inflation near target", bn: "লক্ষ্যের কাছে মুদ্রাস্ফীতি"}, (v, t) => -Math.abs(v - t)],
  ["unemp", 15, {en: "low unemployment", bn: "কম বেকারত্ব"}, v => -v], ["exp", 15, {en: "export growth", bn: "রপ্তানি বৃদ্ধি"}, v => v],
  ["ip", 10, {en: "industrial production", bn: "শিল্প উৎপাদন"}, v => v], ["pmi", 10, {en: "PMI", bn: "PMI"}, v => v - 50]];
const CM = {lvl: {en: "Level (100 = average)", bn: "স্তর (১০০ = গড়)"}, mom: {en: "MoM change", bn: "মাসিক পরিবর্তন (MoM)"}, qoq: {en: "QoQ change", bn: "ত্রৈমাসিক পরিবর্তন (QoQ)"}, yoy: {en: "YoY change", bn: "বার্ষিক পরিবর্তন (YoY)"}};
const SPANS = {"3": {en: "3 years", bn: "৩ বছর"}, "5": {en: "5 years", bn: "৫ বছর"}, all: {en: "Since 2016", bn: "২০১৬ থেকে"}};
const _cache = {};
function ecoComposite(c) {
  const key = c + (D.eco && D.eco.updated); if (_cache[key]) return _cache[key];
  const C = D.eco.countries[c], tgt = ECO_CTRY[c].tgt, z = [], used = [];
  for (const [k, w, name, tf] of COMP_PARTS) {
    let raw = ecoSeries(C, k); if (!raw.length) continue;
    if (k === "gdp") raw = raw.flatMap(([p, v]) => { const y = p.slice(0, 4), q = +p.slice(-1); return [1, 2, 3].map(i => [`${y}-${String((q - 1) * 3 + i).padStart(2, "0")}`, v]); });
    const m = new Map(raw.filter(([p]) => p >= "2016").map(([p, v]) => [p, tf(v, tgt)]));
    if (m.size < 24) continue;  // too little history to judge what is normal
    const vs = [...m].filter(([p]) => p < "2020" || p > "2021-12").map(x => x[1]), mu = vs.reduce((s, x) => s + x, 0) / vs.length, sd = Math.sqrt(vs.reduce((s, x) => s + (x - mu) ** 2, 0) / vs.length) || 1;
    z.push({w, m: new Map([...m].map(([p, v]) => [p, Math.max(-3, Math.min(3, (v - mu) / sd))])), last: [...m.keys()].pop()}); used.push(name);
  }
  const months = [...new Set(z.flatMap(x => [...x.m.keys()]))].sort(), out = [];
  for (const p of months) {
    let sw = 0, s = 0;
    for (const x of z) { let v = x.m.get(p); if (v == null && p > x.last && p <= _ym(x.last, 3)) v = x.m.get(x.last);  // carry the latest reading up to 3 months
      if (v != null) { sw += x.w; s += x.w * v; } }
    if (sw >= 40) out.push([p, +(100 + 10 * s / sw).toFixed(2)]);
  }
  const sm = out.map(([p], i) => { const w = out.slice(Math.max(0, i - 2), i + 1); return [p, +(w.reduce((s, x) => s + x[1], 0) / w.length).toFixed(2)]; });  // 3-month average to show the trend, not the noise
  return (_cache[key] = {pts: sm, used});
}
function _ym(k, n) { const y = +k.slice(0, 4), m = +k.slice(5, 7) - 1 + n; return `${y + Math.floor(m / 12)}-${String(((m % 12) + 12) % 12 + 1).padStart(2, "0")}`; }
function compView(pts, mode, span) {  // -> [{k, l, v}]
  let a = pts;
  if (mode === "qoq") { const g = new Map(); for (const [p, v] of a) { const q = p.slice(0, 4) + "-Q" + (Math.floor((+p.slice(5, 7) - 1) / 3) + 1); (g.get(q) || g.set(q, []).get(q)).push(v); }
    const qs = [...g].map(([q, v]) => [q, v.reduce((s, x) => s + x, 0) / v.length]); a = qs.slice(1).map(([q, v], i) => [q, +(v - qs[i][1]).toFixed(2)]); }
  else if (mode === "mom") a = a.slice(1).map(([p, v], i) => [p, +(v - a[i][1]).toFixed(2)]);
  else if (mode === "yoy") { const d = new Map(a); a = a.filter(([p]) => d.has(_ym(p, -12))).map(([p, v]) => [p, +(v - d.get(_ym(p, -12))).toFixed(2)]); }
  const from = span === "all" ? "2016" : String(yNow() - +span) + "-" + String(new Date().getMonth() + 1).padStart(2, "0");
  return a.filter(([p]) => p >= from).map(([k, v]) => ({k, v, l: k.includes("Q") ? k.slice(5) + " " + k.slice(2, 4) : MON3[+k.slice(5, 7) - 1] + " " + k.slice(2, 4)}));
}
function multiChart(series, unitTxt, zeroLine) {
  const keys = [...new Set(series.flatMap(s => s.pts.map(p => p.k)))].sort();
  if (keys.length < 2) return `<div class="empty">${Ws("Not enough data.", "যথেষ্ট ডেটা নেই।")}</div>`;
  const W0 = 360, H0 = 210, L = 34, Rm = 10, T = 14, B = 26, all = series.flatMap(s => s.pts.map(p => p.v));
  let lo = Math.min(...all, zeroLine ?? Infinity), hi = Math.max(...all, zeroLine ?? -Infinity); const pad = (hi - lo) * .08 || 1; lo -= pad; hi += pad;
  const X = i => L + i * (W0 - L - Rm) / (keys.length - 1), Y = v => T + (hi - v) / (hi - lo) * (H0 - T - B), ix = new Map(keys.map((k, i) => [k, i]));
  const ticks = [hi - pad, (hi + lo) / 2, lo + pad].map(v => `<text x="${L - 4}" y="${Y(v) + 3}" class="fl" text-anchor="end">${num(v, 1)}</text><line x1="${L}" x2="${W0 - Rm}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" stroke-dasharray="2 4"/>`).join("");
  const ref = zeroLine != null ? `<line x1="${L}" x2="${W0 - Rm}" y1="${Y(zeroLine)}" y2="${Y(zeroLine)}" stroke="#5b6680"/>` : "";
  const lmap = new Map(series.flatMap(s => s.pts.map(p => [p.k, p.l]))), every = Math.ceil(keys.length / 6), lab = keys.map((k, i) => i % every === (keys.length - 1) % every ? `<text x="${X(i)}" y="${H0 - 8}" class="fl" text-anchor="middle">${esc(lmap.get(k) || k)}</text>` : "").join("");
  const lines = series.map(s => `<polyline fill="none" stroke="${s.col}" stroke-width="2.2" stroke-linejoin="round" points="${s.pts.map(p => X(ix.get(p.k)) + "," + Y(p.v)).join(" ")}" style="filter:drop-shadow(0 0 3px ${s.col})"/>` +
    s.pts.map(p => `<circle cx="${X(ix.get(p.k))}" cy="${Y(p.v)}" r="5" fill="transparent"><title>${esc(s.name)} · ${esc(p.l)}: ${num(p.v, 2)}</title></circle>`).join("") +
    (s.pts.length ? `<circle cx="${X(ix.get(s.pts[s.pts.length - 1].k))}" cy="${Y(s.pts[s.pts.length - 1].v)}" r="3.5" fill="${s.col}"/>` : "")).join("");
  return `<svg viewBox="0 0 ${W0} ${H0}" class="fchart eco multi" role="img" aria-label="${esc(unitTxt)}">${ticks}${ref}${lines}${lab}</svg>
  <div class="elegend">${series.map(s => `<span><i style="background:${s.col}"></i>${esc(s.name)} <b>${s.pts.length ? num(s.pts[s.pts.length - 1].v, 2) : "—"}</b> <small class="ev-t">${s.pts.length ? esc(s.pts[s.pts.length - 1].l) : ""}</small></span>`).join("")}</div>`;
}
function compControls() {
  return `<div class="erow etool"><label class="esel">${Ws("Show", "দেখুন")} <select id="ecoCm">${Object.entries(CM).map(([k, v]) => `<option value="${k}" ${ECO.cm === k ? "selected" : ""}>${ws(v)}</option>`).join("")}</select></label>
  <label class="esel">${Ws("Period", "সময়")} <select id="ecoSpan">${Object.entries(SPANS).map(([k, v]) => `<option value="${k}" ${ECO.span === k ? "selected" : ""}>${ws(v)}</option>`).join("")}</select></label></div>`;
}
const compHow = used => `<p class="ev-t" style="margin:6px 0 0">${W(`<b>How it's built:</b> each indicator is compared with its own normal level since 2016, then combined with your study guide's weights (GDP 30, inflation 20, jobs 15, exports 15, industry 10, PMI 10). Shown as a 3-month average. Above 100 = stronger than usual, below 100 = weaker. Uses: ${used.map(u => u.en).join(", ")}. Indicators with under 2 years of history are left out until enough data builds up. MacroLens's own study index, not an official figure.`,
  `<b>কীভাবে তৈরি:</b> প্রতিটি সূচককে ২০১৬ থেকে তার নিজের স্বাভাবিক স্তরের সাথে তুলনা করে, আপনার স্টাডি গাইডের ওজনে (GDP ৩০, মুদ্রাস্ফীতি ২০, চাকরি ১৫, রপ্তানি ১৫, শিল্প ১০, PMI ১০) মেলানো হয়েছে। ৩ মাসের গড় হিসেবে দেখানো। ১০০-র উপরে = স্বাভাবিকের চেয়ে শক্তিশালী, নিচে = দুর্বল। ব্যবহৃত: ${used.map(u => u.bn).join(", ")}। ২ বছরের কম ইতিহাস থাকা সূচক পর্যাপ্ত ডেটা না হওয়া পর্যন্ত বাদ। এটি MacroLens-এর নিজস্ব পড়ার সূচক, সরকারি নয়।`)}</p>`;
function overallCard(c) {
  const cp = ecoComposite(c), pts = compView(cp.pts, ECO.cm, ECO.span), I = ECO_CTRY[c];
  return `<div class="card"><div class="sh">🌡 ${Ws("Overall economy index", "সামগ্রিক অর্থনীতি সূচক")} — ${I.f} ${ws(I)} <small class="ev-t">${ws(CM[ECO.cm])}</small></div>${compControls()}
  ${multiChart([{name: ws(I), col: ECO_COL[c], pts}], "overall", ECO.cm === "lvl" ? 100 : 0)}${compHow(cp.used)}</div>`;
}
function compareView() {
  const sel = ECO.sel.length ? ECO.sel : ["IN"];
  const series = sel.map(c => ({name: ECO_CTRY[c].f + " " + ws(ECO_CTRY[c]), col: ECO_COL[c], pts: compView(ecoComposite(c).pts, ECO.cm, ECO.span)}));
  const rank = sel.map(c => { const p = ecoComposite(c).pts; return [c, p.length ? p[p.length - 1][1] : null, p.length > 12 ? p[p.length - 1][1] - p[p.length - 13][1] : null]; }).sort((a, b) => (b[1] ?? -1e9) - (a[1] ?? -1e9));
  return `<div class="card"><div class="sh">⚖️ ${Ws("Compare overall economy", "সামগ্রিক অর্থনীতি তুলনা")}</div>
  <div class="chips">${Object.entries(ECO_CTRY).map(([k, x]) => `<button class="chip" aria-pressed="${ECO.sel.includes(k)}" data-eco-sel="${k}"><i class="dot" style="background:${ECO_COL[k]}"></i>${x.f} ${ws(x)}</button>`).join("")}</div>
  ${compControls()}${multiChart(series, "compare", ECO.cm === "lvl" ? 100 : 0)}
  <table class="hist" style="margin-top:10px"><thead><tr><th>#</th><th></th><th>${Ws("Index now", "এখন সূচক")}</th><th>${Ws("vs a year ago", "এক বছর আগের তুলনায়")}</th><th>${Ws("Reading", "মানে")}</th></tr></thead><tbody>${rank.map(([c, v, d], i) => `<tr><td>${i + 1}</td><td>${ECO_CTRY[c].f} ${ws(ECO_CTRY[c])}</td><td><b>${v == null ? "—" : num(v, 1)}</b></td><td class="${d > 0 ? "up" : d < 0 ? "dn" : ""}">${d == null ? "—" : (d > 0 ? "+" : "") + num(d, 1)}</td><td>${v == null ? "—" : v >= 103 ? Ws("strong", "শক্তিশালী") : v >= 100 ? Ws("above normal", "স্বাভাবিকের উপরে") : v >= 97 ? Ws("below normal", "স্বাভাবিকের নিচে") : Ws("weak", "দুর্বল")}${d == null ? "" : d > .5 ? Ws(", improving", ", উন্নতি হচ্ছে") : d < -.5 ? Ws(", weakening", ", দুর্বল হচ্ছে") : Ws(", steady", ", স্থির")}</td></tr>`).join("")}</tbody></table>
  ${compHow(ecoComposite(sel[0]).used)}<p class="ev-t">${Ws("Each country is measured against its own history, so the lines show who is doing better or worse than their usual — not who is bigger.", "প্রতিটি দেশকে তার নিজের ইতিহাসের সাথে মাপা হয়, তাই লাইনগুলো দেখায় কে নিজের স্বাভাবিকের চেয়ে ভালো বা খারাপ করছে — কে বড় তা নয়।")}</p></div>`;
}

/* ---------------- India trade, current account, reserves ---------------- */
const TRD = {per: "m"};
const TPER = {m: {en: "Monthly — MoM", bn: "মাসিক — MoM"}, q: {en: "Quarterly — QoQ", bn: "ত্রৈমাসিক — QoQ"}, y: {en: "Yearly (FY) — YoY", bn: "বার্ষিক (FY) — YoY"}};
const QM = ["Jan–Mar", "Apr–Jun", "Jul–Sep", "Oct–Dec"];
const fyOf = p => { const y = +p.slice(0, 4), m = p.includes("Q") ? (+p.slice(-1)) * 3 : +p.slice(5, 7); return m >= 4 ? y + 1 : y; };  // FY ends in March
const qOfM = p => p.slice(0, 4) + "-Q" + (Math.floor((+p.slice(5, 7) - 1) / 3) + 1);
const tLab = (k, per) => per === "y" ? `FY${String(k).slice(2)}` : k.includes("Q") ? QM[+k.slice(-1) - 1] + " " + k.slice(2, 4) : MON3[+k.slice(5, 7) - 1] + " " + k.slice(2, 4);
function tAgg(raw, per, kind) {  // kind: flow (sum) | stock (last) ; raw [[YYYY-MM or YYYY-Qn, v]]
  if (!raw || !raw.length) return [];
  const isQ = raw[0][0].includes("Q");
  if (per === "m" && !isQ) return raw.map(([k, v]) => ({k, v, l: tLab(k, "m")}));
  const g = new Map();
  for (const [p, v] of raw) { const k = per === "y" ? String(fyOf(p)) : isQ ? p : qOfM(p); (g.get(k) || g.set(k, []).get(k)).push(v); }
  const need = per === "y" ? (isQ ? 4 : 12) : (isQ ? 1 : 3);
  return [...g].map(([k, a]) => ({k, v: +(kind === "stock" ? a[a.length - 1] : a.reduce((s, x) => s + x, 0)).toFixed(2), l: tLab(k, per === "m" ? "q" : per), part: a.length < need}));
}
const pctCh = (a, b) => b ? (a - b) / Math.abs(b) * 100 : null;
const yoyBack = per => per === "m" ? 12 : per === "q" ? 4 : 1;
const DS = v => v == null ? "" : v < 0 ? `<span class="fst dn-b">${Ws("DEFICIT", "ঘাটতি")}</span>` : `<span class="fst back">${Ws("SURPLUS", "উদ্বৃত্ত")}</span>`;
const bn$ = v => v == null ? "—" : (v < 0 ? "−" : "") + "$" + num(Math.abs(v), Math.abs(v) >= 100 ? 1 : 2) + "B";
const chTxt = (v, lbl) => v == null ? "" : `<span class="${v > 0 ? "up" : v < 0 ? "dn" : "mut"}">${v > 0 ? "▲" : v < 0 ? "▼" : "•"} ${num(Math.abs(v), 1)}% ${lbl}</span>`;
function tradeView() {
  const T = D.trade;
  if (!T) return `<div class="empty">${Ws("Trade data is loading for the first time…", "প্রথমবার বাণিজ্য ডেটা লোড হচ্ছে…")}</div>`;
  const per = TRD.per, P = {m: Ws("MoM", "MoM"), q: Ws("QoQ", "QoQ"), y: Ws("YoY", "YoY")}[per];
  const full = a => a.filter(x => !x.part);
  const ex = full(tAgg(T.m.exp, per, "flow")), im = full(tAgg(T.m.imp, per, "flow")), bl = full(tAgg(T.m.bal, per, "flow"));
  const ca = full(tAgg(T.q.ca, per === "m" ? "q" : per, "flow")), rs = tAgg(T.m.res, per, "stock");
  const last = a => a[a.length - 1], prevP = a => a[a.length - 2], ago = (a, n) => a[a.length - 1 - n];
  const card = (title, a, kind, link, extra = "") => { const l = last(a); if (!l) return "";
    const pp = prevP(a), yy = ago(a, yoyBack(per === "m" && a === ca ? "q" : per)), isBal = kind === "bal";
    return `<a class="ekpi tk" href="${link}" target="_blank" rel="noopener"><small>${title} ↗</small><b>${bn$(l.v)}</b>${isBal ? DS(l.v) : ""}<span class="mut">${l.l}${l.part ? " · " + Ws("so far", "এখন পর্যন্ত") : ""}</span>
      ${isBal ? (pp ? `<span>${Ws("previous", "আগের")} ${bn$(pp.v)}${yy && per !== "y" ? " · " + Ws("a year ago", "এক বছর আগে") + " " + bn$(yy.v) : ""}</span>` : "")
        : `${pp ? chTxt(pctCh(l.v, pp.v), per === "y" ? "YoY" : per === "q" || a === ca ? "QoQ" : "MoM") : ""}${yy && per !== "y" ? " " + chTxt(pctCh(l.v, yy.v), "YoY") : ""}`}${extra}</a>`; };
  const TE = p => `https://tradingeconomics.com/india/${p}`;
  const w = T.w.res || [], wl = w[w.length - 1], wp = w[w.length - 2];
  const imp12 = (T.m.imp || []).slice(-12).reduce((s, x) => s + x[1], 0) / 12, cover = wl && imp12 ? wl[1] / imp12 : null;
  const span = per === "m" ? 24 : per === "q" ? 12 : 11, cut = a => a.slice(-span).map(x => x.k.includes("Q") ? {...x, l: x.k.slice(5) + " " + x.k.slice(2, 4)} : x);
  const growth = (a) => a.slice(1).map((x, i) => ({...x, v: +pctCh(x.v, a[i].v).toFixed(2)}));
  const fisc = D.eco && Object.fromEntries(D.eco.countries.IN.a.GGXCNL_NGDP || []), fy = fisc && fisc[String(yNow())];
  const gs = T.q.gs || [], gsl = gs[gs.length - 1];
  const bdList = (b, ttl, link) => !b || !b.rows ? "" : `<div class="card"><div class="sh">${ttl} <small class="ev-t">${b.year} · ${Ws("total", "মোট")} ${bn$(b.total)}</small></div>
    ${b.rows.map(([n, v]) => `<div class="bdrow"><div class="bdn">${esc(n)}</div><div class="bdb"><i style="width:${Math.max(2, v / b.rows[0][1] * 100)}%"></i></div><div class="bdv">${bn$(v)} <small class="ev-t">${num(v / b.total * 100, 1)}%</small></div></div>`).join("")}
    <div class="upd">${Ws("Yearly figures (calendar year)", "বার্ষিক হিসাব (ক্যালেন্ডার বছর)")} · ${ext(TE(link), "Trading Economics")}</div></div>`;
  const status = [
    [Ws("Trade balance (goods)", "বাণিজ্য ব্যালান্স (পণ্য)"), last(tAgg(T.m.bal, "m", "flow")), TE("balance-of-trade")],
    [Ws("Goods & services balance", "পণ্য ও সেবা ব্যালান্স"), gsl && {v: gsl[1], l: tLab(gsl[0], "q")}, "https://data.imf.org/en/datasets/IMF.STA:BOP"],
    [Ws("Current account", "কারেন্ট অ্যাকাউন্ট"), last(tAgg(T.q.ca, "q", "flow")), TE("current-account")],
    [Ws("Govt. budget (fiscal) balance", "সরকারি বাজেট (রাজকোষ) ব্যালান্স"), fy != null && {v: fy, l: yNow() + " · % GDP · IMF", pct: 1}, `https://www.imf.org/external/datamapper/GGXCNL_NGDP@WEO/IND`]];
  return `<div class="card esum"><div class="sh">🇮🇳 ${Ws("Surplus or deficit — at a glance", "উদ্বৃত্ত না ঘাটতি — এক নজরে")}</div>
  <table class="hist"><tbody>${status.filter(x => x[1]).map(([n, x, u]) => `<tr><td><a class="tlink" href="${u}" target="_blank" rel="noopener">${n} ↗</a></td><td><b>${x.pct ? num(x.v, 1) + "%" : bn$(x.v)}</b> <small class="ev-t">${esc(x.l)}</small></td><td>${DS(x.v)}</td></tr>`).join("")}
  ${wl ? `<tr><td><a class="tlink" href="${TE("foreign-exchange-reserves")}" target="_blank" rel="noopener">${Ws("Forex reserves", "বৈদেশিক মুদ্রার রিজার্ভ")} ↗</a></td><td><b>${bn$(wl[1])}</b> <small class="ev-t">${Ws("week to", "সপ্তাহ")} ${fmtT(wl[0] + "T06:00:00Z", {day: "numeric", month: "short"})}</small></td><td>${wp ? `<span class="fst ${wl[1] >= wp[1] ? "back" : "dn-b"}">${wl[1] >= wp[1] ? Ws("RISING", "বাড়ছে") : Ws("FALLING", "কমছে")} ${bn$(wl[1] - wp[1])}</span>` : ""}</td></tr>` : ""}</tbody></table>
  <p class="ev-t" style="margin:6px 0 0">${Ws("“Trade balance” is the country's goods trade (exports − imports), not the government's own account. The government's own account is the budget (fiscal) balance.", "“বাণিজ্য ব্যালান্স” হলো দেশের পণ্য বাণিজ্য (রপ্তানি − আমদানি), সরকারের নিজের হিসাব নয়। সরকারের নিজের হিসাব হলো বাজেট (রাজকোষ) ব্যালান্স।")}</p></div>
  <div class="erow etool"><div class="sh" style="margin:0">📦 ${Ws("Trade & balance of payments", "বাণিজ্য ও লেনদেন ভারসাম্য")}</div><label class="esel">${Ws("View", "দেখুন")} <select id="trdP">${Object.entries(TPER).map(([k, v]) => `<option value="${k}" ${per === k ? "selected" : ""}>${ws(v)}</option>`).join("")}</select></label></div>
  <div class="ekpis">${card(Ws("Exports", "রপ্তানি"), ex, "flow", TE("exports"))}${card(Ws("Imports", "আমদানি"), im, "flow", TE("imports"))}${card(Ws("Trade balance", "বাণিজ্য ব্যালান্স"), bl, "bal", TE("balance-of-trade"))}${card(Ws("Current account", "কারেন্ট অ্যাকাউন্ট"), ca, "bal", TE("current-account"))}
  ${wl ? `<a class="ekpi tk" href="${TE("foreign-exchange-reserves")}" target="_blank" rel="noopener"><small>${Ws("Forex reserves", "রিজার্ভ")} ↗</small><b>${bn$(wl[1])}</b><span class="mut">${fmtT(wl[0] + "T06:00:00Z", {day: "numeric", month: "short", year: "numeric"})}</span>${(() => { const a = rs, l = last(a), pp = prevP(a), yy = ago(a, yoyBack(per)); return (pp ? chTxt(pctCh(l.v, pp.v), per === "y" ? "YoY" : per === "q" ? "QoQ" : "MoM") : "") + (yy && per !== "y" ? " " + chTxt(pctCh(l.v, yy.v), "YoY") : ""); })()}${cover ? `<span>${Ws("covers", "আমদানি কভার")} ${num(cover, 1)} ${Ws("months of imports", "মাস")}</span>` : ""}</a>` : ""}</div>
  <div class="egrid" style="margin-top:12px">
  <div class="card ecard"><div class="sh">${Ws("Exports vs imports", "রপ্তানি বনাম আমদানি")} <small class="ev-t">US$ bn</small></div>${multiChart([{name: Ws("Exports", "রপ্তানি"), col: "#2dffa2", pts: cut(ex)}, {name: Ws("Imports", "আমদানি"), col: "#ff4d6d", pts: cut(im)}], "exports vs imports")}<div class="evfy">${Ws("Verify", "যাচাই")}: ${ext(TE("exports"), "TE exports")} · ${ext(TE("imports"), "TE imports")} · ${ext("https://www.commerce.gov.in/trade-statistics/", Ws("Commerce Ministry", "বাণিজ্য মন্ত্রক"))}</div></div>
  <div class="card ecard"><div class="sh">${Ws("Trade balance", "বাণিজ্য ব্যালান্স")} <small class="ev-t">US$ bn · ${Ws("red = deficit", "লাল = ঘাটতি")}</small></div>${ecoChart(cut(bl), "bar", "US$ bn", "trade balance")}<div class="evfy">${ext(TE("balance-of-trade"), "Trading Economics")}</div></div>
  <div class="card ecard"><div class="sh">${Ws("Growth", "বৃদ্ধি")} — ${P} % <small class="ev-t">${Ws("exports & imports", "রপ্তানি ও আমদানি")}</small></div>${multiChart([{name: Ws("Exports", "রপ্তানি"), col: "#2dffa2", pts: cut(growth(ex))}, {name: Ws("Imports", "আমদানি"), col: "#ff4d6d", pts: cut(growth(im))}], "growth", 0)}</div>
  <div class="card ecard"><div class="sh">${Ws("Current account balance", "কারেন্ট অ্যাকাউন্ট ব্যালান্স")} <small class="ev-t">US$ bn · ${per === "y" ? "FY" : Ws("quarterly", "ত্রৈমাসিক")}</small></div>${ecoChart(cut(ca).slice(per === "y" ? -11 : -12), "bar", "US$ bn", "current account")}<div class="evfy">${esc(T.src.ca || "")} · ${ext(TE("current-account"), "Trading Economics")} · ${ext("https://www.rbi.org.in/", "RBI")}</div></div>
  <div class="card ecard"><div class="sh">${Ws("Forex reserves", "বৈদেশিক মুদ্রার রিজার্ভ")} <small class="ev-t">US$ bn · ${Ws("end of period", "সময়কালের শেষে")}</small></div>${ecoChart(cut(rs), "line", "US$ bn", "reserves", 1)}<div class="evfy">${esc(T.src.res || "")} · ${ext(TE("foreign-exchange-reserves"), "Trading Economics")} · ${ext("https://www.rbi.org.in/Scripts/WSSViewDetail.aspx?TYPE=Section&PARAM1=2", Ws("RBI weekly", "RBI সাপ্তাহিক"))}</div></div></div>
  <div class="egrid" style="margin-top:12px">${bdList(T.bd.exp_cat, "📤 " + Ws("What India exports", "ভারত কী রপ্তানি করে"), "exports-by-category")}${bdList(T.bd.exp_cty, "🌍 " + Ws("Where India exports to", "ভারত কোথায় রপ্তানি করে"), "exports-by-country")}${bdList(T.bd.imp_cat, "📥 " + Ws("What India imports", "ভারত কী আমদানি করে"), "imports-by-category")}${bdList(T.bd.imp_cty, "🚢 " + Ws("Where India imports from", "ভারত কোথা থেকে আমদানি করে"), "imports-by-country")}</div>
  <div class="note">${W("Monthly trade comes out mid-month (Commerce Ministry), the current account every quarter (RBI, about 2–3 months later), and forex reserves every Friday (RBI). Product and country lists are yearly. Values in US$ billions. Faded bars = period not finished.", "মাসিক বাণিজ্যের হিসাব মাসের মাঝামাঝি (বাণিজ্য মন্ত্রক), কারেন্ট অ্যাকাউন্ট প্রতি ত্রৈমাসিকে (RBI, প্রায় ২–৩ মাস পরে), আর রিজার্ভ প্রতি শুক্রবার (RBI) আসে। পণ্য ও দেশের তালিকা বার্ষিক। মান মার্কিন ডলারে (বিলিয়ন)।")}<br><small class="ev-t">${Ws("Updated", "আপডেট")} ${fmtT(T.updated, {day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true})}</small></div>`;
}

/* ---------------- India pulse ---------------- */
const PF = {  // how to show each unit
  "percent": v => num(v, 2) + "%", "points": v => num(v, 1), "Units": v => Math.round(v).toLocaleString("en-IN"),
  "USD Million": v => "$" + num(v / 1000, 2) + "B", "INR Tens of Million": v => (v < 0 ? "−" : "") + "₹" + num(Math.abs(v) / 1e5, 2) + " lakh cr", "INR Billion": v => "₹" + num(v / 1000, 1) + " lakh cr",
  "Gigawatt-hour": v => num(v / 1000, 1) + " TWh", "Thousand Tonnes": v => num(v / 1000, 1) + " Mt", "Tonnes": v => num(v, 0) + " t", "percent of GDP": v => num(v, 1) + "% GDP"};
const PULSE_G = [
  ["💧", {en: "Money & liquidity", bn: "টাকা ও তারল্য"}, [["repo", {en: "RBI repo rate", bn: "RBI রেপো রেট"}, 0, "interest-rate"], ["ib", {en: "Interbank (call) rate", bn: "ইন্টারব্যাংক (কল) রেট"}, -1, "interbank-rate"],
    ["y10", {en: "10-year G-sec yield", bn: "১০ বছরের সরকারি বন্ড ইল্ড"}, 0, "government-bond-yield"], ["loan", {en: "Bank credit growth (YoY)", bn: "ব্যাংক ঋণ বৃদ্ধি (YoY)"}, 1, "loan-growth"],
    ["dep", {en: "Bank deposit growth (YoY)", bn: "ব্যাংক আমানত বৃদ্ধি (YoY)"}, 1, "deposit-growth"], ["blr", {en: "Bank lending rate", bn: "ব্যাংক ঋণের সুদ"}, 0, "bank-lending-rate"],
    ["crr", {en: "Cash reserve ratio", bn: "CRR"}, 0, "cash-reserve-ratio"], ["m3", {en: "Money supply M3", bn: "অর্থ সরবরাহ M3"}, 0, "money-supply-m3"]]],
  ["🚀", {en: "Early demand signals", bn: "চাহিদার আগাম সংকেত"}, [["cpmi", {en: "Composite PMI", bn: "কম্পোজিট PMI"}, 1, "composite-pmi"], ["spmi", {en: "Services PMI", bn: "সার্ভিস PMI"}, 1, "services-pmi"],
    ["mpmi", {en: "Manufacturing PMI", bn: "ম্যানুফ্যাকচারিং PMI"}, 1, "manufacturing-pmi"], ["iip", {en: "Industrial production (YoY)", bn: "শিল্প উৎপাদন (YoY)"}, 1, "industrial-production"],
    ["cons", {en: "Construction output (YoY)", bn: "নির্মাণ উৎপাদন (YoY)"}, 1, "construction-output"], ["elec", {en: "Electricity generated", bn: "বিদ্যুৎ উৎপাদন"}, 1, "electricity-production"],
    ["steel", {en: "Steel production", bn: "ইস্পাত উৎপাদন"}, 1, "steel-production"], ["cars", {en: "Car registrations", bn: "গাড়ি রেজিস্ট্রেশন"}, 1, "car-registrations"],
    ["veh", {en: "Total vehicle sales", bn: "মোট গাড়ি বিক্রি"}, 1, "total-vehicle-sales"], ["retail", {en: "Retail sales (YoY)", bn: "খুচরা বিক্রি (YoY)"}, 1, "retail-sales-annual"],
    ["cu", {en: "Factory capacity use", bn: "কারখানার ক্ষমতা ব্যবহার"}, 1, "capacity-utilization"], ["bconf", {en: "Business confidence", bn: "ব্যবসায়িক আস্থা"}, 1, "business-confidence"],
    ["cconf", {en: "Consumer confidence", bn: "ভোক্তার আস্থা"}, 1, "consumer-confidence"]]],
  ["🔥", {en: "Prices beyond CPI", bn: "CPI-র বাইরে দাম"}, [["cpi", {en: "CPI inflation", bn: "CPI মুদ্রাস্ফীতি"}, -1, "inflation-cpi"], ["wpi", {en: "WPI (wholesale) inflation", bn: "WPI (পাইকারি) মুদ্রাস্ফীতি"}, -1, "producer-prices-change"],
    ["wpif", {en: "WPI fuel & power", bn: "WPI জ্বালানি ও বিদ্যুৎ"}, -1, "wpi-fuel-yoy"], ["food", {en: "Food inflation (CPI)", bn: "খাদ্য মুদ্রাস্ফীতি (CPI)"}, -1, "food-inflation"],
    ["wpifood", {en: "WPI food", bn: "WPI খাদ্য"}, -1, "wpi-food-index-yoy"], ["infexp", {en: "Households' inflation expectations", bn: "পরিবারের মুদ্রাস্ফীতি প্রত্যাশা"}, -1, "inflation-expectations"]]],
  ["🌍", {en: "Money flowing in and out", bn: "টাকা ঢোকা ও বেরোনো"}, [["fdi", {en: "FDI inflow (month)", bn: "FDI আগমন (মাস)"}, 1, "foreign-direct-investment"], ["capf", {en: "Capital & financial account (quarter)", bn: "মূলধন ও আর্থিক হিসাব (ত্রৈমাসিক)"}, 1, "capital-flows"],
    ["remit", {en: "Remittances (quarter)", bn: "প্রবাসী আয় (ত্রৈমাসিক)"}, 1, "remittances"], ["extdebt", {en: "External debt", bn: "বৈদেশিক ঋণ"}, -1, "external-debt"], ["gold", {en: "RBI gold reserves", bn: "RBI সোনার রিজার্ভ"}, 1, "gold-reserves"]]],
  ["🏛", {en: "Government finances", bn: "সরকারি অর্থ"}, [["fisc", {en: "Fiscal deficit (Apr to date)", bn: "রাজকোষ ঘাটতি (এপ্রিল থেকে)"}, 0, "government-budget-value"], ["rev", {en: "Govt. revenue (Apr to date)", bn: "সরকারি আয় (এপ্রিল থেকে)"}, 0, "government-revenues"],
    ["spend", {en: "Govt. spending (Apr to date)", bn: "সরকারি খরচ (এপ্রিল থেকে)"}, 0, "fiscal-expenditure"], ["gdebt", {en: "Govt. debt", bn: "সরকারি ঋণ"}, -1, "government-debt-to-gdp"]]]];
function pulseInsights(P) {
  const g = k => P[k] && P[k].v, out = [];
  const add = (cond, en, bn, tone) => { if (cond) out.push([tone, W(en, bn)]); };
  if (g("ib") != null && g("repo") != null) { const d = g("ib") - g("repo");
    add(true, `<b>Liquidity:</b> the interbank rate is ${num(g("ib"), 2)}% vs repo ${num(g("repo"), 2)}% (${d > 0 ? "+" : ""}${num(d, 2)} pts) — ${d > .25 ? "cash is tight in the banking system, so loans and bonds feel tighter than the repo rate alone suggests" : d < -.25 ? "banks have surplus cash, which eases borrowing" : "close to normal"}.`,
      `<b>তারল্য:</b> ইন্টারব্যাংক রেট ${num(g("ib"), 2)}% বনাম রেপো ${num(g("repo"), 2)}% (${d > 0 ? "+" : ""}${num(d, 2)}) — ${d > .25 ? "ব্যাংক ব্যবস্থায় নগদ টাকার টান, তাই ঋণ ও বন্ড রেপোর চেয়ে কড়া" : d < -.25 ? "ব্যাংকে বাড়তি নগদ, ঋণ সহজ" : "প্রায় স্বাভাবিক"}।`, d > .25 ? -1 : d < -.25 ? 1 : 0); }
  if (g("loan") != null && g("dep") != null) { const d = g("loan") - g("dep");
    add(true, `<b>Banks:</b> credit is growing ${num(g("loan"), 1)}% and deposits ${num(g("dep"), 1)}% — ${d > 1.5 ? "loans are running ahead of deposits, so banks may have to pay more for deposits (watch bank margins)" : d < -1.5 ? "deposits are ahead of loans: lending appetite is weak" : "in balance"}.`,
      `<b>ব্যাংক:</b> ঋণ বাড়ছে ${num(g("loan"), 1)}%, আমানত ${num(g("dep"), 1)}% — ${d > 1.5 ? "ঋণ আমানতের চেয়ে দ্রুত, ব্যাংককে আমানতে বেশি সুদ দিতে হতে পারে (ব্যাংকের মার্জিনে নজর)" : d < -1.5 ? "আমানত ঋণের চেয়ে বেশি: ঋণের চাহিদা দুর্বল" : "ভারসাম্যে"}।`, d > 1.5 ? -1 : 0); }
  if (g("y10") != null && g("cpi") != null) { const r = g("y10") - g("cpi");
    add(true, `<b>Bonds:</b> the 10-year yield is ${num(g("y10"), 2)}%, a real yield of ${num(r, 2)}% after inflation and ${num(g("y10") - g("repo"), 2)} pts above repo.`, `<b>বন্ড:</b> ১০ বছরের ইল্ড ${num(g("y10"), 2)}%, মুদ্রাস্ফীতি বাদে প্রকৃত ইল্ড ${num(r, 2)}%, রেপোর চেয়ে ${num(g("y10") - g("repo"), 2)} বেশি।`, 0); }
  if (g("wpi") != null && g("cpi") != null) { const d = g("wpi") - g("cpi");
    add(Math.abs(d) > 1, `<b>Costs:</b> wholesale inflation (${num(g("wpi"), 1)}%) is ${d > 0 ? "well above" : "below"} retail CPI (${num(g("cpi"), 1)}%)${g("wpif") != null ? `, led by fuel at ${num(g("wpif"), 1)}%` : ""} — ${d > 0 ? "company input costs are rising faster than shop prices: margins get squeezed, and some of it usually reaches CPI later" : "input costs are easing, which helps margins"}.`,
      `<b>খরচ:</b> পাইকারি মুদ্রাস্ফীতি (${num(g("wpi"), 1)}%) খুচরা CPI-র (${num(g("cpi"), 1)}%) ${d > 0 ? "অনেক উপরে" : "নিচে"}${g("wpif") != null ? `, জ্বালানি ${num(g("wpif"), 1)}%` : ""} — ${d > 0 ? "কোম্পানির কাঁচামালের খরচ দোকানের দামের চেয়ে দ্রুত বাড়ছে: মার্জিন চাপে, পরে কিছুটা CPI-তে আসে" : "কাঁচামালের খরচ কমছে, মার্জিনের পক্ষে ভালো"}।`, d > 0 ? -1 : 1); }
  if (g("infexp") != null) add(g("infexp") > (g("cpi") || 0) + 2, `<b>Expectations:</b> households expect ${num(g("infexp"), 1)}% inflation a year ahead — far above actual CPI, which keeps pressure on RBI.`, `<b>প্রত্যাশা:</b> পরিবারগুলো আগামী বছরে ${num(g("infexp"), 1)}% মুদ্রাস্ফীতি আশা করছে — আসল CPI-র অনেক উপরে, RBI-র উপর চাপ রাখে।`, -1);
  if (g("cpmi") != null) add(true, `<b>Activity:</b> composite PMI ${num(g("cpmi"), 1)} (services ${num(g("spmi"), 1)}, manufacturing ${num(g("mpmi"), 1)}) — ${g("cpmi") >= 55 ? "strong expansion" : g("cpmi") >= 50 ? "expanding" : "contracting"}.`, `<b>কাজকর্ম:</b> কম্পোজিট PMI ${num(g("cpmi"), 1)} (সার্ভিস ${num(g("spmi"), 1)}, ম্যানুফ্যাকচারিং ${num(g("mpmi"), 1)}) — ${g("cpmi") >= 55 ? "জোরালো সম্প্রসারণ" : g("cpmi") >= 50 ? "সম্প্রসারণ" : "সংকোচন"}।`, g("cpmi") >= 50 ? 1 : -1);
  if (P.fdi && P.fdi.p) add(true, `<b>Foreign money:</b> FDI was $${num(g("fdi") / 1000, 2)}B, ${g("fdi") < P.fdi.p ? "down" : "up"} from $${num(P.fdi.p / 1000, 2)}B. With a large current-account deficit, weak inflows mean RBI has to use reserves to steady the rupee.`, `<b>বিদেশি টাকা:</b> FDI $${num(g("fdi") / 1000, 2)}B, আগের $${num(P.fdi.p / 1000, 2)}B থেকে ${g("fdi") < P.fdi.p ? "কমেছে" : "বেড়েছে"}। বড় কারেন্ট অ্যাকাউন্ট ঘাটতির সাথে কম আগমন মানে রুপি সামলাতে RBI-কে রিজার্ভ খরচ করতে হয়।`, g("fdi") < P.fdi.p ? -1 : 1);
  if (g("fisc") != null && g("rev") != null) add(true, `<b>Government:</b> fiscal deficit so far this year ₹${num(-g("fisc") / 1e5, 2)} lakh cr (revenue ₹${num(g("rev") / 1e5, 2)} lakh cr vs spending ₹${num((g("spend") || 0) / 1e5, 2)} lakh cr).`, `<b>সরকার:</b> এ বছর এখন পর্যন্ত রাজকোষ ঘাটতি ₹${num(-g("fisc") / 1e5, 2)} লক্ষ কোটি (আয় ₹${num(g("rev") / 1e5, 2)} বনাম খরচ ₹${num((g("spend") || 0) / 1e5, 2)} লক্ষ কোটি)।`, 0);
  return out;
}
function pulseView() {
  const P = (D.eco && D.eco.countries.IN.pulse) || {};
  if (!Object.keys(P).length) return `<div class="empty">${Ws("India pulse data is loading for the first time…", "প্রথমবার ডেটা লোড হচ্ছে…")}</div>`;
  const ins = pulseInsights(P);
  const row = ([k, name, good, slug]) => { const x = P[k]; if (!x) return "";
    const f = PF[x.u] || (v => num(v, 2)), d = x.p != null ? x.v - x.p : null, pct = x.u === "percent" || x.u === "points" || x.u === "percent of GDP";
    const tone = d == null || d === 0 || !good ? "mut" : (d > 0) === (good > 0) ? "up" : "dn";
    const h = Object.values(x.h || {}), per = x.r.length > 7 ? fmtT(x.r + "T06:00:00Z", {day: "numeric", month: "short"}) : MON3[+x.r.slice(5, 7) - 1] + " " + x.r.slice(0, 4);
    return `<a class="prow" href="https://tradingeconomics.com/india/${slug}" target="_blank" rel="noopener"><span class="pn">${ws(name)} <small class="ev-t">${per}</small></span><b>${f(x.v)}</b><span class="${tone}">${d == null ? "" : (d > 0 ? "▲ " : d < 0 ? "▼ " : "• ") + (pct ? num(Math.abs(d), 2) + (x.u === "points" ? "" : " pts") : num(Math.abs(d / x.p * 100), 1) + "%")}</span><span class="psp">${h.length > 2 ? spark(h) : ""}</span></a>`; };
  return `<div class="card esum"><div class="sh">📡 ${Ws("India pulse — what the extra data says", "ভারতের নাড়ি — বাড়তি ডেটা কী বলছে")}</div><ul class="eanal">${ins.map(([t, x]) => `<li class="${t < 0 ? "pneg" : t > 0 ? "ppos" : ""}">${x}</li>`).join("")}</ul></div>
  <div class="egrid">${PULSE_G.map(([ic, ttl, rows]) => `<div class="card ecard"><div class="sh">${ic} ${ws(ttl)}</div>${rows.map(row).join("")}</div>`).join("")}</div>
  <div class="note">${W("Tap any row to check it on Trading Economics. ▲/▼ shows the change from the previous release; green = good for the economy, red = bad. Mini charts fill in as new releases are saved. Not available here yet: FII/DII daily flows, GST collections and the 8 core industries (Trading Economics doesn't list them for India).", "যেকোনো সারিতে ট্যাপ করে Trading Economics-এ যাচাই করুন। ▲/▼ আগের প্রকাশের তুলনায় পরিবর্তন; সবুজ = অর্থনীতির জন্য ভালো, লাল = খারাপ। নতুন প্রকাশ জমার সাথে ছোট চার্ট ভরবে। এখনও নেই: FII/DII দৈনিক প্রবাহ, GST সংগ্রহ ও ৮টি কোর শিল্প (Trading Economics-এ ভারতের জন্য নেই)।")}</div>`;
}

/* ---------------- conclusion boxes: what the data means for Indian stocks ---------------- */
const SEC = {
  banks: [{en: "Private banks", bn: "বেসরকারি ব্যাংক"}, "HDFCBANK, ICICIBANK, KOTAKBANK, AXISBANK"], psub: [{en: "PSU banks", bn: "সরকারি ব্যাংক"}, "SBIN, BANKBARODA, PNB, CANBK"],
  nbfc: [{en: "NBFCs / lenders", bn: "NBFC / ঋণদাতা"}, "BAJFINANCE, CHOLAFIN, SHRIRAMFIN, MUTHOOTFIN"], realty: [{en: "Real estate", bn: "রিয়েল এস্টেট"}, "DLF, GODREJPROP, OBEROIRLTY, PRESTIGE"],
  auto: [{en: "Automobiles", bn: "অটোমোবাইল"}, "MARUTI, M&M, TATAMOTORS, BAJAJ-AUTO, EICHERMOT"], autoanc: [{en: "Auto parts exporters", bn: "অটো যন্ত্রাংশ রপ্তানিকারক"}, "BHARATFORG, MOTHERSON, BOSCHLTD"],
  it: [{en: "IT services", bn: "আইটি পরিষেবা"}, "TCS, INFY, HCLTECH, WIPRO, TECHM"], pharma: [{en: "Pharma exporters", bn: "ফার্মা রপ্তানিকারক"}, "SUNPHARMA, DRREDDY, CIPLA, DIVISLAB"],
  omc: [{en: "Oil marketing cos.", bn: "তেল বিপণন কোম্পানি"}, "BPCL, HINDPETRO, IOC"], upstream: [{en: "Oil & gas producers", bn: "তেল-গ্যাস উৎপাদক"}, "ONGC, OIL"],
  paints: [{en: "Paints", bn: "রং"}, "ASIANPAINT, BERGEPAINT"], tyres: [{en: "Tyres", bn: "টায়ার"}, "MRF, APOLLOTYRE, CEATLTD"],
  fmcg: [{en: "FMCG", bn: "FMCG"}, "HINDUNILVR, DABUR, NESTLEIND, BRITANNIA"], capgoods: [{en: "Capital goods", bn: "ক্যাপিটাল গুডস"}, "LT, SIEMENS, ABB, BHEL"],
  cement: [{en: "Cement", bn: "সিমেন্ট"}, "ULTRACEMCO, AMBUJACEM, SHREECEM"], steel: [{en: "Steel", bn: "ইস্পাত"}, "TATASTEEL, JSWSTEEL, SAIL, JINDALSTEL"],
  metals: [{en: "Non-ferrous metals & mining", bn: "অলৌহ ধাতু ও খনি"}, "HINDALCO, VEDL, NATIONALUM, HINDZINC, NMDC"], power: [{en: "Power", bn: "বিদ্যুৎ"}, "NTPC, POWERGRID, TATAPOWER"],
  defence: [{en: "Defence & rail capex", bn: "প্রতিরক্ষা ও রেল"}, "BEL, HAL, RVNL"], aviation: [{en: "Airlines", bn: "এয়ারলাইন"}, "INDIGO"],
  chem: [{en: "Chemicals", bn: "রাসায়নিক"}, "PIDILITIND, SRF, DEEPAKNTR, AARTIIND"], insur: [{en: "Insurers", bn: "বিমা"}, "SBILIFE, HDFCLIFE, ICICIPRULI"],
  consumer: [{en: "Consumer discretionary", bn: "শখের ভোগ্যপণ্য"}, "TRENT, TITAN, DMART"], electronics: [{en: "Electronics makers", bn: "ইলেকট্রনিক্স নির্মাতা"}, "DIXON, KAYNES, AMBER"],
  coal: [{en: "Coal", bn: "কয়লা"}, "COALINDIA"], refining: [{en: "Refiners / exporters", bn: "রিফাইনার"}, "RELIANCE"], broad: [{en: "Whole market (FII-heavy stocks)", bn: "পুরো বাজার (FII-নির্ভর)"}, "Nifty 50, Bank Nifty"]};
const CF = (w, sig, mean, pos, neg, why) => ({w, sig, mean, pos, neg, why});
const CL = (en, bn) => ({en, bn});
function cIndia() {
  const E = D.eco, C = E && E.countries.IN; if (!C) return [];
  const g = ecoLast(C, "gdp"), p = ecoLast(C, "cpi"), r = ecoLast(C, "rate"), fx = ecoLast(C, "fx"), x = ecoLast(C, "exp"), pmi = ecoLast(C, "pmi"), ip = ecoLast(C, "ip"), out = [];
  const trend = (Object.fromEntries(C.a.NGDP_RPCH || []))[String(yNow() + 5)] || 6.5;
  if (g) out.push(g.v >= trend ? CF(1, CL(`GDP growth ${num(g.v, 1)}% (${perL(g.k)}) is above India's trend (~${num(trend, 1)}%)`, `GDP বৃদ্ধি ${num(g.v, 1)}% (${perL(g.k)}), প্রবণতার (~${num(trend, 1)}%) উপরে`),
      CL("Strong demand: company sales and bank loans keep growing.", "চাহিদা জোরালো: কোম্পানির বিক্রি ও ব্যাংক ঋণ বাড়ছে।"), ["banks", "capgoods", "cement", "auto"], [], CL("Faster growth lifts earnings of businesses tied to the domestic cycle — lending, building and buying vehicles.", "দ্রুত বৃদ্ধি দেশীয় চক্রের ব্যবসার আয় বাড়ায় — ঋণ, নির্মাণ, গাড়ি কেনা।"))
    : CF(-1, CL(`GDP growth ${num(g.v, 1)}% is below trend (~${num(trend, 1)}%)`, `GDP বৃদ্ধি ${num(g.v, 1)}%, প্রবণতার নিচে`), CL("Demand is softening.", "চাহিদা নরম হচ্ছে।"), ["fmcg", "pharma"], ["capgoods", "cement", "realty"], CL("In a slowdown investors move to defensive sectors whose sales don't depend on the cycle.", "মন্দায় বিনিয়োগকারী রক্ষণাত্মক খাতে যায়।")));
  if (p) { const hi = p.v > 6, rising = p.s.length > 3 && p.v > p.s[p.s.length - 4][1];
    if (hi || (p.v > 4.5 && rising)) out.push(CF(-1, CL(`CPI ${num(p.v, 2)}% (${perL(p.k)}) is ${hi ? "above RBI's 6% upper limit" : "above the 4% target and rising"}`, `CPI ${num(p.v, 2)}% — ${hi ? "RBI-র ৬% সীমার উপরে" : "৪% লক্ষ্যের উপরে ও বাড়ছে"}`),
      CL("RBI is more likely to raise rates or keep them high.", "RBI সুদ বাড়াতে বা উঁচু রাখতে পারে।"), ["banks"], ["realty", "nbfc", "auto", "consumer"],
      CL("Higher rates make home, car and consumer loans dearer and raise NBFC funding costs. Banks earn more on loans in the short run.", "উঁচু সুদে বাড়ি, গাড়ি, ভোক্তা ঋণ দামি হয় ও NBFC-র খরচ বাড়ে। স্বল্পমেয়াদে ব্যাংকের ঋণ আয় বাড়ে।")));
    else if (p.v < 4) out.push(CF(1, CL(`CPI ${num(p.v, 2)}% is below the 4% target`, `CPI ${num(p.v, 2)}%, ৪% লক্ষ্যের নিচে`), CL("Room for RBI to cut rates.", "RBI-র সুদ কমানোর সুযোগ।"), ["realty", "nbfc", "auto", "consumer"], [], CL("Cheaper loans boost housing, vehicles and consumer spending.", "সস্তা ঋণ বাড়ি, গাড়ি ও খরচ বাড়ায়।"))); }
  if (fx && fx.s.length > 13) { const ch = (fx.v / fx.s[fx.s.length - 13][1] - 1) * 100;
    if (ch > 2) out.push(CF(-1, CL(`Rupee weaker by ${num(ch, 1)}% in a year (₹${num(fx.v, 2)}/$)`, `এক বছরে রুপি ${num(ch, 1)}% দুর্বল (₹${num(fx.v, 2)}/$)`), CL("Imports cost more; exporters earn more rupees per dollar.", "আমদানি দামি; রপ্তানিকারক ডলার-প্রতি বেশি রুপি পায়।"),
      ["it", "pharma", "autoanc"], ["omc", "aviation", "paints", "electronics"], CL("IT and pharma earn in dollars. Oil companies, airlines (fuel, plane leases), paint makers (crude-based inputs) and electronics makers pay in dollars.", "আইটি ও ফার্মা ডলারে আয় করে। তেল কোম্পানি, এয়ারলাইন, রং ও ইলেকট্রনিক্স নির্মাতা ডলারে খরচ করে।"))); }
  if (pmi && pmi.v >= 55) out.push(CF(1, CL(`Manufacturing PMI ${num(pmi.v, 1)} — strong expansion`, `ম্যানুফ্যাকচারিং PMI ${num(pmi.v, 1)} — জোরালো সম্প্রসারণ`), CL("Factories are adding orders and output.", "কারখানায় অর্ডার ও উৎপাদন বাড়ছে।"), ["capgoods", "steel", "power"], [], CL("New orders today become production, power demand and capacity spending over the next months.", "আজকের অর্ডার আগামী মাসের উৎপাদন, বিদ্যুৎ চাহিদা ও বিনিয়োগ।")));
  if (ip && ip.v >= 8) out.push(CF(1, CL(`Industrial production +${num(ip.v, 1)}% YoY (${perL(ip.k)})`, `শিল্প উৎপাদন +${num(ip.v, 1)}% (${perL(ip.k)})`), CL("Factory output is booming.", "কারখানার উৎপাদন তেজি।"), ["cement", "steel", "power", "capgoods"], [], CL("Higher output uses more power, steel and cement.", "বেশি উৎপাদনে বেশি বিদ্যুৎ, ইস্পাত, সিমেন্ট লাগে।")));
  if (x && x.s.length > 3) { const m3 = x.s.slice(-3).reduce((s, v) => s + v[1], 0) / 3;
    if (m3 > 10) out.push(CF(1, CL(`Exports up ${num(m3, 1)}% YoY (3-month average)`, `রপ্তানি ${num(m3, 1)}% বেড়েছে (৩ মাসের গড়)`), CL("Overseas demand for Indian goods is strong.", "বিদেশে ভারতীয় পণ্যের চাহিদা জোরালো।"), ["autoanc", "pharma", "electronics", "chem"], [], CL("Export-led manufacturers gain volumes and dollar revenue.", "রপ্তানিনির্ভর কোম্পানি বেশি বিক্রি ও ডলার আয় পায়।")));
    if (m3 < -5) out.push(CF(-1, CL(`Exports down ${num(-m3, 1)}% YoY`, `রপ্তানি ${num(-m3, 1)}% কমেছে`), CL("Weak overseas demand.", "বিদেশি চাহিদা দুর্বল।"), [], ["autoanc", "chem", "pharma"], CL("Export orders shrink.", "রপ্তানি অর্ডার কমছে।"))); }
  return out;
}
function cAbroad(c) {
  const C = D.eco && D.eco.countries[c]; if (!C) return [];
  const g = ecoLast(C, "gdp"), p = ecoLast(C, "cpi"), r = ecoLast(C, "rate"), y = ecoLast(C, "y10"), pmi = ecoLast(C, "pmi"), ip = ecoLast(C, "ip"), x = ecoLast(C, "exp"), out = [];
  if (c === "US") {
    if (g) out.push(g.v >= 2 ? CF(1, CL(`US growth ${num(g.v, 1)}% — solid`, `আমেরিকার বৃদ্ধি ${num(g.v, 1)}% — মজবুত`), CL("US companies keep spending on technology.", "মার্কিন কোম্পানি প্রযুক্তিতে খরচ চালিয়ে যায়।"), ["it", "pharma"], [], CL("The US gives Indian IT about 60% of revenue and is the biggest market for generic medicines.", "ভারতীয় আইটির প্রায় ৬০% আয় আমেরিকা থেকে; জেনেরিক ওষুধেরও সবচেয়ে বড় বাজার।"))
      : CF(-1, CL(`US growth ${num(g.v, 1)}% — slowing`, `আমেরিকার বৃদ্ধি ${num(g.v, 1)}% — ধীর`), CL("US tech budgets may be cut.", "মার্কিন প্রযুক্তি বাজেট কমতে পারে।"), [], ["it"], CL("IT deal wins and margins depend on US client spending.", "আইটি চুক্তি মার্কিন ক্লায়েন্টের খরচের উপর নির্ভর করে।")));
    if (p && p.v > 3) out.push(CF(-1, CL(`US inflation ${num(p.v, 2)}% — well above the Fed's 2%`, `মার্কিন মুদ্রাস্ফীতি ${num(p.v, 2)}% — Fed-এর ২%-র অনেক উপরে`), CL("The Fed keeps rates high; the dollar stays strong.", "Fed সুদ উঁচু রাখে; ডলার শক্তিশালী থাকে।"), ["it"], ["broad", "banks", "realty"],
      CL("High US yields pull foreign money (FII) out of India, weakening the rupee and hitting FII-owned stocks like big banks. IT gains from the stronger dollar.", "উঁচু মার্কিন ইল্ড ভারত থেকে FII টাকা টেনে নেয়, রুপি দুর্বল হয়, বড় ব্যাংকের মতো FII-নির্ভর শেয়ারে চাপ। শক্ত ডলারে আইটি লাভবান।")));
    if (y && y.v > 4.5) out.push(CF(-1, CL(`US 10-year yield ${num(y.v, 2)}%`, `মার্কিন ১০ বছরের ইল্ড ${num(y.v, 2)}%`), CL("Global money prefers safe US bonds.", "বৈশ্বিক টাকা নিরাপদ মার্কিন বন্ডে যায়।"), [], ["broad", "realty"], CL("Emerging-market stocks and long-duration sectors like realty lose appeal.", "উদীয়মান বাজার ও রিয়েল এস্টেটের আকর্ষণ কমে।")));
  }
  if (c === "CN") {
    const strong = (g && g.v >= 5) || (ip && ip.v >= 5) || (pmi && pmi.v >= 51);
    out.push(strong ? CF(1, CL(`China activity firm (GDP ${g ? num(g.v, 1) + "%" : "—"}, IP ${ip ? num(ip.v, 1) + "%" : "—"}, PMI ${pmi ? num(pmi.v, 1) : "—"})`, `চীনের কাজকর্ম মজবুত`), CL("China is buying more metals.", "চীন বেশি ধাতু কিনছে।"), ["metals", "steel"], [], CL("China uses about half the world's metals, so its demand sets global prices for aluminium, copper, zinc and iron ore.", "বিশ্বের প্রায় অর্ধেক ধাতু চীন ব্যবহার করে, তাই তার চাহিদায় অ্যালুমিনিয়াম, তামা, দস্তা, লৌহ আকরিকের দাম ঠিক হয়।"))
      : CF(-1, CL("China activity is weak", "চীনের কাজকর্ম দুর্বল"), CL("Lower metal demand.", "ধাতুর চাহিদা কম।"), [], ["metals", "steel"], CL("Weak Chinese construction pulls down global metal prices.", "চীনের দুর্বল নির্মাণে ধাতুর দাম কমে।")));
    if ((p && p.v < 1) || (x && x.v > 10)) out.push(CF(-1, CL(`China prices ${p ? num(p.v, 1) + "%" : ""}${x ? `, exports +${num(x.v, 1)}%` : ""} — cheap goods flooding out`, `চীনের দাম ${p ? num(p.v, 1) + "%" : ""}, রপ্তানি ${x ? "+" + num(x.v, 1) + "%" : ""} — সস্তা পণ্য বাইরে`),
      CL("Dumping risk for Indian makers.", "ভারতীয় নির্মাতাদের জন্য ডাম্পিং ঝুঁকি।"), [], ["steel", "chem"], CL("Near-zero inflation in China plus booming exports means surplus steel and chemicals sold cheaply abroad, cutting Indian prices and margins (unless India adds anti-dumping duty).", "চীনে শূন্যের কাছে মুদ্রাস্ফীতি ও তেজি রপ্তানি মানে বাড়তি ইস্পাত ও রাসায়নিক সস্তায় বিক্রি — ভারতীয় দাম ও মার্জিন কমে (অ্যান্টি-ডাম্পিং শুল্ক না থাকলে)।")));
  }
  if (c === "JP") {
    if (r && r.v >= .75) out.push(CF(-1, CL(`Bank of Japan rate ${num(r.v, 2)}%${y ? `, 10Y JGB ${num(y.v, 2)}%` : ""} — highest in decades`, `BoJ রেট ${num(r.v, 2)}% — কয়েক দশকে সর্বোচ্চ`), CL("Cheap yen borrowing (carry trade) is getting expensive.", "সস্তা ইয়েন ঋণ (ক্যারি ট্রেড) দামি হচ্ছে।"), [], ["broad"],
      CL("Funds that borrowed yen to buy higher-yielding assets abroad may sell them to repay — the cause of sudden global sell-offs like August 2024.", "যারা ইয়েন ধার করে বিদেশে কিনেছে, শোধ করতে বিক্রি করতে পারে — ২০২৪-এর আগস্টের মতো হঠাৎ বৈশ্বিক পতনের কারণ।")));
    if (g && g.v > 1) out.push(CF(1, CL(`Japan growing ${num(g.v, 1)}%`, `জাপানের বৃদ্ধি ${num(g.v, 1)}%`), CL("Steady demand from a key investor in India.", "ভারতে বড় বিনিয়োগকারী দেশের স্থির চাহিদা।"), ["auto", "autoanc"], [], CL("Japanese firms (Suzuki, Toyota, Honda) are major investors in Indian autos and parts.", "জাপানি কোম্পানি (সুজুকি, টয়োটা, হোন্ডা) ভারতের অটো ও যন্ত্রাংশে বড় বিনিয়োগকারী।")));
  }
  return out;
}
function cTrade() {
  const T = D.trade; if (!T) return [];
  const out = [], bal = T.m.bal || [], ca = T.q.ca || [], w = T.w.res || [], ex = T.m.exp || [], im = T.m.imp || [];
  const b = bal[bal.length - 1], b0 = bal[bal.length - 13];
  if (b && b[1] < -30) out.push(CF(-1, CL(`Trade deficit $${num(-b[1], 1)}B in ${perL(b[0])}${b0 ? ` (a year ago $${num(-b0[1], 1)}B)` : ""}`, `বাণিজ্য ঘাটতি $${num(-b[1], 1)}B (${perL(b[0])})`), CL("India is buying far more than it sells, so more dollars leave than come in.", "ভারত বিক্রির চেয়ে অনেক বেশি কিনছে, তাই ডলার বেশি বেরোচ্ছে।"),
    ["it", "pharma"], ["omc", "aviation", "paints", "electronics"], CL("A wide deficit pushes the rupee down: dollar earners gain, dollar payers (crude, jet fuel, components) lose.", "বড় ঘাটতি রুপিকে নামায়: ডলার আয়কারী লাভবান, ডলারে খরচকারী (তেল, জেট ফুয়েল, যন্ত্রাংশ) ক্ষতিগ্রস্ত।")));
  const c = ca[ca.length - 1];
  if (c && c[1] < -10) out.push(CF(-1, CL(`Current account deficit $${num(-c[1], 1)}B (${c[0].replace("-", " ")})`, `কারেন্ট অ্যাকাউন্ট ঘাটতি $${num(-c[1], 1)}B`), CL("India needs foreign money to fill the gap.", "ঘাটতি পূরণে বিদেশি টাকা দরকার।"), [], ["nbfc", "psub", "realty"],
    CL("When foreign inflows are weak, RBI sells dollars to defend the rupee. That pulls rupees out of banks, tightening liquidity and raising borrowing costs for rate-sensitive sectors.", "বিদেশি টাকা কম এলে RBI রুপি রক্ষায় ডলার বেচে, ব্যাংক থেকে রুপি টেনে নেয় — তারল্য কমে, সুদ-সংবেদনশীল খাতের খরচ বাড়ে।")));
  if (w.length > 1 && w[w.length - 1][1] < w[w.length - 2][1]) out.push(CF(-1, CL(`Forex reserves falling to $${num(w[w.length - 1][1], 1)}B`, `রিজার্ভ কমে $${num(w[w.length - 1][1], 1)}B`), CL("RBI is spending dollars to steady the rupee.", "রুপি সামলাতে RBI ডলার খরচ করছে।"), ["it"], ["broad"], CL("Falling reserves signal rupee pressure; FIIs often sell until it eases.", "কমা রিজার্ভ রুপির উপর চাপের সংকেত; চাপ না কমা পর্যন্ত FII প্রায়ই বিক্রি করে।")));
  if (ex.length > 12 && im.length > 12) { const ey = pctCh(ex[ex.length - 1][1], ex[ex.length - 13][1]), iy = pctCh(im[im.length - 1][1], im[im.length - 13][1]);
    if (ey > 10) out.push(CF(1, CL(`Exports up ${num(ey, 1)}% YoY`, `রপ্তানি ${num(ey, 1)}% বেড়েছে`), CL("Top export lines are selling more abroad.", "প্রধান রপ্তানি পণ্য বিদেশে বেশি বিকোচ্ছে।"), ["refining", "electronics", "pharma", "auto"], [], CL("India's biggest exports are fuels (refiners), electronics, machinery, gems, pharma and vehicles.", "ভারতের বড় রপ্তানি: জ্বালানি (রিফাইনার), ইলেকট্রনিক্স, যন্ত্রপাতি, রত্ন, ফার্মা, গাড়ি।")));
    if (iy > 15) out.push(CF(-1, CL(`Imports up ${num(iy, 1)}% YoY`, `আমদানি ${num(iy, 1)}% বেড়েছে`), CL("Import bill is surging — mostly crude, electronics and gold.", "আমদানি খরচ লাফিয়ে বাড়ছে — মূলত তেল, ইলেকট্রনিক্স ও সোনা।"), ["upstream"], ["omc", "aviation"], CL("Mineral fuels are over a quarter of India's imports, so oil prices drive the import bill.", "আমদানির এক-চতুর্থাংশের বেশি জ্বালানি, তাই তেলের দামই আমদানি খরচ ঠিক করে।"))); }
  const bd = T.bd && T.bd.imp_cty, cn = bd && bd.rows.find(r => r[0] === "China");
  if (cn) out.push(CF(0, CL(`China is India's biggest supplier ($${num(cn[1], 1)}B, ${num(cn[1] / bd.total * 100, 1)}% of imports)`, `চীন ভারতের সবচেয়ে বড় সরবরাহকারী ($${num(cn[1], 1)}B)`), CL("Dependence on Chinese inputs.", "চীনা কাঁচামালের উপর নির্ভরতা।"), ["electronics"], ["chem", "steel"],
    CL("Indian electronics assemblers rely on Chinese parts (cheap inputs help them), while local chemical and steel makers compete with cheap Chinese supply.", "ভারতীয় ইলেকট্রনিক্স নির্মাতা চীনা যন্ত্রাংশে নির্ভর (সস্তা কাঁচামাল সাহায্য করে), আর দেশি রাসায়নিক ও ইস্পাত সস্তা চীনা পণ্যের সাথে প্রতিযোগিতা করে।")));
  return out;
}
function cPulse() {
  const P = (D.eco && D.eco.countries.IN.pulse) || {}, g = k => P[k] && P[k].v, out = [];
  if (g("ib") != null && g("repo") != null && g("ib") - g("repo") > .25) out.push(CF(-1, CL(`Interbank rate ${num(g("ib"), 2)}% vs repo ${num(g("repo"), 2)}%`, `ইন্টারব্যাংক ${num(g("ib"), 2)}% বনাম রেপো ${num(g("repo"), 2)}%`), CL("Cash is short in the banking system.", "ব্যাংক ব্যবস্থায় নগদ টাকার অভাব।"), [], ["nbfc", "psub", "realty"],
    CL("When overnight money costs more than repo, banks and NBFCs pay more for funds. NBFCs, which borrow short-term, are hit hardest; builders depend on that credit.", "রাতের টাকা রেপোর চেয়ে দামি হলে ব্যাংক ও NBFC-র খরচ বাড়ে। স্বল্পমেয়াদে ধার করা NBFC সবচেয়ে ক্ষতিগ্রস্ত; নির্মাতারা সেই ঋণে নির্ভর।")));
  if (g("loan") != null && g("dep") != null && g("loan") - g("dep") > 1.5) out.push(CF(0, CL(`Credit growth ${num(g("loan"), 1)}% vs deposits ${num(g("dep"), 1)}%`, `ঋণ ${num(g("loan"), 1)}% বনাম আমানত ${num(g("dep"), 1)}%`), CL("Strong loan demand, but deposits lag.", "ঋণের চাহিদা জোরালো, আমানত পিছিয়ে।"), ["banks"], ["psub"],
    CL("Banks with large low-cost deposit bases (big private banks) handle the deposit race better; others must raise deposit rates, squeezing margins.", "সস্তা আমানতের বড় ভিত্তি থাকা ব্যাংক (বড় বেসরকারি) এটা ভালো সামলায়; অন্যদের আমানতের সুদ বাড়াতে হয়, মার্জিন কমে।")));
  if (g("y10") != null && g("y10") > 7) out.push(CF(-1, CL(`10-year G-sec yield ${num(g("y10"), 2)}%`, `১০ বছরের বন্ড ইল্ড ${num(g("y10"), 2)}%`), CL("Long-term borrowing is expensive.", "দীর্ঘমেয়াদি ঋণ দামি।"), [], ["psub", "insur", "realty"], CL("Higher yields reduce the value of bonds banks and insurers hold, and raise home-loan and project costs.", "উঁচু ইল্ডে ব্যাংক ও বিমার বন্ডের দাম কমে, বাড়ি ও প্রকল্পের ঋণ খরচ বাড়ে।")));
  if (g("wpi") != null && g("cpi") != null && g("wpi") - g("cpi") > 2) out.push(CF(-1, CL(`WPI ${num(g("wpi"), 1)}% vs CPI ${num(g("cpi"), 1)}%${g("wpif") != null ? `, fuel ${num(g("wpif"), 1)}%` : ""}`, `WPI ${num(g("wpi"), 1)}% বনাম CPI ${num(g("cpi"), 1)}%${g("wpif") != null ? `, জ্বালানি ${num(g("wpif"), 1)}%` : ""}`),
    CL("Input costs are rising much faster than selling prices.", "কাঁচামালের খরচ বিক্রির দামের চেয়ে অনেক দ্রুত বাড়ছে।"), ["upstream", "coal"], ["paints", "tyres", "omc", "fmcg", "aviation"],
    CL("Paints and tyres use crude-based raw materials, OMCs can't always pass on fuel costs, airlines pay for jet fuel, FMCG pays for packaging and oils. Oil and coal producers get higher prices.", "রং ও টায়ার অপরিশোধিত তেল-ভিত্তিক কাঁচামাল ব্যবহার করে, OMC সব খরচ চাপাতে পারে না, এয়ারলাইনের জেট ফুয়েল, FMCG-র প্যাকেজিং ও তেল। তেল ও কয়লা উৎপাদক বেশি দাম পায়।")));
  if (g("food") != null && g("food") > 7) out.push(CF(-1, CL(`Food inflation ${num(g("food"), 1)}%`, `খাদ্য মুদ্রাস্ফীতি ${num(g("food"), 1)}%`), CL("Households spend more on food, less on other things.", "পরিবার খাবারে বেশি, অন্য জিনিসে কম খরচ করে।"), [], ["fmcg", "consumer"], CL("High food prices squeeze rural and lower-income budgets, slowing sales of soaps, snacks and discretionary items; they also keep RBI cautious.", "উঁচু খাদ্যমূল্য গ্রামীণ ও কম আয়ের বাজেট চেপে ধরে, সাবান, স্ন্যাকস ও শখের জিনিসের বিক্রি কমায়; RBI-কেও সতর্ক রাখে।")));
  if (g("infexp") != null && g("infexp") > 8) out.push(CF(-1, CL(`Households expect ${num(g("infexp"), 1)}% inflation`, `পরিবারের মুদ্রাস্ফীতি প্রত্যাশা ${num(g("infexp"), 1)}%`), CL("RBI must stay tough to anchor expectations.", "প্রত্যাশা বাঁধতে RBI-কে কড়া থাকতে হবে।"), [], ["realty", "nbfc"], CL("Expectations feed into wage and price demands, so RBI is less likely to cut rates.", "প্রত্যাশা মজুরি ও দামে ঢোকে, তাই RBI সুদ কমাতে কম আগ্রহী।")));
  if (g("cpmi") != null && g("cpmi") >= 55) out.push(CF(1, CL(`Composite PMI ${num(g("cpmi"), 1)} (services ${num(g("spmi"), 1)})`, `কম্পোজিট PMI ${num(g("cpmi"), 1)} (সার্ভিস ${num(g("spmi"), 1)})`), CL("Businesses report strong growth.", "ব্যবসা জোরালো বৃদ্ধি জানাচ্ছে।"), ["banks", "capgoods", "consumer"], [], CL("Broad-based expansion supports loan growth, capacity spending and consumer demand.", "সর্বব্যাপী সম্প্রসারণ ঋণ, বিনিয়োগ ও ভোক্তা চাহিদায় সাহায্য করে।")));
  const vch = P.veh && P.veh.p ? pctCh(P.veh.v, P.veh.p) : null, cch = P.cars && P.cars.p ? pctCh(P.cars.v, P.cars.p) : null;
  if ((vch ?? 0) > 8 || (cch ?? 0) > 8) out.push(CF(1, CL(`Vehicle sales up ${num(vch ?? cch, 1)}% month on month`, `গাড়ি বিক্রি মাসে ${num(vch ?? cch, 1)}% বেড়েছে`), CL("Strong buying, helped by the festive season.", "উৎসবের মরসুমে জোরালো কেনা।"), ["auto", "tyres", "autoanc"], [], CL("Higher vehicle sales lift carmakers and their parts and tyre suppliers.", "বেশি গাড়ি বিক্রি গাড়ি নির্মাতা ও যন্ত্রাংশ-টায়ার সরবরাহকারীকে তোলে।")));
  if ((g("cons") ?? 0) > 8 || (g("iip") ?? 0) > 8) out.push(CF(1, CL(`Construction +${num(g("cons") ?? 0, 1)}%, industry +${num(g("iip") ?? 0, 1)}%`, `নির্মাণ +${num(g("cons") ?? 0, 1)}%, শিল্প +${num(g("iip") ?? 0, 1)}%`), CL("Building and factory activity is booming.", "নির্মাণ ও কারখানা তেজি।"), ["cement", "steel", "power", "capgoods"], [], CL("Construction and factories consume cement, steel and power.", "নির্মাণ ও কারখানা সিমেন্ট, ইস্পাত, বিদ্যুৎ খায়।")));
  if (P.fdi && P.fdi.p && P.fdi.v < P.fdi.p * .7) out.push(CF(-1, CL(`FDI fell to $${num(P.fdi.v / 1000, 2)}B from $${num(P.fdi.p / 1000, 2)}B`, `FDI কমে $${num(P.fdi.v / 1000, 2)}B`), CL("Less long-term foreign money is coming in.", "দীর্ঘমেয়াদি বিদেশি টাকা কম আসছে।"), ["it"], ["broad"], CL("With a current-account deficit, weaker FDI leaves the rupee more dependent on fickle portfolio flows.", "কারেন্ট অ্যাকাউন্ট ঘাটতির সাথে কম FDI রুপিকে অস্থির পোর্টফোলিও প্রবাহে নির্ভরশীল করে।")));
  if (g("spend") != null && P.spend.p && pctCh(g("spend"), P.spend.p) > 8) out.push(CF(1, CL(`Government spending ₹${num(g("spend") / 1e5, 2)} lakh cr so far this year`, `সরকারি খরচ ₹${num(g("spend") / 1e5, 2)} লক্ষ কোটি`), CL("The government is spending steadily, including on infrastructure.", "সরকার নিয়মিত খরচ করছে, পরিকাঠামোতেও।"), ["capgoods", "defence", "cement"], ["psub"], CL("Capex orders go to engineering, defence and rail companies; a bigger deficit means more government bonds, keeping yields high.", "মূলধনী খরচের অর্ডার যায় ইঞ্জিনিয়ারিং, প্রতিরক্ষা, রেলে; বড় ঘাটতি মানে বেশি সরকারি বন্ড, ইল্ড উঁচু থাকে।")));
  return out;
}
function cCompare() {
  const sel = ["IN", "US", "CN", "JP"], v = sel.map(c => { const p = ecoComposite(c).pts; return [c, p.length ? p[p.length - 1][1] : null, p.length > 12 ? p[p.length - 1][1] - p[p.length - 13][1] : null]; }).filter(x => x[1] != null).sort((a, b) => b[1] - a[1]);
  const out = [], rk = v.findIndex(x => x[0] === "IN"), cn = v.find(x => x[0] === "CN"), us = v.find(x => x[0] === "US"), jp = v.find(x => x[0] === "JP"), inn = v.find(x => x[0] === "IN");
  if (inn) out.push(CF(rk <= 1 ? 1 : -1, CL(`India ranks #${rk + 1} of ${v.length} on the overall index (${num(inn[1], 1)})`, `সামগ্রিক সূচকে ভারত ${v.length}-এর মধ্যে #${rk + 1} (${num(inn[1], 1)})`), CL(rk <= 1 ? "India looks stronger than most big economies." : "India is lagging the others.", rk <= 1 ? "ভারত বেশিরভাগ বড় অর্থনীতির চেয়ে শক্তিশালী।" : "ভারত পিছিয়ে।"),
    rk <= 1 ? ["banks", "consumer", "capgoods"] : [], rk <= 1 ? [] : ["banks", "consumer"], CL("Global funds allocate more to the economy with the best relative growth; domestic-demand sectors gain most.", "বৈশ্বিক ফান্ড আপেক্ষিক বৃদ্ধিতে সেরা অর্থনীতিতে বেশি টাকা দেয়; দেশীয় চাহিদার খাত সবচেয়ে লাভবান।")));
  if (cn && cn[2] != null) out.push(CF(cn[2] > 0 ? 1 : -1, CL(`China ${cn[2] > 0 ? "improving" : "weakening"} (${cn[2] > 0 ? "+" : ""}${num(cn[2], 1)} in a year)`, `চীন ${cn[2] > 0 ? "উন্নতি করছে" : "দুর্বল হচ্ছে"}`), CL(cn[2] > 0 ? "Better for global metal demand." : "Weaker global metal demand.", cn[2] > 0 ? "বৈশ্বিক ধাতু চাহিদার জন্য ভালো।" : "ধাতুর চাহিদা দুর্বল।"), cn[2] > 0 ? ["metals", "steel"] : [], cn[2] > 0 ? [] : ["metals", "steel"], CL("Indian metal stocks track Chinese demand through global prices.", "ভারতীয় ধাতু শেয়ার বৈশ্বিক দামের মাধ্যমে চীনা চাহিদা অনুসরণ করে।")));
  if (us && inn && us[1] > inn[1]) out.push(CF(-1, CL("US is outperforming India on the index", "সূচকে আমেরিকা ভারতের চেয়ে এগিয়ে"), CL("Money tends to flow toward the US and the dollar.", "টাকা আমেরিকা ও ডলারের দিকে যায়।"), ["it"], ["broad"], CL("Relative US strength supports the dollar and pulls FII money out of emerging markets.", "আমেরিকার আপেক্ষিক শক্তি ডলারকে তোলে ও উদীয়মান বাজার থেকে FII টাকা টানে।")));
  if (jp && jp[1] >= 105) out.push(CF(0, CL(`Japan unusually strong (${num(jp[1], 1)})`, `জাপান অস্বাভাবিক শক্তিশালী (${num(jp[1], 1)})`), CL("Pushes the Bank of Japan to keep raising rates.", "BoJ-কে সুদ বাড়াতে চাপ দেয়।"), ["auto"], ["broad"], CL("A stronger Japan supports Japanese investment in Indian autos, but rising Japanese rates raise the risk of a yen carry-trade unwind.", "শক্তিশালী জাপান ভারতীয় অটোতে বিনিয়োগে সাহায্য করে, তবে উঁচু জাপানি সুদে ক্যারি-ট্রেড ভাঙার ঝুঁকি বাড়ে।")));
  return out;
}
function conclusionBox(items, title) {
  if (!items.length) return "";
  const tot = items.reduce((s, x) => s + x.w, 0), tone = tot >= 2 ? ["up", {en: "Mostly positive", bn: "মূলত ইতিবাচক"}] : tot <= -2 ? ["dn", {en: "Mostly negative / cautious", bn: "মূলত নেতিবাচক / সতর্ক"}] : ["warn", {en: "Mixed", bn: "মিশ্র"}];
  const agg = {}; for (const x of items) { for (const s of x.pos) agg[s] = (agg[s] || 0) + 1; for (const s of x.neg) agg[s] = (agg[s] || 0) - 1; }
  const best = Object.entries(agg).filter(e => e[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 5), worst = Object.entries(agg).filter(e => e[1] < 0).sort((a, b) => a[1] - b[1]).slice(0, 5);
  const chip = (k, cls) => `<span class="scchip ${cls}" title="${esc(SEC[k][1])}">${ws(SEC[k][0])}</span>`;
  return `<div class="card concl"><div class="sh">🧠 ${ws(title)} <span class="fst ph-${tone[0]} ${tone[0] === "up" ? "back" : ""}">${ws(tone[1])}</span></div>
  <div class="cnet"><div><small>🟢 ${Ws("Sectors helped most", "সবচেয়ে উপকৃত খাত")}</small>${best.map(([k]) => chip(k, "pos")).join("") || "—"}</div><div><small>🔴 ${Ws("Sectors hurt most", "সবচেয়ে ক্ষতিগ্রস্ত খাত")}</small>${worst.map(([k]) => chip(k, "neg")).join("") || "—"}</div></div>
  ${items.map(x => `<div class="citem ${x.w > 0 ? "cpos" : x.w < 0 ? "cneg" : ""}"><div class="csig">${x.w > 0 ? "🟢" : x.w < 0 ? "🔴" : "🟡"} <b>${ws(x.sig)}</b></div><div class="cmean">${W(x.mean.en, x.mean.bn)}</div>
    ${x.pos.length ? `<div class="cimp"><span class="up">▲ ${Ws("Positive", "ইতিবাচক")}:</span> ${x.pos.map(k => `<b>${ws(SEC[k][0])}</b> <small class="ev-t">(${esc(SEC[k][1])})</small>`).join(" · ")}</div>` : ""}
    ${x.neg.length ? `<div class="cimp"><span class="dn">▼ ${Ws("Negative", "নেতিবাচক")}:</span> ${x.neg.map(k => `<b>${ws(SEC[k][0])}</b> <small class="ev-t">(${esc(SEC[k][1])})</small>`).join(" · ")}</div>` : ""}
    <div class="cwhy">💡 <b>${Ws("Core reason", "মূল কারণ")}:</b> ${W(x.why.en, x.why.bn)}</div></div>`).join("")}
  <p class="ev-t" style="margin:8px 0 0">${Ws("Built automatically from the latest figures on this page using standard cause-and-effect links, so it updates when the data changes. Stock names are examples of each sector. Prices also depend on valuations, company results and news. For study, not investment advice.", "এই পাতার সর্বশেষ সংখ্যা থেকে প্রচলিত কারণ-ফল সম্পর্ক ধরে স্বয়ংক্রিয়ভাবে তৈরি, তাই ডেটা বদলালে বদলায়। শেয়ারের নাম খাতের উদাহরণ মাত্র। দাম মূল্যায়ন, কোম্পানির ফল ও খবরের উপরও নির্ভর করে। পড়াশোনার জন্য, বিনিয়োগ পরামর্শ নয়।")}</p></div>`;
}

/* ---------------- Fiscal report monitor (ICRA, Dec 2026) ---------------- */
const RPT = {
  title: L2("Budget may overshoot by ₹1.5 lakh crore — what it means for stocks", "সরকারের বাজেটে দেড় লক্ষ কোটি টাকার অতিরিক্ত ঘাটতির আশঙ্কা — শেয়ার বাজারে প্রভাব"),
  src: L2("Based on an ICRA report (shared 4 Dec 2026). Figures are for Apr–Oct of the financial year.", "ICRA-এর রিপোর্টের ভিত্তিতে (৪ ডিসেম্বর ২০২৬ শেয়ার করা)। সংখ্যাগুলো অর্থবর্ষের এপ্রিল–অক্টোবরের।"),
  deficit: [[L2("Fiscal deficit Apr–Oct 2025", "রাজকোষ ঘাটতি এপ্রিল–অক্টোবর ২০২৫"), 8.3], [L2("Fiscal deficit Apr–Oct 2026", "রাজকোষ ঘাটতি এপ্রিল–অক্টোবর ২০২৬"), 9.5]],
  defGrowth: 15.7, targetUsed: 56.3,
  flows: [[L2("Revenue receipts", "রাজস্ব আয়"), 18.7, 5.9], [L2("Revenue expenditure", "রাজস্ব ব্যয়"), 22.0, 9.6], [L2("Capital expenditure (capex)", "মূলধনী ব্যয়"), 7.0, 14.1], [L2("Gross tax collection", "মোট কর আদায়"), 22.8, 7.8]],
  taxes: [[L2("Customs duty", "কাস্টমস ডিউটি"), 27.7, L2("higher import duty on gold & silver", "সোনা-রুপোর আমদানি শুল্ক বৃদ্ধি")], [L2("GST", "GST"), 18.3, L2("strong consumption", "জোরালো ভোগ")],
    [L2("Corporate tax", "কর্পোরেট ট্যাক্স"), 17.7, L2("healthy company profits", "কোম্পানির ভালো মুনাফা")], [L2("Personal income tax", "ব্যক্তিগত আয়কর"), 5.2, L2("slower than expected", "প্রত্যাশার চেয়ে ধীর")],
    [L2("Excise duty", "এক্সাইজ ডিউটি"), -21.1, L2("cut on petrol & diesel", "পেট্রোল-ডিজেলে শুল্ক কমানো")]],
  stress: [[L2("Extra fertiliser subsidy", "অতিরিক্ত সার ভর্তুকি"), 1.05], [L2("Extra fuel subsidy", "অতিরিক্ত জ্বালানি ভর্তুকি"), .50], [L2("Lower dividends from oil PSUs", "তেল কোম্পানি থেকে কম ডিভিডেন্ড"), .15],
    [L2("Shortfall in direct taxes", "প্রত্যক্ষ কর থেকে কম আয়"), .20], [L2("Shortfall in excise duty", "এক্সাইজ ডিউটি থেকে কম আয়"), 1.10]],
  offsets: [[L2("Extra customs duty on gold & silver", "সোনা-রুপোর অতিরিক্ত আমদানি শুল্ক"), .50], [L2("Economic Stabilisation Fund", "ইকোনমিক স্ট্যাবিলাইজেশন ফান্ড"), 1.00]],
  gap: 1.5, gapGdp: .4, target: [4.4, 4.5],
  war: [L2("Higher international crude prices", "আন্তর্জাতিক বাজারে অপরিশোধিত তেলের দাম বৃদ্ধি"), L2("Extra fuel subsidy needed", "জ্বালানিতে অতিরিক্ত ভর্তুকি"), L2("Costlier fertiliser production and imports", "সার উৎপাদন ও আমদানির খরচ বৃদ্ধি"),
    L2("Lower dividends from state oil companies", "সরকারি তেল কোম্পানি থেকে কম ডিভিডেন্ড"), L2("Revenue lost from fuel tax cuts", "জ্বালানির কর কমানোয় রাজস্ব ক্ষতি")],
  capex: [[L2("Capital transfers to states", "রাজ্যগুলিকে মূলধনী অর্থ"), 53.9], [L2("Railways", "রেলওয়ে"), 28.2], [L2("Defence", "প্রতিরক্ষা"), 2.4], [L2("Roads & highways", "সড়ক ও মহাসড়ক"), -1.2]],
  capexNote: L2("About 90% of the rise in capex came from railways and transfers to states.", "মূলধনী ব্যয় বৃদ্ধির প্রায় ৯০% এসেছে রেলওয়ে ও রাজ্যগুলিকে অর্থ প্রদান থেকে।"),
  sectors: [[L2("Railways", "রেলওয়ে"), ["RVNL", "IRCON", "RAILTEL", "IRFC"], L2("pressure on new projects and funding", "নতুন প্রকল্প ও অর্থায়নে চাপ"), "rail"],
    [L2("Infrastructure", "পরিকাঠামো"), ["LT", "NCC", "HCC"], L2("fewer new orders", "নতুন অর্ডার কমার আশঙ্কা"), "infra"], [L2("Roads & highways", "সড়ক ও মহাসড়ক"), ["KNRCON", "PNCINFRA"], L2("fewer tenders", "টেন্ডার কমার আশঙ্কা"), "road"],
    [L2("Defence", "প্রতিরক্ষা"), ["HAL", "BEL", "BDL"], L2("slower new government orders", "নতুন সরকারি বরাতে প্রভাব"), "def"], [L2("Capital goods", "ক্যাপিটাল গুডস"), ["BHEL", "SIEMENS", "ABB"], L2("pressure on capital investment", "মূলধনী বিনিয়োগে চাপ"), "cap"],
    [L2("Cement", "সিমেন্ট"), ["ULTRACEMCO", "ACC", "AMBUJACEM"], L2("weaker construction demand", "নির্মাণনির্ভর চাহিদায় চাপ"), "cem"], [L2("Construction equipment", "নির্মাণ যন্ত্র"), ["ACE", "BEML"], L2("lower machinery demand", "যন্ত্রপাতির চাহিদায় প্রভাব"), "ce"]],
  relief: [L2("The government may not need extra borrowing beyond plan.", "সরকারকে পরিকল্পনার বাইরে অতিরিক্ত ঋণ নিতে না-ও হতে পারে।"), L2("₹2.7 lakh crore has come into PPF and other small savings schemes — about 55% more than last year.", "PPF ও অন্যান্য স্মল সেভিংসে ₹২.৭ লক্ষ কোটি জমা — গত বছরের চেয়ে প্রায় ৫৫% বেশি।"),
    L2("10-year G-sec yield was 7.31% on 30 Nov; ICRA expects 7.25–7.40% in the short term.", "৩০ নভেম্বর ১০ বছরের বন্ড ইল্ড ছিল ৭.৩১%; ICRA-র অনুমান স্বল্পমেয়াদে ৭.২৫–৭.৪০%।"), L2("Without extra borrowing, pressure on interest rates and liquidity stays limited.", "অতিরিক্ত ঋণ না লাগলে সুদ ও তারল্যের উপর চাপ সীমিত থাকবে।")],
  lessons: [L2("GDP growth does not mean every sector does well.", "GDP বাড়লেই সব সেক্টর ভালো করবে, এমন নয়।"), L2("Follow where the government is spending.", "সরকার কোথায় টাকা খরচ করছে বুঝুন।"), L2("Lower government spending can hit related companies' future earnings.", "সরকারি ব্যয় কমলে সংশ্লিষ্ট কোম্পানির আয় ও মুনাফা প্রভাবিত হয়।"),
    L2("Policy hints at the next sector rotation.", "সরকারি নীতি থেকে ভবিষ্যৎ সেক্টর রোটেশনের ধারণা পাওয়া যায়।"), L2("Use macro analysis alongside technical analysis.", "টেকনিক্যালের পাশাপাশি ম্যাক্রো বিশ্লেষণ জরুরি।")],
  chain: L2("Government spending → new corporate orders → higher revenue → higher profit → better valuation.", "সরকারি ব্যয় → নতুন কর্পোরেট অর্ডার → রাজস্ব বৃদ্ধি → মুনাফা বৃদ্ধি → মূল্যায়নে ইতিবাচক প্রভাব।")};
function L2(en, bn) { return {en, bn}; }
const FISC = {scen: "cut"};
const lc = v => "₹" + num(v, 2) + " " + Ws("lakh cr", "লক্ষ কোটি");
function hbar(rows, fmt, max) {  // rows [[label, value, note?]]
  const m = max || Math.max(...rows.map(r => Math.abs(r[1])));
  return rows.map(([l, v, n]) => `<div class="bdrow"><div class="bdn" title="${esc(ws(l))}">${ws(l)}${n ? ` <small class="ev-t">${typeof n === "object" ? ws(n) : ""}</small>` : ""}</div><div class="bdb"><i style="width:${Math.max(2, Math.abs(v) / m * 100)}%;${v < 0 ? "background:var(--dn)" : ""}"></i></div><div class="bdv ${v < 0 ? "dn" : ""}">${fmt(v)}</div></div>`).join("");
}
function fiscalView() {
  const R = RPT, P = (D.eco && D.eco.countries.IN.pulse) || {}, pr = id => (D.prices || []).find(p => p.id === id);
  const fd = P.fisc, rv = P.rev, sp = P.spend, y = P.y10, br = pr("brent");
  const stressT = R.stress.reduce((s, x) => s + x[1], 0), offT = R.offsets.reduce((s, x) => s + x[1], 0);
  const stat = (ok, t) => `<span class="fst ${ok === true ? "back" : ok === false ? "dn-b" : "ph-warn"}">${t}</span>`;
  const mon = [
    [Ws("Fiscal deficit, Apr to date", "রাজকোষ ঘাটতি, এপ্রিল থেকে"), lc(9.5) + " (Oct)", fd ? lc(-fd.v / 1e5) + ` <small class="ev-t">${perL(fd.r)}</small>` : "—", fd ? (fd.r > "2026-10" ? stat(null, Ws("new month — compare", "নতুন মাস — তুলনা করুন")) : stat(true, Ws("matches report", "রিপোর্টের সাথে মিলছে"))) : "", "government-budget-value"],
    [Ws("Govt. revenue, Apr to date", "সরকারি আয়, এপ্রিল থেকে"), lc(18.7) + " " + Ws("(revenue receipts)", "(রাজস্ব আয়)"), rv ? lc(rv.v / 1e5) + ` <small class="ev-t">${Ws("total receipts", "মোট আয়")} · ${perL(rv.r)}</small>` : "—", "", "government-revenues"],
    [Ws("Govt. spending, Apr to date", "সরকারি খরচ, এপ্রিল থেকে"), lc(29.0) + " " + Ws("(revenue + capex)", "(রাজস্ব + মূলধনী)"), sp ? lc(sp.v / 1e5) + ` <small class="ev-t">${perL(sp.r)}</small>` : "—", "", "fiscal-expenditure"],
    [Ws("10-year G-sec yield", "১০ বছরের বন্ড ইল্ড"), "7.31% → ICRA 7.25–7.40%", y ? num(y.v, 2) + `% <small class="ev-t">${y.r}</small>` : "—", y ? (y.v < 7.25 ? stat(true, Ws("below range — easing", "সীমার নিচে — স্বস্তি")) : y.v <= 7.40 ? stat(true, Ws("inside ICRA range", "ICRA সীমার মধ্যে")) : stat(false, Ws("above range — stress", "সীমার উপরে — চাপ"))) : "", "government-bond-yield"],
    [Ws("Brent crude (subsidy pressure)", "ব্রেন্ট ক্রুড (ভর্তুকির চাপ)"), Ws("high — war in West Asia", "উঁচু — পশ্চিম এশিয়ায় যুদ্ধ"), br ? "$" + num(br.price, 2) + ` <small class="${br.pct >= 0 ? "up" : "dn"}">${br.pct >= 0 ? "▲" : "▼"} ${num(Math.abs(br.pct), 2)}%</small>` : "—", br ? (br.price > 85 ? stat(false, Ws("subsidy bill rising", "ভর্তুকি বাড়ছে")) : br.price < 70 ? stat(true, Ws("relief", "স্বস্তি")) : stat(null, Ws("watch", "নজর"))) : "", "brent-crude-oil"]];
  const scen = FISC.scen === "cut" ? {t: Ws("Scenario 1 — government cuts capex", "পরিস্থিতি ১ — সরকার Capex কমালে"), pts: [Ws("New infrastructure projects slow down", "নতুন পরিকাঠামো প্রকল্পের গতি কমতে পারে"), Ws("Fewer government tenders and new orders", "সরকারি টেন্ডার ও নতুন অর্ডার কমতে পারে"), Ws("Future revenue of rail, defence and construction firms under pressure", "রেল, প্রতিরক্ষা ও নির্মাণ সংস্থার ভবিষ্যৎ আয়ে চাপ"), Ws("Valuations of these companies can fall", "এই কোম্পানিগুলোর মূল্যায়নে চাপ")], tone: "dn"}
    : {t: Ws("Scenario 2 — capex kept unchanged", "পরিস্থিতি ২ — Capex অপরিবর্তিত রাখলে"), pts: [Ws("Infrastructure build-out keeps its pace", "পরিকাঠামো উন্নয়নের গতি বজায় থাকবে"), Ws("Order flow continues for project-linked companies", "সরকারি প্রকল্পনির্ভর কোম্পানির বৃদ্ধি বজায় থাকবে"), Ws("Other revenue-spending areas (subsidies, schemes) get squeezed", "অন্যান্য রাজস্ব ব্যয়নির্ভর খাতে চাপ")], tone: "up"};
  const nse = s => `<a class="tlink" href="https://www.nseindia.com/get-quotes/equity?symbol=${encodeURIComponent(s)}" target="_blank" rel="noopener">${s}</a>`;
  const TE = s => `https://tradingeconomics.com/${s.startsWith("brent") ? "commodity/brent-crude-oil" : "india/" + s}`;
  return `<div class="card esum"><div class="sh">🏛 ${ws(R.title)}</div><p class="ev-t" style="margin:2px 0 8px">${ws(R.src)}</p>
  <div class="ekpis"><div class="ekpi"><small>${Ws("Deficit Apr–Oct 2026", "ঘাটতি এপ্রিল–অক্টো ২০২৬")}</small><b>${lc(9.5)}</b><span class="dn">▲ ${R.defGrowth}% YoY</span></div>
  <div class="ekpi"><small>${Ws("Full-year target used", "বার্ষিক লক্ষ্যের ব্যবহার")}</small><b>${R.targetUsed}%</b><span class="mut">${Ws("in 7 of 12 months", "১২-র মধ্যে ৭ মাসে")}</span></div>
  <div class="ekpi"><small>${Ws("Possible overshoot", "সম্ভাব্য অতিরিক্ত ঘাটতি")}</small><b class="dn">${lc(R.gap)}</b><span class="mut">≈ ${R.gapGdp}% ${Ws("of GDP", "GDP-র")}</span></div>
  <div class="ekpi"><small>${Ws("Likely full-year deficit", "সম্ভাব্য বার্ষিক ঘাটতি")}</small><b>${R.target[0]}–${R.target[1]}%</b><span class="mut">${Ws("of GDP, if other spending is cut", "GDP-র, অন্য ব্যয় কমালে")}</span></div></div>
  <div class="tprog"><div style="width:${R.targetUsed}%"></div><span>${R.targetUsed}% ${Ws("of target used", "লক্ষ্য ব্যবহৃত")}</span><i style="left:${7 / 12 * 100}%" title="${Ws("normal pace (7/12)", "স্বাভাবিক গতি (৭/১২)")}"></i></div>
  <p class="ev-t">${Ws("The marker shows the normal pace (7 of 12 months = 58%). Being slightly under it hides the subsidy and tax pressure still to come.", "চিহ্নটি স্বাভাবিক গতি (১২-র মধ্যে ৭ মাস = ৫৮%)। সামান্য নিচে থাকলেও সামনে ভর্তুকি ও করের চাপ বাকি।")}</p></div>

  <div class="card" style="overflow-x:auto"><div class="sh">📡 ${Ws("Live monitor — report vs latest data", "লাইভ মনিটর — রিপোর্ট বনাম সর্বশেষ ডেটা")}</div><table class="hist"><thead><tr><th></th><th>${Ws("Report", "রিপোর্ট")}</th><th>${Ws("Latest", "সর্বশেষ")}</th><th></th></tr></thead><tbody>${mon.map(([n, a, b, st, l]) => `<tr><td><a class="tlink" href="${TE(l)}" target="_blank" rel="noopener">${n} ↗</a></td><td>${a}</td><td><b>${b}</b></td><td>${st}</td></tr>`).join("")}</tbody></table>
  <div class="upd">${Ws("Latest values update automatically (Trading Economics, hourly). The November fiscal data comes out around 31 December — check whether the deficit keeps growing faster than last year.", "সর্বশেষ মান স্বয়ংক্রিয়ভাবে আপডেট হয় (Trading Economics, প্রতি ঘণ্টায়)। নভেম্বরের রাজকোষ ডেটা আসবে ৩১ ডিসেম্বরের কাছাকাছি — ঘাটতি গত বছরের চেয়ে দ্রুত বাড়ছে কিনা দেখুন।")}</div></div>

  <div class="egrid">
  <div class="card ecard"><div class="sh">💸 ${Ws("Income vs spending (Apr–Oct 2026)", "আয় বনাম ব্যয় (এপ্রিল–অক্টো ২০২৬)")}</div>${hbar(R.flows.map(([l, v, g]) => [l, v, L2(`+${g}% YoY`, `+${g}% YoY`)]), v => lc(v))}
  <p class="ev-t">${Ws("Spending (revenue +9.6%, capex +14.1%) is rising faster than income (+5.9%) — that is why the gap widens.", "ব্যয় (রাজস্ব +৯.৬%, মূলধনী +১৪.১%) আয়ের (+৫.৯%) চেয়ে দ্রুত বাড়ছে — তাই ঘাটতি বাড়ছে।")}</p></div>
  <div class="card ecard"><div class="sh">🧾 ${Ws("Tax collection growth", "কর আদায়ের বৃদ্ধি")} <small class="ev-t">${Ws("total ₹22.8 lakh cr, +7.8%", "মোট ₹২২.৮ লক্ষ কোটি, +৭.৮%")}</small></div>${hbar(R.taxes, v => (v > 0 ? "+" : "") + num(v, 1) + "%")}
  <p class="ev-t">${Ws("Tax income may fall up to ₹1 lakh cr short of the budget target.", "বাজেটের লক্ষ্যের তুলনায় কর আদায় ₹১ লক্ষ কোটি পর্যন্ত কম হতে পারে।")}</p></div>
  <div class="card ecard"><div class="sh">⚠️ ${Ws("Extra pressure on the budget", "বাজেটের উপর অতিরিক্ত চাপ")}</div>${hbar(R.stress, v => lc(v))}
  <div class="bdrow"><div class="bdn"><b>${Ws("Total pressure", "মোট চাপ")}</b></div><div></div><div class="bdv dn">${lc(stressT)}</div></div>
  ${R.offsets.map(([l, v]) => `<div class="bdrow"><div class="bdn">− ${ws(l)}</div><div></div><div class="bdv up">−${lc(v)}</div></div>`).join("")}
  <div class="bdrow"><div class="bdn"><b>${Ws("Remaining gap", "অবশিষ্ট ঘাটতি")}</b></div><div></div><div class="bdv dn"><b>${lc(stressT - offT)}</b> <small class="ev-t">≈ ${R.gapGdp}% GDP</small></div></div></div>
  <div class="card ecard"><div class="sh">🌍 ${Ws("How the West Asia war hits the budget", "পশ্চিম এশিয়ার যুদ্ধ বাজেটে কীভাবে প্রভাব ফেলছে")}</div><ul class="eanal">${R.war.map(x => `<li>${ws(x)}</li>`).join("")}</ul></div>
  <div class="card ecard"><div class="sh">🏗 ${Ws("Where government capex is growing", "কোথায় সরকারি মূলধনী ব্যয় বাড়ছে")}</div>${hbar(R.capex, v => (v > 0 ? "+" : "") + num(v, 1) + "%")}<p class="ev-t">${ws(R.capexNote)}</p></div>
  <div class="card ecard"><div class="sh">🛡 ${Ws("Relief for markets", "বাজারের জন্য স্বস্তি")}</div><ul class="eanal">${R.relief.map(x => `<li class="ppos">${ws(x)}</li>`).join("")}</ul></div></div>

  <div class="card"><div class="erow"><div class="sh" style="margin:0">🔀 ${Ws("Two paths for the government", "সরকারের সামনে দুটি পথ")}</div><div class="chips" style="margin:0"><button class="chip" aria-pressed="${FISC.scen === "cut"}" data-fisc="cut">${Ws("Capex cut", "Capex কমালে")}</button><button class="chip" aria-pressed="${FISC.scen === "keep"}" data-fisc="keep">${Ws("Capex kept", "Capex রাখলে")}</button></div></div>
  <div class="citem ${scen.tone === "dn" ? "cneg" : "cpos"}"><b>${scen.t}</b><ul class="eanal">${scen.pts.map(x => `<li>${x}</li>`).join("")}</ul></div></div>

  <div class="card" style="overflow-x:auto"><div class="sh">📉 ${Ws("Sectors to watch if capex is cut", "Capex কমালে যে সেক্টরে নজর রাখবেন")}</div><table class="hist"><thead><tr><th>${Ws("Sector", "সেক্টর")}</th><th>${Ws("Companies", "কোম্পানি")}</th><th>${Ws("Possible impact", "সম্ভাব্য প্রভাব")}</th></tr></thead><tbody>${R.sectors.map(([s, st, im]) => `<tr><td><b>${ws(s)}</b></td><td>${st.map(nse).join(", ")}</td><td class="dn">${ws(im)}</td></tr>`).join("")}</tbody></table>
  <p class="ev-t">${Ws("Actual impact depends on each company's dependence on government orders, its current order book and private-sector demand. Tap a name for its NSE quote.", "প্রভাব নির্ভর করবে সরকারি অর্ডারে নির্ভরতা, বর্তমান অর্ডার বুক ও বেসরকারি চাহিদার উপর। NSE দর দেখতে নাম চাপুন।")}</p></div>

  <div class="card"><div class="sh">👀 ${Ws("Trader's watchlist", "ট্রেডারের নজর তালিকা")}</div><div class="wlist">${[[Ws("Monthly fiscal deficit", "মাসিক রাজকোষ ঘাটতি"), TE("government-budget-value")], [Ws("Govt. capex growth", "সরকারি capex বৃদ্ধি"), TE("fiscal-expenditure")], [Ws("Crude oil price", "ক্রুড তেলের দাম"), TE("brent-crude-oil")], [Ws("India 10Y bond yield", "১০ বছরের বন্ড ইল্ড"), TE("government-bond-yield")],
    [Ws("Order inflow of PSU firms", "সরকারি সংস্থার নতুন অর্ডার"), ""], [Ws("Number of new govt. tenders", "নতুন সরকারি টেন্ডার"), ""], [Ws("Fertiliser & fuel subsidy", "সার ও জ্বালানি ভর্তুকি"), ""], [Ws("Quarterly management commentary", "ত্রৈমাসিক ম্যানেজমেন্ট মন্তব্য"), ""], [Ws("Sector allocations in the Union Budget (1 Feb)", "কেন্দ্রীয় বাজেটে বরাদ্দ (১ ফেব্রুয়ারি)"), ""]]
    .map(([t, u]) => `<div>${u ? `<a class="tlink" href="${u}" target="_blank" rel="noopener">${t} ↗</a> <span class="badge live">${Ws("tracked", "ট্র্যাক হচ্ছে")}</span>` : t}</div>`).join("")}</div></div>

  <div class="card concl"><div class="sh">🎯 ${Ws("Key message for retail traders", "রিটেল ট্রেডারদের জন্য বার্তা")}</div><ul class="eanal">${R.lessons.map(x => `<li>${ws(x)}</li>`).join("")}</ul>
  <div class="citem cpos"><b>${ws(R.chain)}</b></div><p class="ev-t">${Ws("A regular trader sees the price move on the chart; a skilled trader also understands the economic reason behind it. For study, not investment advice.", "একজন সাধারণ ট্রেডার চার্টে দামের পরিবর্তন দেখেন; দক্ষ ট্রেডার তার পিছনের অর্থনৈতিক কারণও বোঝেন। পড়াশোনার জন্য, বিনিয়োগ পরামর্শ নয়।")}</p></div>`;
}

/* ---------------- data status: every figure by release frequency ---------------- */
const DST = {c: "all", late: false};
const FREQ = [["d", {en: "Daily", bn: "দৈনিক"}, 4], ["w", {en: "Weekly", bn: "সাপ্তাহিক"}, 14], ["m", {en: "Monthly", bn: "মাসিক"}, 62], ["b", {en: "Every 2 months (RBI)", bn: "প্রতি ২ মাসে (RBI)"}, 80],
  ["q", {en: "Quarterly", bn: "ত্রৈমাসিক"}, 125], ["y", {en: "Yearly", bn: "বার্ষিক"}, 540]];
const DUE_IN = {cpi: 12, food: 12, wpi: 14, wpif: 14, wpifood: 14, exp: 15, imp: 15, bal: 15, mpmi: 1, spmi: 3, cpmi: 3, cars: 10, veh: 10, iip: 28, mfg: 28, cons: 28, elec: 20, steel: 20, fisc: 31, rev: 31, spend: 31, retail: 25};
function periodEnd(k) {  // last day the figure covers
  if (/^\d{4}-\d{2}-\d{2}/.test(k)) return new Date(k.slice(0, 10) + "T00:00:00");
  if (/^\d{4}-Q\d$/.test(k)) { const q = +k.slice(-1); return new Date(+k.slice(0, 4), q * 3, 0); }
  if (/^\d{4}-\d{2}$/.test(k)) return new Date(+k.slice(0, 4), +k.slice(5, 7), 0);
  if (/^\d{4}$/.test(k)) return new Date(+k, 11, 31);
  return null;
}
const perTxt = k => !k ? "—" : /^\d{4}-\d{2}-\d{2}/.test(k) ? fmtT(k.slice(0, 10) + "T06:00:00Z", {day: "numeric", month: "short", year: "numeric"}) : /^\d{4}-Q\d$/.test(k) ? QM[+k.slice(-1) - 1] + " " + k.slice(0, 4) : /^\d{4}-\d{2}$/.test(k) ? MON3[+k.slice(5, 7) - 1] + " " + k.slice(0, 4) : k;
function nextDue(r) {
  if (r.f === "m" && /^\d{4}-\d{2}$/.test(r.k) && r.c === "IN" && DUE_IN[r.id]) {
    // figures for month n come out in the month after n (the fiscal accounts on its last day)
    const n = _ym(r.k, 1), dd = DUE_IN[r.id], y = +n.slice(0, 4), m = +n.slice(5, 7), fis = r.id === "fisc" || r.id === "rev" || r.id === "spend";
    return {k: n, d: fis ? new Date(y, m + 1, 0) : new Date(y, m, Math.min(dd, new Date(y, m + 1, 0).getDate()))};
  }
  if (r.f === "m" && /^\d{4}-\d{2}$/.test(r.k)) return {k: _ym(r.k, 1)};
  if (r.f === "q" && /^\d{4}-Q\d$/.test(r.k)) { const y = +r.k.slice(0, 4), q = +r.k.slice(-1); return {k: q === 4 ? `${y + 1}-Q1` : `${y}-Q${q + 1}`}; }
  return null;
}
function statusRows() {
  const rows = [], add = o => { if (o.v != null && o.k) rows.push(o); };
  const fmtU = (v, u) => u === "%" || u === "percent" ? num(v, 2) + "%" : (PF[u] ? PF[u](v) : num(v, Math.abs(v) >= 1000 ? 0 : 2) + (u && u.length <= 4 ? " " + u : ""));
  // daily market prices
  for (const p of D.prices || []) add({f: "d", c: /nifty|vix|usdinr|inr/i.test(p.id) ? "IN" : "GL", id: p.id, n: L2(p.name, p.name), v: p.price, p: p.price - (p.chg || 0), u: p.unit || "", k: (D.upd.prices || "").slice(0, 10), url: "", fmt: v => num(v, 2) + (p.unit ? " " + p.unit : "")});
  // India pulse (Trading Economics)
  const P = (D.eco && D.eco.countries.IN.pulse) || {}, PNAME = Object.fromEntries(PULSE_G.flatMap(g => g[2].map(r => [r[0], [r[1], r[3]]])));
  const PF2 = {y10: "d", ib: "d", dep: "w", m3: "w", repo: "b", cconf: "b", infexp: "b", gdebt: "y", gold: "q", extdebt: "q", remit: "q", capf: "q", cu: "q", bconf: "q"};
  for (const [id, x] of Object.entries(P)) { const nm = PNAME[id]; if (!nm) continue;
    add({f: PF2[id] || "m", c: "IN", id, n: nm[0], v: x.v, p: x.p, k: x.r, url: "https://tradingeconomics.com/india/" + nm[1], fmt: v => (PF[x.u] || (q => num(q, 2)))(v)}); }
  // India trade & BoP
  const T = D.trade;
  if (T) { const lst = (a) => a && a.length ? [a[a.length - 1], a[a.length - 2]] : [];
    for (const [id, a, f, n, sl] of [["exp", T.m.exp, "m", L2("Exports", "রপ্তানি"), "exports"], ["imp", T.m.imp, "m", L2("Imports", "আমদানি"), "imports"], ["bal", T.m.bal, "m", L2("Trade balance", "বাণিজ্য ব্যালান্স"), "balance-of-trade"],
      ["ca", T.q.ca, "q", L2("Current account", "কারেন্ট অ্যাকাউন্ট"), "current-account"], ["res", T.w.res, "w", L2("Forex reserves", "বৈদেশিক মুদ্রার রিজার্ভ"), "foreign-exchange-reserves"]]) {
      const [l, pv] = lst(a); if (l) add({f, c: "IN", id, n, v: l[1], p: pv && pv[1], k: l[0], url: "https://tradingeconomics.com/india/" + sl, fmt: bn$}); }
    if (T.bd && T.bd.exp_cat) add({f: "y", c: "IN", id: "bd", n: L2("Exports & imports by product and country", "পণ্য ও দেশভিত্তিক রপ্তানি-আমদানি"), v: T.bd.exp_cat.total, p: null, k: String(T.bd.exp_cat.year), url: "https://tradingeconomics.com/india/exports-by-category", fmt: v => bn$(v) + " " + Ws("exports", "রপ্তানি")}); }
  // US, China, Japan (and India GDP) from the country series
  const KEYS = {gdp: "q", cpi: "m", core: "m", unemp: "m", ip: "m", exp: "m", rate: "m", pmi: "m", y10: "m"};
  for (const c of ["IN", "US", "CN", "JP"]) { const C = D.eco && D.eco.countries[c]; if (!C) continue;
    for (const [key, f] of Object.entries(KEYS)) { if (c === "IN" && key !== "gdp") continue;
      const s = ecoSeries(C, key); if (s.length < 1) continue; const ind = ECO_IND.find(i => i[0] === key);
      add({f: c === "US" && key === "rate" ? "b" : f, c, id: key, n: ind[3], v: s[s.length - 1][1], p: s.length > 1 ? s[s.length - 2][1] : null, k: s[s.length - 1][0], url: ecoLinks(c, key)[0][1], fmt: v => num(v, 2) + (ind[4].startsWith("%") ? "%" : "")}); }
    const w = (C.a.NGDP_RPCH || []).filter(x => +x[0] <= yNow()); if (w.length) add({f: "y", c, id: "weo", n: L2("IMF outlook (GDP growth)", "IMF পূর্বাভাস (GDP বৃদ্ধি)"), v: w[w.length - 1][1], p: w.length > 1 ? w[w.length - 2][1] : null, k: w[w.length - 1][0], url: `https://www.imf.org/external/datamapper/NGDP_RPCH@WEO/${ECO_ISO[c]}`, fmt: v => num(v, 1) + "%"}); }
  // weekly US / energy data from the Data tab
  const WK = ["us_claims", "eia_crude", "eia_gas", "api_crude", "rig_count"];
  for (const d of D.data || []) { if (!WK.includes(d.id) && !d.id.startsWith("cot_") && d.id !== "us_nfp" && d.id !== "us_10y2y") continue;
    const nm = (DATA_INFO[d.id] && DATA_INFO[d.id].n) || L2(d.id, d.id);
    add({f: d.id === "us_10y2y" ? "d" : d.id === "us_nfp" ? "m" : "w", c: "US", id: d.id, n: nm, v: d.value, p: d.prev, k: String(d.date || "").slice(0, 10), url: d.url || "", fmt: v => num(v, Math.abs(v) >= 100 ? 1 : 3) + (d.unit ? " " + d.unit : "")}); }
  const now = new Date();
  for (const r of rows) { const pe = periodEnd(r.k), lim = FREQ.find(f => f[0] === r.f)[2]; r.age = pe ? Math.floor((now - pe) / 864e5) : null; r.late = r.age != null && r.age > lim; r.nx = nextDue(r); }
  return rows;
}

/* ---------- Key releases by country: PMI, jobs, CPI, core & headline inflation, GDP, policy rate, car sales ---------- */
const KR = {c: "IN"};
const KR_ROWS = [["mpmi", "🏭", {en: "PMI (Manufacturing)", bn: "PMI (ম্যানুফ্যাকচারিং)"}], ["spmi", "🛎", {en: "PMI (Services)", bn: "PMI (সার্ভিস)"}],
  ["jobs", "👷", c => c === "US" ? {en: "Jobs (NFP)", bn: "চাকরি (NFP)"} : {en: "Jobs — unemployment rate", bn: "চাকরি — বেকারত্বের হার"}], ["cpi", "🧾", {en: "CPI (index level)", bn: "CPI (সূচক মান)"}],
  ["core_mom", "🎯", {en: "Core inflation MoM", bn: "Core inflation MoM"}], ["core_yoy", "🎯", {en: "Core inflation YoY", bn: "Core inflation YoY"}],
  ["infl_mom", "🔥", {en: "Inflation MoM", bn: "Inflation MoM"}], ["infl_yoy", "🔥", {en: "Inflation YoY", bn: "Inflation YoY"}],
  ["gdp", "📊", c => c === "IN" ? {en: "GDP growth YoY (India publishes yearly growth)", bn: "GDP বৃদ্ধি YoY (ভারত বার্ষিক হার প্রকাশ করে)"} : {en: "GDP QoQ", bn: "GDP QoQ"}],
  ["rate", "🏦", c => ({en: {IN: "RBI repo rate", US: "Fed rate", CN: "PBoC loan prime rate", JP: "BoJ rate"}[c], bn: {IN: "RBI রেপো রেট", US: "Fed রেট", CN: "PBoC LPR", JP: "BoJ রেট"}[c]})],
  ["cars", "🚗", c => c === "US" ? {en: "Car sales (vehicle sales, annual rate)", bn: "গাড়ি বিক্রি (বার্ষিক হারে)"} : {en: "Car sales (registrations)", bn: "গাড়ি বিক্রি (রেজিস্ট্রেশন)"}]];
function krPer(per, key) {
  if (!per) return "";
  if (key === "rate") return Ws("decision ", "সিদ্ধান্ত ") + fmtT(per + "T12:00:00Z", {day: "numeric", month: "short", year: "numeric"});
  const q = per.match(/^(\d{4})-Q(\d)$/); if (q) return `Q${q[2]} ${q[1]}`;
  const m = per.match(/^(\d{4})-(\d\d)/); if (!m) return per;
  if (key === "gdp") return `Q${Math.ceil(+m[2] / 3)} ${m[1]}`;
  return MON3[+m[2] - 1] + " " + m[1];
}
function krNum(r, key, which) {
  const t = which === "v" ? r.vt : r.pt, v = which === "v" ? r.v : r.p;
  if (t) return esc(t);
  if (v == null) return "—";
  if (key === "cars" && Math.abs(v) >= 1000) return v.toLocaleString("en-IN");
  if (/_mom|_yoy|gdp|rate|jobs/.test(key) && key !== "jobs") return num(v, 2).replace(/\.?0+$/, "") + "%";
  return num(v, Math.abs(v) >= 100 ? 2 : 1);
}
function krWhen(ts) {
  if (!ts) return "";
  const ms = new Date(ts) - Date.now(), d = Math.floor(Math.abs(ms) / 864e5), h = Math.floor(Math.abs(ms) % 864e5 / 36e5), mi = Math.floor(Math.abs(ms) % 36e5 / 6e4);
  if (ms < 0) return "";
  return d ? Ws(`in ${d}d ${h}h`, `${d} দিন ${h} ঘণ্টা পরে`) : h ? Ws(`in ${h}h ${mi}m`, `${h} ঘণ্টা ${mi} মিনিট পরে`) : Ws(`in ${mi} min`, `${mi} মিনিট পরে`);
}
function keyRelCard() {
  const K = D.kr && D.kr.c; if (!K) return "";
  const c = ["IN", "US", "CN", "JP"].includes(DST.c) ? DST.c : KR.c, rows = K[c] || {}, now = Date.now();
  const chip = k => `<button class="chip" aria-pressed="${c === k}" data-krc="${k}">${ECO_CTRY[k].f} ${ws(ECO_CTRY[k])}</button>`;
  const dt = ts => fmtT(ts, {weekday: "short", day: "numeric", month: "short"}) + " · " + hm(ts) + " IST";
  const body = KR_ROWS.map(([k, ic, nm]) => { const r = rows[k] || {}, name = ws(typeof nm === "function" ? nm(c) : nm);
    if (r.na || r.v == null) return `<div class="krrow na"><div class="krn">${ic} ${name}</div><div class="ev-t">${Ws("Not published for this country on Trading Economics", "এই দেশের জন্য Trading Economics-এ প্রকাশিত হয় না")}</div></div>`;
    const nx = r.next ? new Date(r.next) : null, due = nx && nx <= now && now - nx < 2 * 864e5 && !(r.chg && new Date(r.chg) >= nx - 6e4), fresh = r.chg && now - new Date(r.chg) < 864e5;
    const today = nx && nx > now && nx - now < 864e5;
    const d = r.p != null ? r.v - r.p : null;
    return `<a class="krrow${fresh ? " fresh" : ""}${due ? " due" : ""}" href="${esc(r.url)}" target="_blank" rel="noopener">
      <div class="krn">${ic} ${name}${fresh ? ` <span class="krb new">🆕 ${Ws("new", "নতুন")}</span>` : ""}</div>
      <div class="krv"><span><small>${Ws("Previous", "আগের")}</small><b>${krNum(r, k, "p")}</b></span><span class="cur"><small>${Ws("Current", "বর্তমান")} · ${krPer(r.per, k)}</small><b>${krNum(r, k, "v")}${d == null || d === 0 ? "" : ` <i class="krar">${d > 0 ? "▲" : "▼"}</i>`}</b></span>${r.fc ? `<span><small>${Ws("Forecast", "পূর্বাভাস")}</small><b>${esc(r.fc)}</b></span>` : ""}</div>
      <div class="krt">${r.rel ? `<span>✅ ${Ws("Released", "প্রকাশ")} ${fmtT(r.rel, {day: "numeric", month: "short"})}</span>` : ""}${nx ? `<span class="${today ? "today" : ""}">⏭ ${Ws("Next", "পরের")}: ${r.nest ? "≈ " : ""}${r.nest ? fmtT(r.next, {day: "numeric", month: "short", year: "numeric"}) : dt(r.next)}${due ? ` · <b class="krb due">⏳ ${Ws("due — updating", "সময় হয়েছে — আপডেট হচ্ছে")}</b>` : ` · <b>${krWhen(r.next)}</b>`}</span>` : ""}</div></a>`; }).join("");
  return `<div class="card krcard"><div class="sh">📋 ${Ws("Key releases — previous, current & next date", "মূল প্রকাশ — আগের, বর্তমান ও পরের তারিখ")} <small class="ev-t">Trading Economics</small></div>
    <div class="chips">${["IN", "US", "CN", "JP"].map(chip).join("")}</div><div class="krgrid">${body}</div>
    <p class="ev-t">${Ws(`Checked again a couple of minutes after each release time, and every 6 hours otherwise (last check ${fmtT(D.kr.updated, {day: "numeric", month: "short", hour: "numeric", minute: "2-digit"})}). "≈" = estimated from the usual schedule. Times in IST. Tap a row to open it on Trading Economics.`, `প্রতিটি প্রকাশের সময়ের কয়েক মিনিট পরে আবার দেখা হয়, অন্য সময় প্রতি ৬ ঘণ্টায় (শেষ যাচাই ${fmtT(D.kr.updated, {day: "numeric", month: "short", hour: "numeric", minute: "2-digit"})})। "≈" = সাধারণ সূচি থেকে আনুমানিক। সময় ভারতীয়। সারিতে ট্যাপ করলে Trading Economics খুলবে।`)}</p></div>`;
}

function statusView() {
  const all = statusRows(), flag = {IN: "🇮🇳", US: "🇺🇸", CN: "🇨🇳", JP: "🇯🇵", GL: "🌐"};
  const rows = all.filter(r => (DST.c === "all" || r.c === DST.c) && (!DST.late || r.late));
  const nLate = all.filter(r => r.late).length, srv = [[Ws("Prices", "দাম"), D.upd.prices], [Ws("Economy", "অর্থনীতি"), D.eco && D.eco.updated], [Ws("Trade & BoP", "বাণিজ্য"), D.trade && D.trade.updated], [Ws("Weekly data", "সাপ্তাহিক ডেটা"), D.upd.data], [Ws("Futures", "ফিউচার"), D.fut && (D.fut.live_ts || D.fut.updated)]];
  const tm = t => t ? fmtT(t, {day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true}) : "—";
  const chip = (k, l) => `<button class="chip" aria-pressed="${DST.c === k}" data-dst="${k}">${l}</button>`;
  return keyRelCard() + `<div class="card esum"><div class="erow"><div><div class="sh" style="margin:0">📅 ${Ws("Data status — every figure, current vs previous", "ডেটা স্ট্যাটাস — প্রতিটি সংখ্যা, বর্তমান বনাম আগের")}</div><small class="ev-t">${all.length} ${Ws("figures", "টি সংখ্যা")} · ${nLate ? `<span class="stale">${nLate} ${Ws("look late", "দেরিতে")}</span>` : `<span class="fresh">${Ws("all current", "সব সাম্প্রতিক")}</span>`} · ${Ws("you checked", "আপনি দেখেছেন")} ${tm(D.checked)}</small></div>
  <button class="chip refbtn" data-dsref="1">↻ ${Ws("Refresh data", "ডেটা রিফ্রেশ")}</button></div>
  <div class="srvt">${srv.map(([n, t]) => `<span>${n}: <b>${tm(t)}</b></span>`).join("")}</div>
  <p class="ev-t" style="margin:4px 0 0">${Ws("The server collects new data every hour (futures every 5 minutes in market hours). Refresh loads the newest copy straight away.", "সার্ভার প্রতি ঘণ্টায় নতুন ডেটা আনে (বাজার চলাকালীন ফিউচার প্রতি ৫ মিনিটে)। রিফ্রেশ চাপলে সঙ্গে সঙ্গে সর্বশেষ কপি লোড হয়।")}</p></div>
  <div class="chips">${chip("all", Ws("All", "সব"))}${chip("IN", "🇮🇳 " + Ws("India", "ভারত"))}${chip("US", "🇺🇸 US")}${chip("CN", "🇨🇳 " + Ws("China", "চীন"))}${chip("JP", "🇯🇵 " + Ws("Japan", "জাপান"))}${chip("GL", "🌐 " + Ws("Markets", "বাজার"))}<button class="chip" aria-pressed="${DST.late}" data-dslate="1">⚠ ${Ws("Only late", "শুধু দেরিতে")}</button></div>
  ${FREQ.map(([f, name]) => { const rs = rows.filter(r => r.f === f); if (!rs.length) return "";
    return `<div class="card" style="overflow-x:auto"><div class="sh">${ws(name)} <small class="ev-t">${rs.length}</small></div><table class="hist dst"><thead><tr><th>${Ws("Indicator", "সূচক")}</th><th>${Ws("Current", "বর্তমান")}</th><th>${Ws("Previous", "আগের")}</th><th>${Ws("Change", "পরিবর্তন")}</th><th>${Ws("Period", "সময়কাল")}</th><th>${Ws("Status", "অবস্থা")}</th></tr></thead><tbody>
    ${rs.sort((a, b) => (a.c > b.c ? 1 : a.c < b.c ? -1 : 0)).map(r => { const d = r.p != null ? r.v - r.p : null;
      return `<tr><td>${flag[r.c] || ""} ${r.url ? `<a class="tlink" href="${esc(r.url)}" target="_blank" rel="noopener">${ws(r.n)}</a>` : ws(r.n)}</td><td><b>${r.fmt(r.v)}</b></td><td>${r.p != null ? r.fmt(r.p) : "—"}</td>
      <td class="${d > 0 ? "up" : d < 0 ? "dn" : "mut"}">${d == null ? "—" : (d > 0 ? "▲" : d < 0 ? "▼" : "•") + " " + num(Math.abs(d), Math.abs(d) >= 100 ? 0 : 2)}</td><td>${perTxt(r.k)}</td>
      <td>${r.late ? `<span class="stale">⚠ ${Ws("late", "দেরি")}</span>` : `<span class="fresh">✓</span>`}${r.nx ? ` <small class="ev-t">${Ws("next", "পরের")}: ${perTxt(r.nx.k)}${r.nx.d ? " ~" + fmtT(r.nx.d.toISOString(), {day: "numeric", month: "short"}) : ""}</small>` : ""}</td></tr>`; }).join("")}</tbody></table></div>`; }).join("")}
  <div class="note">${Ws("✓ = the latest release is as recent as normal for that indicator. ⚠ late = older than usual — the next release may be delayed or not picked up yet; tap the name to check the source. “Next” shows the next period due (with the usual release day for Indian data).", "✓ = সর্বশেষ প্রকাশ ওই সূচকের স্বাভাবিক সময়ের মধ্যে। ⚠ দেরি = স্বাভাবিকের চেয়ে পুরোনো — পরের প্রকাশ পিছিয়ে বা এখনও আসেনি; নাম চেপে উৎস দেখুন। “পরের” মানে পরবর্তী সময়কাল (ভারতের ডেটার জন্য সাধারণ প্রকাশের দিনসহ)।")}</div>`;
}

/* ---------------- live helper (free Cloudflare Worker): new releases within 1-2 minutes ---------------- */
const LIVE_DEFAULT = "https://macrolens-live.shantanubhoumik66.workers.dev";
const liveUrl = () => { try { return (localStorage.getItem("ml-live-url") || LIVE_DEFAULT).replace(/\/+$/, ""); } catch (e) { return LIVE_DEFAULT; } };
const TE2P = {"Loan Growth": "loan", "Deposit Growth": "dep", "Interbank Rate": "ib", "Reverse Repo Rate": "rrr", "Cash Reserve Ratio": "crr", "Bank Lending Rate": "blr", "Money Supply M3": "m3",
  "Services PMI": "spmi", "Composite PMI": "cpmi", "Manufacturing PMI": "mpmi", "Car Registrations": "cars", "Total Vehicle Sales": "veh", "Electricity Production": "elec", "Steel Production": "steel",
  "Construction Output": "cons", "Capacity Utilization": "cu", "Business Confidence": "bconf", "Consumer Confidence": "cconf", "Retail Sales YoY": "retail", "Producer Prices Change": "wpi",
  "WPI Fuel YoY": "wpif", "WPI Food Index YoY": "wpifood", "Food Inflation": "food", "Inflation Expectations": "infexp", "Inflation Rate": "cpi", "Interest Rate": "repo",
  "Foreign Direct Investment": "fdi", "Capital Flows": "capf", "Remittances": "remit", "External Debt": "extdebt", "Gold Reserves": "gold", "Government Budget Value": "fisc",
  "Government Revenues": "rev", "Fiscal Expenditure": "spend", "Industrial Production": "iip", "Manufacturing Production": "mfg"};
const TE2E = {"GDP Annual Growth Rate": ["gdp", "q"], "Inflation Rate": ["cpi", "m"], "Core Inflation Rate": ["core", "m"], "Interest Rate": ["rate", "m"], "Unemployment Rate": ["unemp", "m"],
  "Industrial Production": ["ip", "m"], "Exports YoY": ["exp", "m"], "Manufacturing PMI": ["pmi", "m"]};
const LC = {india: "IN", "united-states": "US", china: "CN", japan: "JP"};
const tePer = (ref, f) => { const m = /^([A-Z][a-z]{2})\/(\d{2})$/.exec(ref || ""); if (!m) return null; const mo = MON3.indexOf(m[1]) + 1, y = 2000 + +m[2];
  return f === "q" ? `${y}-Q${Math.floor((mo - 1) / 3) + 1}` : `${y}-${String(mo).padStart(2, "0")}`; };
const tNum = s => { const v = parseFloat(String(s).replace(/,/g, "")); return isNaN(v) ? null : v; };
function applyLive(L) {
  if (!L || !L.countries || !D.eco) return 0;
  let n = 0;
  for (const [slug, rows] of Object.entries(L.countries)) {
    const c = LC[slug], C = D.eco.countries[c]; if (!C) continue;
    for (const [name, x] of Object.entries(rows)) {
      const v = tNum(x.v), pv = tNum(x.p); if (v == null) continue;
      if (c === "IN" && TE2P[name] && C.pulse) {  // India pulse rows
        const P = C.pulse[TE2P[name]], per = tePer(x.r, "m");
        if (P && per && (per > P.r || (per === P.r && P.v !== v))) { P.p = per > P.r ? P.v : pv ?? P.p; P.v = v; P.r = per; P.h = Object.assign(P.h || {}, {[per]: v}); P.live = x.at; n++; }
      }
      const e = TE2E[name];
      if (e) {  // country charts
        const per = tePer(x.r, e[1]), ser = C[e[1]][e[0]];
        if (per && ser && ser.length) { const i = ser.findIndex(q => q[0] === per);
          if (i < 0 && per > ser[ser.length - 1][0]) { ser.push([per, v]); n++; } else if (i >= 0 && ser[i][1] !== v) { ser[i][1] = v; n++; } }
      }
      if (c === "IN" && name === "Interest Rate" && D.data) {  // RBI policy rates in the Data tab
        const repo = D.data.find(d => d.id === "rbi_repo");
        if (repo && repo.value !== v) { const d0 = v - repo.value;
          for (const d of D.data) if (/^rbi_(repo|sdf|msf)$/.test(d.id)) { d.prev = d.value; d.value = +(d.value + d0).toFixed(2); d.date = (x.at || "").slice(0, 10); d.src = "Trading Economics (live)"; }
          n++; }
      }
    }
  }
  return n;
}
async function pollLive(manual) {
  const u = liveUrl(); if (!u) return;
  try {
    const r = await fetch(u + "/latest", {cache: "no-store"}); if (!r.ok) throw new Error(r.status);
    const L = await r.json(), isNew = D.live && L.updated && L.updated !== D.live.updated;
    D.live = Object.assign(L, {ok: true, seen: new Date().toISOString()});
    const n = applyLive(L);
    if ((isNew && n) || manual) { for (const k in _cache) delete _cache[k]; render(); }
    if (isNew && L.last && L.last.length) toast("⚡ " + Ws("New release", "নতুন প্রকাশ") + ": " + L.last.slice(0, 2).join(" · "));
  } catch (e) { D.live = Object.assign(D.live || {}, {ok: false, err: String(e)}); if (manual) render(); }
}
setInterval(() => { if (!document.hidden) pollLive(); }, 60000);
function liveCard() {
  const u = liveUrl(), L = D.live, tm = t => t ? fmtT(t, {day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true}) : "—";
  return `<div class="card"><div class="sh">⚡ ${Ws("Live helper (1–2 minute updates)", "লাইভ হেল্পার (১–২ মিনিটে আপডেট)")}</div>
  ${u ? `<div class="srvt"><span>${Ws("Status", "অবস্থা")}: <b class="${L && L.ok ? "up" : "dn"}">${L ? (L.ok ? Ws("connected", "সংযুক্ত") : Ws("not reachable", "পৌঁছানো যাচ্ছে না")) : Ws("checking…", "দেখা হচ্ছে…")}</b></span><span>${Ws("last check", "শেষ চেক")}: <b>${tm(L && L.checked)}</b></span><span>${Ws("last new release", "শেষ নতুন প্রকাশ")}: <b>${tm(L && L.updated)}</b></span></div>
    ${L && L.last && L.last.length ? `<p class="ev-t">${L.last.slice(0, 5).map(esc).join("<br>")}</p>` : ""}` : `<p class="ev-t">${Ws("Not set up yet. Paste your helper's address below.", "এখনও সেট আপ হয়নি। নিচে হেল্পারের ঠিকানা দিন।")}</p>`}
  <div class="erow" style="margin-top:8px"><input class="search" id="liveUrl" placeholder="https://macrolens-live.yourname.workers.dev" value="${esc(u)}" style="margin:0"><button class="chip" data-livesave="1">${Ws("Save & test", "সেভ ও টেস্ট")}</button></div></div>`;
}

function ecoView() {
  const E = D.eco;
  if (!E) return `<h2>🌐 ${W("Economy view", "অর্থনীতি এক নজরে")}</h2><div class="empty">${Ws("Economic data is loading for the first time…", "প্রথমবার অর্থনৈতিক ডেটা লোড হচ্ছে…")}</div>`;
  const tabs = `<div class="chips etabs"><button class="chip" aria-pressed="${ECO.view === "country"}" data-eco-v="country">🏳️ ${Ws("Country", "দেশ")}</button><button class="chip" aria-pressed="${ECO.view === "compare"}" data-eco-v="compare">⚖️ ${Ws("Compare", "তুলনা")}</button><button class="chip" aria-pressed="${ECO.view === "trade"}" data-eco-v="trade">🇮🇳 ${Ws("Trade & BoP", "বাণিজ্য ও BoP")}</button><button class="chip" aria-pressed="${ECO.view === "pulse"}" data-eco-v="pulse">📡 ${Ws("India pulse", "ভারতের নাড়ি")}</button><button class="chip" aria-pressed="${ECO.view === "fiscal"}" data-eco-v="fiscal">🏛 ${Ws("Fiscal report", "রাজকোষ রিপোর্ট")}</button><button class="chip" aria-pressed="${ECO.view === "status"}" data-eco-v="status">📅 ${Ws("Data status", "ডেটা স্ট্যাটাস")}</button></div>`;
  if (ECO.view === "status") return `<h2>🌐 ${W("Economy view", "অর্থনীতি এক নজরে")}</h2>${tabs}${liveCard()}${statusView()}`;
  if (ECO.view === "fiscal") return `<h2>🌐 ${W("Economy view", "অর্থনীতি এক নজরে")}</h2>${tabs}${fiscalView()}`;
  if (ECO.view === "pulse") return `<h2>🌐 ${W("Economy view", "অর্থনীতি এক নজরে")}</h2>${tabs}${pulseView()}${conclusionBox(cPulse(), {en: "Conclusion — India pulse", bn: "সিদ্ধান্ত — ভারতের নাড়ি"})}`;
  if (ECO.view === "compare") return `<h2>🌐 ${W("Economy view", "অর্থনীতি এক নজরে")}</h2>${tabs}${compareView()}${conclusionBox(cCompare(), {en: "Conclusion — what the comparison means for India", bn: "সিদ্ধান্ত — তুলনা ভারতের জন্য কী বোঝায়"})}`;
  if (ECO.view === "trade") return `<h2>🌐 ${W("Economy view", "অর্থনীতি এক নজরে")}</h2>${tabs}${tradeView()}${conclusionBox(cTrade(), {en: "Conclusion — trade & balance of payments", bn: "সিদ্ধান্ত — বাণিজ্য ও লেনদেন ভারসাম্য"})}`;
  const c = ECO.c, C = E.countries[c], I = ECO_CTRY[c], an = ecoAnalysis(c, C), ph = an.phase && PHASES[an.phase];
  const kp = (key, name, u, d = 2) => { const l = ecoLast(C, key); if (!l) return ""; const pv = l.s.length > 1 ? l.s[l.s.length - 2][1] : null, dv = pv == null ? 0 : l.v - pv;
    const url = ecoLinks(c, key)[0][1];
    return `<a class="ekpi" href="${esc(url || "#")}" target="_blank" rel="noopener"><small>${name} ↗</small><b>${num(l.v, d)}${u}</b><span class="${dv > 0 ? "up" : dv < 0 ? "dn" : "mut"}">${dv > 0 ? "▲" : dv < 0 ? "▼" : "•"} ${perL(l.k)}</span></a>`; };
  const cmp = Object.entries(E.countries).map(([k, X]) => { const g = ecoLast(X, "gdp"), p = ecoLast(X, "cpi"), r = ecoLast(X, "rate"), sc = ecoAnalysis(k, X).score;
    return `<tr class="${k === c ? "on" : ""}" data-eco-c="${k}"><td>${ECO_CTRY[k].f} ${ws(ECO_CTRY[k])}</td><td>${g ? num(g.v, 1) + "%" : "—"}</td><td>${p ? num(p.v, 1) + "%" : "—"}</td><td>${r ? num(r.v, 2) + "%" : "—"}</td><td>${r && p ? num(r.v - p.v, 1) + "%" : "—"}</td><td><b>${sc ?? "—"}</b></td></tr>`; }).join("");
  const charts = ECO_IND.map(ind => { const pts = ecoAgg(C, ind, ECO.p); if (!pts.length) return "";
    const unit = ind[0] === "fx" ? I.cur : ind[4], src = ind[0] === "real" ? Ws("Policy rate minus CPI inflation", "পলিসি রেট বিয়োগ CPI মুদ্রাস্ফীতি") : (C.src[ind[0]] || "");
    const note = ECO.p === "m" && ind[1] === "q" ? Ws(" · released quarterly", " · প্রতি ত্রৈমাসিকে প্রকাশ") : ECO.p === "y" && pts.some(p => p.f) ? Ws(" · faded = IMF forecast", " · হালকা = IMF পূর্বাভাস") : pts.some(p => p.part) ? Ws(" · faded = period not finished", " · হালকা = সময়কাল শেষ হয়নি") : "";
    return `<div class="card ecard"><div class="sh">${ws(ind[3])} <small class="ev-t">${esc(unit)}</small></div>${ecoChart(pts, ind[2], unit, ws(ind[3]), ind[0] === "fx" && c !== "US" ? 2 : 2)}<div class="upd">${esc(src)}${note}</div><div class="evfy">${(() => { const l = ecoLast(C, ind[0]); return l ? `${Ws("Latest", "সর্বশেষ")}: <b>${num(l.v, 2)}</b> ${Ws("for", "—")} ${perL(l.k)}${ecoFresh(l.k, ind[1])}` : ""; })()} · ${Ws("fetched", "আনা হয়েছে")} ${fmtT(E.updated, {day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true})}<br>${Ws("Verify", "যাচাই")}: ${ecoLinks(c, ind[0]).map(([t, u]) => ext(u, esc(t))).join(" · ")}</div></div>`; }).join("");
  const yrs = [yNow() - 2, yNow() - 1, yNow(), yNow() + 1];
  const atab = `<table class="hist"><thead><tr><th></th>${yrs.map(y => `<th>${y}${y >= yNow() ? "<small class='ev-t'>F</small>" : ""}</th>`).join("")}</tr></thead><tbody>${ECO_A.map(([k, n, u]) => { const m = Object.fromEntries(C.a[k] || []);
    return `<tr><td><a class="tlink" href="https://www.imf.org/external/datamapper/${k}@WEO/${ECO_ISO[c]}" target="_blank" rel="noopener">${ws(n)} ↗</a> <small class="ev-t">${u}</small></td>${yrs.map(y => `<td>${m[y] == null ? "—" : k === "NGDPDPC" ? Math.round(m[y]).toLocaleString("en-IN") : num(m[y], 1)}</td>`).join("")}</tr>`; }).join("")}</tbody></table>`;
  return `<h2>🌐 ${W("Economy view", "অর্থনীতি এক নজরে")}</h2>${tabs}
  <div class="chips">${Object.entries(ECO_CTRY).map(([k, x]) => `<button class="chip" aria-pressed="${k === c}" data-eco-c="${k}">${x.f} ${ws(x)}</button>`).join("")}</div>
  <div class="card esum"><div class="erow"><div><div class="sh">${I.f} ${Ws("Current situation", "বর্তমান অবস্থা")} — ${ws(I)}</div>${ph ? `<span class="fst ${ph.c === "up" ? "back" : ""} ph-${ph.c}">${ws(ph)}</span> <small class="ev-t">${ws(ph.t)}</small>` : ""}</div>
  ${an.score != null ? `<div class="egauge" style="--v:${an.score}" title="${Ws("Illustrative score", "উদাহরণমূলক স্কোর")}"><b>${an.score}</b><small>/100</small></div>` : ""}</div>
  <ul class="eanal">${an.out.map(t => `<li>${t}</li>`).join("")}</ul>
  <div class="ekpis">${kp("gdp", Ws("GDP growth", "GDP বৃদ্ধি"), "%", 1)}${kp("cpi", Ws("Inflation", "মুদ্রাস্ফীতি"), "%")}${kp("rate", Ws("Policy rate", "পলিসি রেট"), "%")}${kp("unemp", Ws("Unemployment", "বেকারত্ব"), "%", 1)}${kp("y10", Ws("10Y yield", "১০Y ইল্ড"), "%")}${kp("exp", Ws("Exports", "রপ্তানি"), "%", 1)}${kp("pmi", Ws("Mfg PMI", "PMI"), "", 1)}${kp("ip", Ws("Industry", "শিল্প"), "%", 1)}</div>
  <p class="ev-t" style="margin:8px 0 0">${Ws("The score (0–100) is an illustrative mix of growth vs trend, inflation vs target, jobs, exports and the budget, weighted as in your study guide. It is not an official index. For study, not investment advice.", "স্কোর (০–১০০) হলো আপনার স্টাডি গাইডের ওজন অনুযায়ী বৃদ্ধি বনাম প্রবণতা, মুদ্রাস্ফীতি বনাম লক্ষ্য, চাকরি, রপ্তানি ও বাজেটের একটি উদাহরণমূলক মিশ্রণ। এটি সরকারি সূচক নয়। পড়াশোনার জন্য, বিনিয়োগ পরামর্শ নয়।")}</p></div>
  <div class="erow etool"><div class="sh" style="margin:0">📈 ${Ws("Trends", "প্রবণতা")}</div><label class="esel">${Ws("View", "দেখুন")} <select id="ecoP">${Object.entries(PERIODS).map(([k, v]) => `<option value="${k}" ${ECO.p === k ? "selected" : ""}>${ws(v)}</option>`).join("")}</select></label></div>
  ${overallCard(c)}
  <div class="egrid">${charts}</div>
  <div class="card" style="overflow-x:auto"><div class="sh">🏛 ${Ws("Yearly picture (IMF World Economic Outlook)", "বার্ষিক ছবি (IMF ওয়ার্ল্ড ইকোনমিক আউটলুক)")}</div>${atab}<div class="upd">${Ws("F = IMF estimate or forecast.", "F = IMF-এর অনুমান বা পূর্বাভাস।")} ${ext("https://www.imf.org/external/datamapper/", "IMF DataMapper")}</div></div>
  <div class="card" style="overflow-x:auto"><div class="sh">🌍 ${Ws("Four countries side by side", "চার দেশ পাশাপাশি")}</div><table class="hist ecmp"><thead><tr><th></th><th>GDP</th><th>${Ws("Inflation", "মুদ্রাস্ফীতি")}</th><th>${Ws("Policy rate", "পলিসি রেট")}</th><th>${Ws("Real rate", "প্রকৃত রেট")}</th><th>${Ws("Score", "স্কোর")}</th></tr></thead><tbody>${cmp}</tbody></table></div>
  ${conclusionBox(c === "IN" ? cIndia() : cAbroad(c), c === "IN" ? {en: "Conclusion — India's economy and Indian stocks", bn: "সিদ্ধান্ত — ভারতের অর্থনীতি ও ভারতীয় শেয়ার"} : {en: `Conclusion — what ${I.en}'s data means for Indian stocks`, bn: `সিদ্ধান্ত — ${I.bn}-র ডেটা ভারতীয় শেয়ারে কী প্রভাব ফেলে`})}
  <div class="note">${W("How to read it (from your study guide): never judge one number alone. Look for a pattern across growth, prices, jobs, policy and trade. PMI and exports tend to move first (leading), GDP and production show today (coincident), and unemployment often confirms later (lagging).", "কীভাবে পড়বেন (আপনার স্টাডি গাইড থেকে): একটি সংখ্যা দিয়ে বিচার করবেন না। বৃদ্ধি, দাম, চাকরি, নীতি ও বাণিজ্যের মধ্যে একটি ধারা খুঁজুন। PMI ও রপ্তানি আগে বদলায় (লিডিং), GDP ও উৎপাদন বর্তমান দেখায় (কোইনসিডেন্ট), আর বেকারত্ব প্রায়ই পরে নিশ্চিত করে (ল্যাগিং)।")}<br><small class="ev-t">${Ws("Updated", "আপডেট")} ${fmtT(E.updated, {day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true})}</small></div>`;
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

/* ---------------- Metals fundamentals (5 conditions from the base-metals slide) ---------------- */
const MET = {view: "sd", m: "cu", per: "y"};
const MET_V = [["sd", "⚖️", {en: "1 · Supply & demand", bn: "১ · জোগান ও চাহিদা"}], ["mfg", "🏭", {en: "2 · Factories & construction", bn: "২ · কারখানা ও নির্মাণ"}],
  ["ind", "🔋", {en: "3 · Industry trends", bn: "৩ · শিল্প প্রবণতা"}], ["macro", "🌍", {en: "4 · Global economy & jobs", bn: "৪ · বিশ্ব অর্থনীতি ও চাকরি"}],
  ["geo", "🛡", {en: "5 · Geopolitics & reserves", bn: "৫ · ভূরাজনীতি ও মজুত"}], ["news", "📰", {en: "6 · Supply news", bn: "৬ · জোগানের খবর"}]];
const MET_N = {cu: {en: "Copper", bn: "তামা", mcx: "COPPER"}, al: {en: "Aluminium", bn: "অ্যালুমিনিয়াম", mcx: "ALUMINIUM"}, zn: {en: "Zinc", bn: "দস্তা", mcx: "ZINC"},
  ni: {en: "Nickel", bn: "নিকেল", mcx: "NICKEL"}, pb: {en: "Lead", bn: "সিসা", mcx: "LEAD"}, sn: {en: "Tin", bn: "টিন"}, li: {en: "Lithium", bn: "লিথিয়াম"},
  co: {en: "Cobalt", bn: "কোবাল্ট"}, fe: {en: "Iron ore", bn: "লৌহ আকরিক"}, st: {en: "Steel (China rebar)", bn: "ইস্পাত (চীন রিবার)"}};
const MET_BASE = ["cu", "al", "zn", "ni", "pb", "sn"];
const SRC = {
  icsg: ["ICSG — copper forecast, 14 Oct 2026", "https://icsg.org/"], ilzsg: ["ILZSG — lead & zinc forecast, 19 Oct 2026", "https://www.ilzsg.org/"],
  insg: ["INSG — nickel forecast, Oct 2026", "https://insg.org/"], wb: ["World Bank — Commodity Markets Outlook, Oct 2026", "https://www.worldbank.org/en/research/commodity-markets"],
  iea: ["IEA — Global EV Outlook 2026", "https://www.iea.org/reports/global-ev-outlook-2026/executive-summary"], ieacm: ["IEA — Global Critical Minerals Outlook 2026", "https://www.iea.org/reports/global-critical-minerals-outlook-2026"],
  imf: ["IMF — World Economic Outlook, Oct 2026", "https://www.imf.org/en/publications/weo/issues/2026/10/13/world-economic-outlook-october-2026"],
  nbs: ["China NBS — fixed-asset investment Jan–Oct 2026", "https://www.stats.gov.cn/english/PressRelease/202611/t20261117_1965880.html"],
  lith: ["Benchmark / Cochilco / Goldman lithium forecasts (Nov 2026)", "https://carboncredits.com/lithium-prices-fall-supply-risks-market-outlook-2027/"],
  alu: ["Aluminium deficit forecasts (Macquarie, Goldman, CRU, WBMS)", "https://think.ing.com/articles/aluminium-deficit-persists-despite-easing-middle-east-tensions/"],
  sp: ["S&P Global — copper mine output, LME Week Oct 2026", "https://www.spglobal.com/energy/en/news-research/latest-news/metals/102026-lme-week-copper-supply-struggles-to-keep-pace-with-electrification-demand"],
  dc: ["Kpler — copper & AI data centres, Jul 2026", "https://www.kpler.com/zh/blog/copper-the-perfect-squeeze"],
  cu232: ["ING — US copper import tariffs", "https://think.ing.com/articles/whats-next-for-us-copper-import-tariffs/"],
  cnexp: ["China export-control suspension to 27 Jan 2027", "https://measuringpolicyvolatility.substack.com/p/critical-minerals-policy-2027-five"],
  stock: ["US defence stockpile & Project Vault (Nov 2026)", "https://theoregongroup.substack.com/p/pentagons-stockpile-and-project-vault"],
  cnres: ["China strategic mineral reserve rules (May 2026)", "https://www.roic.ai/news/china-accelerates-strategic-mineral-stockpiles-under-new-law-05-20-2026"],
  inres: ["India's critical mineral stockpile plan", "https://discoveryalert.com/india-strategic-stockpile-critical-minerals-rare-earths/"],
  steel: ["SteelOrbis — China property & steel, Nov 2026", "https://www.steelorbis.com/steel-news/latest-news/chinas-realestate-investments-fall-further-in-jan-oct-2026-new-construction-down244-1491410.htm"]};
const srcL = (...ks) => `<div class="msrc">${Ws("Sources", "সূত্র")}: ${ks.map(k => `<a href="${SRC[k][1]}" target="_blank" rel="noopener">${esc(SRC[k][0])} ↗</a>`).join(" · ")}</div>`;
/* research figures, collected 5 Dec 2026. kt = thousand tonnes; + surplus, − deficit */
const MBAL = {
  cu: {u: "kt", src: "icsg", y: [["2024", 71], ["2025", 419], ["2026", 104, 1], ["2027", 368, 1]],
    g: [[{en: "Refined output", bn: "পরিশোধিত উৎপাদন"}, .4, 3.4], [{en: "Refined use", bn: "পরিশোধিত ব্যবহার"}, 1.5, 2.5], [{en: "Mine output", bn: "খনি উৎপাদন"}, 1.3, 3.1]],
    why: L2("Smelters in Indonesia, India and the EU are adding refined metal faster than use grows, so the official balance shows a small surplus. But mines are the bottleneck: the 20 biggest miners produced 2.5% less in H1 2026 (lower ore grades, Grasberg, Kamoa-Kakula and El Teniente accidents), concentrate is short, and China uses about 59% of the world's copper.",
      "ইন্দোনেশিয়া, ভারত ও ইউরোপে নতুন স্মেল্টার ব্যবহারের চেয়ে দ্রুত পরিশোধিত তামা যোগ করছে, তাই সরকারি হিসাবে ছোট উদ্বৃত্ত। কিন্তু খনিই বাধা: শীর্ষ ২০ খনি কোম্পানি H1 2026-এ ২.৫% কম উৎপাদন করেছে (আকরিকের মান কমা, Grasberg, Kamoa-Kakula ও El Teniente দুর্ঘটনা), কনসেনট্রেট কম, আর বিশ্বের তামার ~৫৯% চীন ব্যবহার করে।")},
  al: {u: "kt", src: "alu", fc: [["WBMS (Q1 actual)", -364], ["Goldman", -720], ["Macquarie", -820], ["CRU", -1400], ["ING", -1800]],
    why: L2("War in the Gulf (about 9% of world aluminium, ~20% outside China) shut or slowed smelters from March 2026 and blocked shipping through Hormuz. Every forecaster sees a 2026 deficit; the size depends on how fast Gulf smelters restart (EGA's Al Taweelah had 315 of 1,262 cells back by late August). China caps its own output at 45 Mt, so it cannot fill the gap.",
      "উপসাগরে যুদ্ধ (বিশ্বের ~৯% অ্যালুমিনিয়াম, চীনের বাইরে ~২০%) মার্চ ২০২৬ থেকে স্মেল্টার বন্ধ/ধীর করেছে ও হরমুজ দিয়ে জাহাজ আটকেছে। সব পূর্বাভাসে ২০২৬-এ ঘাটতি; কত বড় তা নির্ভর করে উপসাগরের স্মেল্টার কত দ্রুত চালু হয় (EGA Al Taweelah-এ আগস্টের শেষে ১,২৬২-র মধ্যে ৩১৫ সেল চালু)। চীন নিজের উৎপাদন ৪৫ Mt-এ বেঁধে রাখে, তাই ফাঁক ভরাতে পারে না।")},
  zn: {u: "kt", src: "ilzsg", y: [["2026", -88, 1], ["2027", 25, 1]], sd: [["2026", 13930, 14020], ["2027", 14210, 14190]],
    why: L2("Zinc flipped from an expected 271 kt surplus (Oct 2025 forecast) to an 88 kt deficit in 2026 because mine restarts were slower and refined output lagged. For 2027, mine output +3% (12.78 Mt) and refined +2% (14.21 Mt) just cover demand +1.2% (14.19 Mt) — a thin 25 kt surplus.",
      "দস্তা ২০২৬-এ প্রত্যাশিত ২৭১ kt উদ্বৃত্ত (অক্টো ২০২৫ পূর্বাভাস) থেকে ৮৮ kt ঘাটতিতে গেছে, কারণ খনি চালু ধীর ও পরিশোধিত উৎপাদন পিছিয়ে। ২০২৭-এ খনি +৩% (১২.৭৮ Mt) ও পরিশোধিত +২% (১৪.২১ Mt) চাহিদা +১.২% (১৪.১৯ Mt) কোনোমতে মেটাবে — মাত্র ২৫ kt উদ্বৃত্ত।")},
  pb: {u: "kt", src: "ilzsg", y: [["2026", 90, 1], ["2027", 163, 1]], sd: [["2026", 13880, 13790], ["2027", 14080, 13920]],
    why: L2("Lead stays in surplus: recycled lead from old batteries keeps supply growing while demand rises only ~1% a year, as new vehicles move to lithium batteries.",
      "সিসা উদ্বৃত্তেই থাকবে: পুরোনো ব্যাটারি রিসাইকেল করে জোগান বাড়ছে, অথচ নতুন গাড়ি লিথিয়াম ব্যাটারিতে যাওয়ায় চাহিদা বছরে মাত্র ~১% বাড়ছে।")},
  ni: {u: "kt", src: "insg", y: [["2025", 299], ["2026", 19, 1], ["2027", 70, 1]], sd: [["2026", 3870, 3850], ["2027", 4070, 4000]],
    why: L2("Indonesia (over 60% of world nickel) cut its 2026 mining quotas, shrinking a 299 kt surplus to almost nothing. Demand is still rising ~7.6% (stainless steel, batteries), but cheaper LFP batteries that use no nickel limit the upside. Indonesia's quota decisions are the swing factor.",
      "ইন্দোনেশিয়া (বিশ্বের ৬০%+ নিকেল) ২০২৬-এর খনন কোটা কমিয়েছে, ফলে ২৯৯ kt উদ্বৃত্ত প্রায় শূন্যে নেমেছে। চাহিদা এখনও ~৭.৬% বাড়ছে (স্টেইনলেস স্টিল, ব্যাটারি), কিন্তু নিকেলহীন সস্তা LFP ব্যাটারি উর্ধ্বসীমা আটকে রাখে। ইন্দোনেশিয়ার কোটাই মূল নিয়ামক।")},
  li: {u: "kt LCE", src: "lith", fc2: [["Goldman", -404, null], ["Benchmark", -171, -44], ["Cochilco", -79, 42], ["Broker average", null, 28]],
    why: L2("Energy-storage batteries (grids, data centres) plus EVs pushed lithium into deficit in 2026, and prices roughly doubled from Jan 2025 to a May 2026 peak. Since then Chinese lepidolite mines restarted and prices fell (battery-grade ~85,000 CNY/t late Nov). 2027 forecasts range from a 132 kt deficit to a 193 kt surplus — the market is near balance.",
      "এনার্জি-স্টোরেজ ব্যাটারি (গ্রিড, ডেটা সেন্টার) ও EV লিথিয়ামকে ২০২৬-এ ঘাটতিতে ঠেলেছে, দাম জানুয়ারি ২০২৫ থেকে মে ২০২৬-এর শীর্ষে প্রায় দ্বিগুণ হয়। এরপর চীনের লেপিডোলাইট খনি আবার চালু হওয়ায় দাম কমেছে (নভেম্বরের শেষে ব্যাটারি-গ্রেড ~৮৫,০০০ CNY/t)। ২০২৭-এর পূর্বাভাস ১৩২ kt ঘাটতি থেকে ১৯৩ kt উদ্বৃত্ত — বাজার প্রায় ভারসাম্যে।")}};
/* World Bank annual average price, $/t (iron ore $/dmt); 2026–2028 are forecasts */
const WBF = {al: [2419, 2632, 3250, 3100, 3000], cu: [9142, 9947, 13200, 13000, 12500], fe: [109.4, 100.2, 98, 95, 92], pb: [2069, 1962, 1910, 1925, 1950],
  ni: [16814, 15162, 17200, 17250, 17500], sn: [30066, 34059, 51000, 45000, 39500], zn: [2776, 2868, 3500, 3100, 2800]};
const WBY = ["2024", "2025", "2026", "2027", "2028"];
function metTile(k) {
  const x = D.met && D.met.px[k]; if (!x) return "";
  const mx = MET_N[k].mcx && ((D.fut && D.fut.items) || []).find(f => f.s === MET_N[k].mcx), u = x.cur === "CNY" ? "¥" : "$";
  return `<button class="mtile${MET.m === k ? " on" : ""}" data-met-m="${k}"><small>${ws(MET_N[k])}</small><b>${u}${num(x.t, x.t < 1000 ? 1 : 0)}<i>/t</i></b>
    <span class="${x.chg > 0 ? "up" : x.chg < 0 ? "dn" : "mut"}">${x.chg == null ? "" : (x.chg > 0 ? "▲ " : x.chg < 0 ? "▼ " : "") + num(Math.abs(x.chg), 2) + "%"}</span>${mx ? `<em>MCX ₹${num(mx.c[0].p, 1)}/kg</em>` : ""}</button>`;
}
function metPrices() {
  const P = D.met.px, k = MET.m, x = P[k], mon = D.met.mon[k] || [], wb = WBF[k], hist = D.met.hist[k] || [];
  let pts = [], note = "";
  if (MET.per === "y" && mon.length) {
    const by = {}; for (const [m, v] of mon) (by[m.slice(0, 4)] = by[m.slice(0, 4)] || []).push(v);
    pts = Object.entries(by).filter(([y]) => y >= "2016").map(([y, a]) => ({k: y, l: y, v: a.reduce((s, v) => s + v, 0) / a.length, part: a.length < 12}));
    if (wb) WBY.slice(2).forEach((y, i) => { const v = wb[i + 2]; if (+y > yNow()) pts.push({k: y, l: y + "f", v, f: true, fs: "World Bank forecast"}); });
    note = wb ? Ws("Bars of yearly average price (IMF data via FRED). Faded = year not finished; dashed = World Bank forecast.", "বার্ষিক গড় দাম (IMF ডেটা, FRED)। হালকা = বছর শেষ হয়নি; ড্যাশ = বিশ্বব্যাংক পূর্বাভাস।") : "";
  } else if (MET.per === "m" && mon.length) {
    pts = mon.slice(-36).map(([m, v]) => ({k: m, l: MON3[+m.slice(5, 7) - 1] + " " + m.slice(2, 4), v}));
    if (x && x.cur === "USD") pts.push({k: x.d, l: Ws("now", "এখন"), v: x.t, part: true});
    note = Ws("Monthly average (IMF via FRED); last point = today's Trading Economics price.", "মাসিক গড় (IMF, FRED); শেষ বিন্দু = আজকের Trading Economics দাম।");
  } else {
    pts = hist.map(([d, v]) => ({k: d, l: d.slice(8) + " " + MON3[+d.slice(5, 7) - 1], v}));
    note = Ws("Daily prices saved by MacroLens since this tab started — the line grows every day.", "এই ট্যাব শুরু থেকে MacroLens-এর জমানো দৈনিক দাম — লাইন প্রতিদিন বাড়বে।");
  }
  const vs = wb && x && x.cur === "USD" ? (x.t / wb[2] - 1) * 100 : null;
  return `<div class="card"><div class="sh">💲 ${ws(MET_N[k])} ${Ws("price trend", "দামের প্রবণতা")} ${x ? `<a class="ev-t" href="${x.url}" target="_blank" rel="noopener">${num(x.v, 2)} ${esc(x.unit)} · ${esc(x.d)} ↗</a>` : ""}</div>
  <div class="erow etool"><label class="esel">${Ws("View", "দেখুন")} <select id="metP"><option value="y" ${MET.per === "y" ? "selected" : ""}>${Ws("Yearly + forecast", "বার্ষিক + পূর্বাভাস")}</option><option value="m" ${MET.per === "m" ? "selected" : ""}>${Ws("Monthly (3 yrs)", "মাসিক (৩ বছর)")}</option><option value="d" ${MET.per === "d" ? "selected" : ""}>${Ws("Daily (live)", "দৈনিক (লাইভ)")}</option></select></label></div>
  ${ecoChart(pts, MET.per === "y" ? "bar" : "line", "$", "price", pts.length && pts[0].v < 1000 ? 1 : 0)}<p class="ev-t">${note}</p>
  ${wb ? `<table class="hist"><thead><tr><th>${Ws("World Bank, $/t", "বিশ্বব্যাংক, $/t")}</th>${WBY.map(y => `<th>${y}${+y >= 2026 ? "f" : ""}</th>`).join("")}</tr></thead><tbody><tr><td>${ws(MET_N[k])}</td>${wb.map(v => `<td>${num(v, v < 1000 ? 1 : 0)}</td>`).join("")}</tr></tbody></table>
  <p class="ev-t">${vs == null ? "" : W(`Today's price is <b>${num(Math.abs(vs), 1)}% ${vs >= 0 ? "above" : "below"}</b> the World Bank's 2026 average forecast.`, `আজকের দাম বিশ্বব্যাংকের ২০২৬ গড় পূর্বাভাসের চেয়ে <b>${num(Math.abs(vs), 1)}% ${vs >= 0 ? "বেশি" : "কম"}</b>।`)}</p>` : ""}${srcL("wb")}</div>`;
}
function balBars(rows, u) {  // rows [[label, v, forecast?]]
  const r = rows.filter(x => x[1] != null); if (!r.length) return "";
  const W0 = 340, H0 = 160, m = Math.max(...r.map(x => Math.abs(x[1]))), mid = 80, bw = Math.min(46, (W0 - 30) / r.length - 12);
  return `<svg viewBox="0 0 ${W0} ${H0}" class="fchart" role="img" aria-label="balance"><line x1="8" x2="${W0 - 8}" y1="${mid}" y2="${mid}" stroke="#5b6680"/><text x="10" y="12" class="fl" text-anchor="start">▲ ${Ws("surplus", "উদ্বৃত্ত")}</text><text x="10" y="${H0 - 4}" class="fl" text-anchor="start">▼ ${Ws("deficit", "ঘাটতি")}</text>${r.map((x, i) => {
    const h = Math.max(2, Math.abs(x[1]) / m * (mid - 22)), cx = 30 + (i + .5) * (W0 - 40) / r.length, neg = x[1] < 0;
    return `<rect x="${cx - bw / 2}" y="${neg ? mid : mid - h}" width="${bw}" height="${h}" rx="3" fill="${neg ? "var(--dn)" : "var(--up)"}" opacity="${x[2] ? .5 : .9}" ${x[2] ? `stroke="${neg ? "var(--dn)" : "var(--up)"}" stroke-dasharray="3 2"` : ""}><title>${esc(x[0])}: ${num(x[1], 0)} ${u}</title></rect><text x="${cx}" y="${neg ? mid + h + 12 : mid - h - 4}" text-anchor="middle" class="fv">${x[1] > 0 ? "+" : ""}${num(x[1], 0)}</text><text x="${cx}" y="${neg ? mid - 5 : mid + 13}" text-anchor="middle" class="fl">${esc(x[0])}${x[2] ? "f" : ""}</text>`; }).join("")}</svg>`;
}
function sdBars(sd) {  // [[year, supply kt, demand kt]]
  return `<table class="hist"><thead><tr><th></th><th>${Ws("Supply", "জোগান")}</th><th>${Ws("Demand", "চাহিদা")}</th><th>${Ws("Gap", "ফারাক")}</th></tr></thead><tbody>${sd.map(([y, s, d]) => `<tr><td>${y}f</td><td>${num(s / 1000, 2)} Mt</td><td>${num(d / 1000, 2)} Mt</td><td class="${s >= d ? "up" : "dn"}">${s >= d ? "+" : ""}${num(s - d, 0)} kt</td></tr>`).join("")}</tbody></table>`;
}
function metSD() {
  const k = MET_BAL_K.includes(MET.m) ? MET.m : "cu", B = MBAL[k];
  const pick = `<div class="chips">${MET_BAL_K.map(m => `<button class="chip" aria-pressed="${m === k}" data-met-m="${m}">${ws(MET_N[m])}</button>`).join("")}</div>`;
  let chart = "";
  if (B.y) chart = balBars(B.y, B.u) + (B.sd ? sdBars(B.sd) : "");
  else if (B.fc) chart = `<p class="ev-t">${Ws("2026 balance — each forecaster's estimate (no official study group for aluminium):", "২০২৬ ভারসাম্য — প্রতিটি পূর্বাভাসকারীর অনুমান (অ্যালুমিনিয়ামের সরকারি স্টাডি গ্রুপ নেই):")}</p>` + balBars(B.fc.map(x => [x[0].split(" ")[0], x[1], 1]), B.u);
  else if (B.fc2) chart = `<p class="ev-t">2026</p>${balBars(B.fc2.filter(x => x[1] != null).map(x => [x[0].split(" ")[0], x[1], 1]), B.u)}<p class="ev-t">2027</p>${balBars(B.fc2.filter(x => x[2] != null).map(x => [x[0].split(" ")[0], x[2], 1]), B.u)}`;
  const g = B.g ? `<table class="hist"><thead><tr><th>${Ws("Growth", "বৃদ্ধি")}</th><th>2026f</th><th>2027f</th></tr></thead><tbody>${B.g.map(([n, a, b]) => `<tr><td>${ws(n)}</td><td>+${a}%</td><td>+${b}%</td></tr>`).join("")}</tbody></table>` : "";
  const sum = MET_BAL_K.map(m => { const b = MBAL[m], v26 = b.y ? (b.y.find(x => x[0] === "2026") || [])[1] : b.fc ? b.fc.reduce((s, x) => s + x[1], 0) / b.fc.length : b.fc2.filter(x => x[1] != null).reduce((s, x, i, a) => s + x[1] / a.length, 0),
    v27 = b.y ? (b.y.find(x => x[0] === "2027") || [])[1] : b.fc2 ? 28 : null;
    return `<tr data-met-row="${m}"><td>${ws(MET_N[m])}</td><td class="${v26 < 0 ? "dn" : "up"}">${v26 < 0 ? Ws("Deficit", "ঘাটতি") : Ws("Surplus", "উদ্বৃত্ত")} ${num(Math.abs(v26), 0)}</td><td class="${v27 == null ? "" : v27 < 0 ? "dn" : "up"}">${v27 == null ? Ws("smaller deficit / balance", "কম ঘাটতি / ভারসাম্য") : (v27 < 0 ? Ws("Deficit ", "ঘাটতি ") : Ws("Surplus ", "উদ্বৃত্ত ")) + num(Math.abs(v27), 0)}</td><td>${v27 != null && v26 != null ? (v27 > v26 ? Ws("loosening ↘ price", "ঢিলে হচ্ছে ↘ দাম") : Ws("tightening ↗ price", "টাইট হচ্ছে ↗ দাম")) : Ws("easing", "সহজ হচ্ছে")}</td></tr>`; }).join("");
  return `<div class="card"><div class="sh">📊 ${Ws("Market balance at a glance (kt)", "বাজার ভারসাম্য এক নজরে (kt)")}</div><table class="hist"><thead><tr><th></th><th>2026</th><th>2027</th><th>${Ws("Direction", "দিক")}</th></tr></thead><tbody>${sum}</tbody></table>
  <p class="ev-t">${Ws("Deficit = the world uses more than it produces, so stocks fall and prices tend to rise. Surplus = the opposite. Aluminium 2026 = average of 5 forecasters; lithium in kt LCE.", "ঘাটতি = বিশ্ব যত উৎপাদন করে তার চেয়ে বেশি ব্যবহার করে, মজুত কমে ও দাম বাড়ার প্রবণতা। উদ্বৃত্ত = উল্টো। অ্যালুমিনিয়াম ২০২৬ = ৫টি পূর্বাভাসের গড়; লিথিয়াম kt LCE-তে।")}</p></div>
  <div class="card"><div class="sh">⚖️ ${Ws("Supply vs demand", "জোগান বনাম চাহিদা")} — ${ws(MET_N[k])}</div>${pick}${chart}${g}<div class="cwhy">💡 <b>${Ws("Core reason", "মূল কারণ")}:</b> ${W(B.why.en, B.why.bn)}</div>${srcL(B.src, ...(k === "cu" ? ["sp"] : []))}</div>
  ${MET_BASE.includes(k) || k === "fe" ? metPrices() : ""}`;
}
const MET_BAL_K = ["cu", "al", "zn", "ni", "pb", "li"];
function pmiSeries(c) {
  const map = {US: "US", CN: "CN", IN: "IN", JP: "JP"}, out = {};
  const E = D.eco && D.eco.countries[map[c]]; if (E && E.m.pmi) for (const [k, v] of E.m.pmi) out[k] = v;
  Object.assign(out, (D.met.pmih || {})[c] || {});
  return Object.entries(out).sort().slice(-30).map(([k, v]) => ({k, v, l: MON3[+k.slice(5, 7) - 1] + " " + k.slice(2, 4)}));
}
const PMI_C = [["US", "🇺🇸", {en: "US", bn: "আমেরিকা"}, "#00f0ff"], ["CN", "🇨🇳", {en: "China", bn: "চীন"}, "#ff2bd6"], ["EU", "🇪🇺", {en: "Euro area", bn: "ইউরো এলাকা"}, "#ffd23f"], ["IN", "🇮🇳", {en: "India", bn: "ভারত"}, "#2dffa2"], ["JP", "🇯🇵", {en: "Japan", bn: "জাপান"}, "#9b8cff"]];
function metMfg() {
  const P = D.met.pmi, C = D.met.cons;
  const rows = PMI_C.map(([c, f, n]) => { const x = P[c]; if (!x) return ""; const d = x.p == null ? 0 : x.v - x.p;
    return `<a class="prow" href="${x.url}" target="_blank" rel="noopener"><span class="pn">${f} ${ws(n)} <small class="ev-t">${perL(x.ref)}</small></span><b class="${x.v >= 50 ? "up" : "dn"}">${num(x.v, 1)}</b><span class="${d > 0 ? "up" : d < 0 ? "dn" : "mut"}">${d > 0 ? "▲" : d < 0 ? "▼" : "•"} ${num(Math.abs(d), 1)}</span><span class="psp">${x.v >= 52 ? Ws("expanding fast", "দ্রুত বাড়ছে") : x.v >= 50 ? Ws("expanding", "বাড়ছে") : Ws("shrinking", "সংকুচিত")}</span></a>`; }).join("");
  const avg = PMI_C.map(c => P[c[0]] && P[c[0]].v).filter(v => v != null), av = avg.reduce((s, v) => s + v, 0) / (avg.length || 1);
  const ser = PMI_C.filter(c => c[0] !== "EU").map(([c, f, n, col]) => ({name: f + " " + ws(n), col, pts: pmiSeries(c)})).concat([{name: "🇪🇺 " + Ws("Euro area", "ইউরো এলাকা"), col: "#ffd23f", pts: pmiSeries("EU")}]).filter(s => s.pts.length);
  const fred = (k, nm, u, d) => { const a = (C[k] || []).slice(-60); return `<div class="card ecard"><div class="sh">${nm} <a class="ev-t" href="https://fred.stlouisfed.org/series/${k === "houst" ? "HOUST" : "TTLCONS"}" target="_blank" rel="noopener">FRED ↗</a></div>${ecoChart(a.map(([m, v]) => ({k: m, l: MON3[+m.slice(5, 7) - 1] + " " + m.slice(2, 4), v})), "line", u, nm, d)}
    <p class="ev-t">${a.length > 12 ? W(`Latest ${num(a[a.length - 1][1], d)} ${u} (${perL(a[a.length - 1][0])}), ${a[a.length - 1][1] >= a[a.length - 13][1] ? "up" : "down"} ${num(Math.abs((a[a.length - 1][1] / a[a.length - 13][1] - 1) * 100), 1)}% from a year ago.`, `সর্বশেষ ${num(a[a.length - 1][1], d)} ${u} (${perL(a[a.length - 1][0])}), এক বছর আগের চেয়ে ${num(Math.abs((a[a.length - 1][1] / a[a.length - 13][1] - 1) * 100), 1)}% ${a[a.length - 1][1] >= a[a.length - 13][1] ? "বেশি" : "কম"}।`) : ""}</p></div>`; };
  const ipSer = [["US", "#00f0ff"], ["CN", "#ff2bd6"], ["IN", "#2dffa2"], ["JP", "#9b8cff"]].map(([c, col]) => { const E = D.eco && D.eco.countries[c]; return {name: ECO_CTRY[c].f + " " + ws(ECO_CTRY[c]), col, pts: ((E && E.m.ip) || []).slice(-30).map(([k, v]) => ({k, v, l: MON3[+k.slice(5, 7) - 1] + " " + k.slice(2, 4)}))}; }).filter(s => s.pts.length);
  const fai = C.cn_fai, hs = C.cn_house;
  return `<div class="card"><div class="sh">🏭 ${Ws("Factory activity now — manufacturing PMI", "এখন কারখানার কাজ — ম্যানুফ্যাকচারিং PMI")}</div>${rows}
  <p class="ev-t">${W(`Average of the 5 biggest metal-using economies: <b>${num(av, 1)}</b> — ${av >= 52 ? "factories are expanding fast, which means more orders for copper, aluminium, steel and zinc" : av >= 50 ? "factories are growing slowly" : "factories are shrinking, so metal orders fall"}. Above 50 = growth, below 50 = shrinking. China's official NBS PMI is ${P.CNN ? num(P.CNN.v, 1) : "—"} (big state firms), weaker than the private survey.`,
    `ধাতু-ব্যবহারকারী ৫টি বড় অর্থনীতির গড়: <b>${num(av, 1)}</b> — ${av >= 52 ? "কারখানা দ্রুত বাড়ছে, মানে তামা, অ্যালুমিনিয়াম, ইস্পাত, দস্তার অর্ডার বাড়ছে" : av >= 50 ? "কারখানা ধীরে বাড়ছে" : "কারখানা সংকুচিত, ধাতুর অর্ডার কমছে"}। ৫০-এর উপরে = বৃদ্ধি। চীনের সরকারি NBS PMI ${P.CNN ? num(P.CNN.v, 1) : "—"} (বড় রাষ্ট্রীয় কোম্পানি), বেসরকারি সমীক্ষার চেয়ে দুর্বল।`)}</p></div>
  <div class="card"><div class="sh">📈 ${Ws("PMI trend — previous vs now", "PMI প্রবণতা — আগে বনাম এখন")}</div>${multiChart(ser, "PMI", 50)}</div>
  <div class="card"><div class="sh">⚙️ ${Ws("Industrial production, % YoY", "শিল্প উৎপাদন, % YoY")}</div>${multiChart(ipSer, "IP", 0)}<p class="ev-t">${Ws("How much more (or less) factories, mines and utilities produced than a year earlier.", "কারখানা, খনি ও বিদ্যুৎ এক বছর আগের চেয়ে কত বেশি (বা কম) উৎপাদন করেছে।")}</p></div>
  <div class="card"><div class="sh">🏗 ${Ws("China construction — the world's biggest metal buyer", "চীনের নির্মাণ — বিশ্বের সবচেয়ে বড় ধাতু ক্রেতা")}</div>
  <div class="egrid">${fai ? `<a class="ekpi" href="${fai.url}" target="_blank" rel="noopener"><small>${Ws("Fixed-asset investment, YTD", "স্থায়ী সম্পদে বিনিয়োগ, বছর-থেকে")} ↗</small><b class="dn">${num(fai.v, 1)}%</b><span class="mut">${perL(fai.ref)} · ${Ws("prev", "আগে")} ${num(fai.p, 1)}%</span></a>` : ""}
  <a class="ekpi" href="${SRC.nbs[1]}" target="_blank" rel="noopener"><small>${Ws("Property investment, Jan–Oct", "রিয়েল এস্টেট বিনিয়োগ, জানু–অক্টো")} ↗</small><b class="dn">−21.6%</b><span class="mut">Jan–Sep −20.6%</span></a>
  <a class="ekpi" href="${SRC.steel[1]}" target="_blank" rel="noopener"><small>${Ws("New construction starts", "নতুন নির্মাণ শুরু")} ↗</small><b class="dn">−24.4%</b><span class="mut">Jan–Oct 2026</span></a>
  ${hs ? `<a class="ekpi" href="${hs.url}" target="_blank" rel="noopener"><small>${Ws("New home prices, YoY", "নতুন বাড়ির দাম, YoY")} ↗</small><b class="${hs.v < 0 ? "dn" : "up"}">${num(hs.v, 1)}%</b><span class="mut">${perL(hs.ref)}</span></a>` : ""}</div>
  <p class="ev-t">${W("China's property slump is in its 5th year: investment −21.6% and new building starts −24.4% this year, crude steel output −2.8% (Jan–Oct), and steel demand is expected to fall ~4% in 2026. This hits steel and iron ore the most. Copper and aluminium are partly protected because the State Grid is spending 35–40% more on power lines.", "চীনের রিয়েল এস্টেট মন্দা ৫ম বছরে: এ বছর বিনিয়োগ −২১.৬%, নতুন নির্মাণ −২৪.৪%, অপরিশোধিত ইস্পাত −২.৮% (জানু–অক্টো), ২০২৬-এ ইস্পাত চাহিদা ~৪% কমার আশা। ইস্পাত ও লৌহ আকরিকে সবচেয়ে বেশি আঘাত। তামা ও অ্যালুমিনিয়াম আংশিক সুরক্ষিত, কারণ স্টেট গ্রিড বিদ্যুৎ লাইনে ৩৫–৪০% বেশি খরচ করছে।")}</p>${srcL("nbs", "steel", "dc")}</div>
  <div class="egrid">${fred("houst", "🇺🇸 " + Ws("US housing starts", "আমেরিকার আবাসন শুরু"), Ws("k/yr", "হাজার/বছর"), 0)}${fred("ttlcons", "🇺🇸 " + Ws("US construction spending", "আমেরিকার নির্মাণ ব্যয়"), "$bn", 0)}</div>`;
}
const EVS = [["2020", 3.0], ["2021", 6.6], ["2022", 10.2], ["2023", 13.8], ["2024", 17.3], ["2025", 20.8], ["2026", 23, 1]];
const EVSH = {2020: 4, 2021: 9, 2022: 14, 2023: 18, 2024: 22, 2025: 25, 2026: 28};
function metInd() {
  const P = D.met.px, li = P.li, co = P.co, h = D.met.hist.li || [];
  const ev = ecoChart(EVS.map(([y, v, f]) => ({k: y, l: y + (f ? "f" : ""), v, f: !!f, fs: "IEA forecast"})), "bar", "M", "EV sales", 1);
  const dc = balBars([["2026", 500], ["2030", 1100, 1]], "kt").replace(/surplus|উদ্বৃত্ত/, Ws("copper used (kt)", "তামা ব্যবহার (kt)")).replace(/▼ (deficit|ঘাটতি)/, "");
  const card = (ic, t, body, src) => `<div class="card ecard"><div class="sh">${ic} ${ws(t)}</div>${body}${src}</div>`;
  return `<div class="card"><div class="sh">🚗 ${Ws("Electric car sales, million (share of all cars)", "ইলেকট্রিক গাড়ি বিক্রি, মিলিয়ন (সব গাড়ির অংশ)")}</div>${ev}
  <div class="chips">${Object.entries(EVSH).map(([y, s]) => `<span class="chip">${y}: ${s}%</span>`).join("")}</div>
  <p class="ev-t">${W("EV sales grew 20% to over 20 million in 2025 (1 in 4 new cars) and should reach ~23 million (28–29%) in 2026. Growth is slowing in China (subsidy changes) but Europe is +30% and emerging markets +75%. Each EV uses ~2.5–4× the copper of a petrol car, plus lithium, nickel/cobalt or LFP materials and graphite. EV batteries already needed over 950 GWh in 2024.",
    "২০২৫-এ EV বিক্রি ২০% বেড়ে ২ কোটির বেশি (প্রতি ৪টি নতুন গাড়ির ১টি), ২০২৬-এ ~২.৩ কোটি (২৮–২৯%) হওয়ার কথা। চীনে বৃদ্ধি ধীর (ভর্তুকি বদল), কিন্তু ইউরোপ +৩০%, উদীয়মান বাজার +৭৫%। প্রতিটি EV পেট্রোল গাড়ির ~২.৫–৪ গুণ তামা ব্যবহার করে, সাথে লিথিয়াম, নিকেল/কোবাল্ট বা LFP উপাদান ও গ্রাফাইট। ২০২৪-এই EV ব্যাটারিতে ৯৫০ GWh-এর বেশি লেগেছে।")}</p>${srcL("iea")}</div>
  <div class="egrid">
  ${card("🔋", {en: "Lithium — battery demand vs new supply", bn: "লিথিয়াম — ব্যাটারি চাহিদা বনাম নতুন জোগান"}, `${li ? `<a class="ekpi" href="${li.url}" target="_blank" rel="noopener"><small>${Ws("Lithium carbonate, China", "লিথিয়াম কার্বনেট, চীন")} ↗</small><b>¥${num(li.v, 0)}/t</b><span class="${li.chg > 0 ? "up" : "dn"}">${li.chg > 0 ? "▲" : "▼"} ${num(Math.abs(li.chg || 0), 2)}% · ${esc(li.d)}</span></a>` : ""}
    ${h.length > 2 ? ecoChart(h.map(([d, v]) => ({k: d, l: d.slice(8) + " " + MON3[+d.slice(5, 7) - 1], v})), "line", "¥", "lithium", 0) : ""}
    <p class="ev-t">${W("Demand: EVs + grid batteries (storage demand is the new driver). Supply: Chinese lepidolite restarts and African/Argentine projects. 2026 deficit (Benchmark −171 kt, Cochilco −79 kt) is expected to turn into a small surplus in 2027 (broker average +28 kt), so prices fell from the May peak.", "চাহিদা: EV + গ্রিড ব্যাটারি (স্টোরেজই নতুন চালক)। জোগান: চীনের লেপিডোলাইট খনি আবার চালু ও আফ্রিকা/আর্জেন্টিনার প্রকল্প। ২০২৬-এর ঘাটতি (Benchmark −১৭১ kt, Cochilco −৭৯ kt) ২০২৭-এ ছোট উদ্বৃত্তে যাওয়ার আশা (গড় +২৮ kt), তাই মে-র শীর্ষ থেকে দাম কমেছে।")}</p>`, srcL("lith"))}
  ${card("🖥", {en: "Copper — AI data centres & power grids", bn: "তামা — AI ডেটা সেন্টার ও বিদ্যুৎ গ্রিড"}, `${dc}<p class="ev-t">${W("AI data centres built in 2026 contain roughly 0.3–0.7 Mt of copper (central ~0.5 Mt); by 2030 data-centre demand could reach ~1.1 Mt a year — about 3% of world use. The grids that feed them need another 0.3–0.5 Mt. Total copper demand still grows only ~1.6% in 2026 because China's construction is weak — but this new demand is price-insensitive.", "২০২৬-এ তৈরি AI ডেটা সেন্টারে ~০.৩–০.৭ Mt তামা (মাঝামাঝি ~০.৫ Mt); ২০৩০-এ ডেটা সেন্টারের চাহিদা বছরে ~১.১ Mt হতে পারে — বিশ্ব ব্যবহারের ~৩%। এদের বিদ্যুৎ দিতে গ্রিডে আরও ০.৩–০.৫ Mt লাগে। চীনের নির্মাণ দুর্বল বলে ২০২৬-এ মোট চাহিদা মাত্র ~১.৬% বাড়ছে — কিন্তু এই নতুন চাহিদা দামের তোয়াক্কা করে না।")}</p>`, srcL("dc"))}
  ${card("🧲", {en: "Nickel, cobalt & battery chemistry", bn: "নিকেল, কোবাল্ট ও ব্যাটারি রসায়ন"}, `${co ? `<a class="ekpi" href="${co.url}" target="_blank" rel="noopener"><small>${Ws("Cobalt", "কোবাল্ট")} ↗</small><b>$${num(co.v, 0)}/t</b><span class="${co.chg > 0 ? "up" : "dn"}">${co.chg > 0 ? "▲" : "▼"} ${num(Math.abs(co.chg || 0), 2)}% · ${esc(co.d)}</span></a>` : ""}<p class="ev-t">${W("Cheaper LFP (lithium-iron-phosphate) batteries now dominate China's EVs and grid storage. They use no nickel or cobalt, which caps nickel demand growth. Cobalt is the opposite story: Congo (about 70% of supply) has limited exports with quotas since Oct 2025, so the IEA sees a cobalt deficit from 2026.", "সস্তা LFP ব্যাটারি এখন চীনের EV ও গ্রিড স্টোরেজে প্রধান। এতে নিকেল বা কোবাল্ট লাগে না, তাই নিকেলের চাহিদা বৃদ্ধি সীমিত। কোবাল্ট উল্টো: কঙ্গো (~৭০% জোগান) অক্টো ২০২৫ থেকে কোটা দিয়ে রপ্তানি সীমিত করেছে, তাই IEA ২০২৬ থেকে কোবাল্ট ঘাটতি দেখছে।")}</p>`, srcL("ieacm"))}
  ${card("☀️", {en: "Aluminium & tin — solar, light vehicles, chips", bn: "অ্যালুমিনিয়াম ও টিন — সোলার, হালকা গাড়ি, চিপ"}, `<p class="ev-t">${W("Aluminium goes into solar-panel frames, power cables, EV bodies and packaging. Tin is the solder in every circuit board, so AI servers and electronics push it up — the World Bank expects a record ~$51,000/t average for tin in 2026.", "অ্যালুমিনিয়াম লাগে সোলার প্যানেলের ফ্রেম, বিদ্যুৎ কেবল, EV বডি ও প্যাকেজিংয়ে। টিন প্রতিটি সার্কিট বোর্ডের সোল্ডার, তাই AI সার্ভার ও ইলেকট্রনিক্স দাম বাড়ায় — বিশ্বব্যাংক ২০২৬-এ টিনের রেকর্ড গড় ~$৫১,০০০/t আশা করে।")}</p>`, srcL("wb"))}</div>`;
}
function metMacro() {
  const Wd = D.met.world || {}, gdp = Wd.NGDP_RPCH || {}, inf = Wd.PCPIPCH || {};
  const yp = (a, f) => (a || []).filter(([y]) => y >= "2016").map(([y, v]) => ({k: y, l: y.slice(2) + (+y > yNow() || (+y === yNow()) ? "f" : ""), v}));
  const ser = [["WEOWORLD", {en: "World", bn: "বিশ্ব"}, "#00f0ff"], ["ADVEC", {en: "Advanced", bn: "উন্নত"}, "#ffd23f"], ["OEMDC", {en: "Emerging", bn: "উদীয়মান"}, "#ff2bd6"]].map(([g, n, col]) => ({name: ws(n), col, pts: yp(gdp[g])}));
  const iser = [["WEOWORLD", {en: "World inflation", bn: "বিশ্ব মুদ্রাস্ফীতি"}, "#ff7a45"]].map(([g, n, col]) => ({name: ws(n), col, pts: yp(inf[g])}));
  const w = Object.fromEntries(gdp.WEOWORLD || []), g26 = w[yNow()] ?? w[String(yNow())], g27 = w[String(yNow() + 1)];
  const useries = [["US", "#00f0ff"], ["CN", "#ff2bd6"], ["IN", "#2dffa2"], ["JP", "#9b8cff"]].map(([c, col]) => { const E = D.eco && D.eco.countries[c]; return {name: ECO_CTRY[c].f + " " + ws(ECO_CTRY[c]), col, pts: ((E && (E.m.unemp || E.q.unemp)) || []).slice(-36).map(([k, v]) => ({k, v, l: k.includes("Q") ? k.slice(5) + " " + k.slice(2, 4) : MON3[+k.slice(5, 7) - 1] + " " + k.slice(2, 4)}))}; }).filter(s => s.pts.length);
  const nfp = (D.data || []).find(d => d.id === "us_nfp"), ur = (D.data || []).find(d => d.id === "us_unrate");
  return `<div class="card"><div class="sh">🌍 ${Ws("World GDP growth, % — past, now, IMF forecast", "বিশ্ব GDP বৃদ্ধি, % — অতীত, এখন, IMF পূর্বাভাস")} <a class="ev-t" href="https://www.imf.org/external/datamapper/NGDP_RPCH@WEO/WEOWORLD/ADVEC/OEMDC" target="_blank" rel="noopener">IMF ↗</a></div>${multiChart(ser, "GDP", 0)}
  <p class="ev-t">${W(`The IMF sees world growth at <b>${num(g26, 1)}%</b> in ${yNow()} and <b>${num(g27, 1)}%</b> in ${yNow() + 1} ("f" = forecast). Metals demand follows emerging-market growth most closely, because building roads, grids and homes uses far more metal per dollar than services do. The Middle East war and a possible AI-investment slowdown are the main downside risks.`,
    `IMF-এর হিসাবে ${yNow()}-এ বিশ্ব বৃদ্ধি <b>${num(g26, 1)}%</b>, ${yNow() + 1}-এ <b>${num(g27, 1)}%</b> ("f" = পূর্বাভাস)। ধাতুর চাহিদা সবচেয়ে বেশি উদীয়মান দেশের বৃদ্ধির সাথে চলে, কারণ রাস্তা, গ্রিড, বাড়ি বানাতে পরিষেবার চেয়ে ডলারপ্রতি অনেক বেশি ধাতু লাগে। মধ্যপ্রাচ্যের যুদ্ধ ও AI বিনিয়োগ ধীর হওয়া প্রধান ঝুঁকি।`)}</p>${srcL("imf")}</div>
  <div class="card"><div class="sh">💸 ${Ws("World inflation, %", "বিশ্ব মুদ্রাস্ফীতি, %")}</div>${multiChart(iser, "CPI", null)}<p class="ev-t">${Ws("Higher inflation keeps interest rates high, which raises the cost of holding metal stocks and slows building. Metals are also bought as an inflation hedge.", "উঁচু মুদ্রাস্ফীতি সুদ উঁচু রাখে, ফলে ধাতু মজুত রাখার খরচ বাড়ে ও নির্মাণ ধীর হয়। ধাতু মুদ্রাস্ফীতি থেকে বাঁচতেও কেনা হয়।")}</p></div>
  <div class="card"><div class="sh">👷 ${Ws("Employment — unemployment rate, %", "কর্মসংস্থান — বেকারত্বের হার, %")}</div>${multiChart(useries, "unemployment", null)}
  ${nfp ? `<p class="ev-t">${W(`US jobs: the latest payrolls report showed <b>${num(nfp.v, 0)}K</b> jobs${ur ? `, unemployment ${num(ur.v, 1)}%` : ""}. More jobs → more spending on homes, cars and appliances → more metal demand. Weak jobs push the Fed toward rate cuts, which weakens the dollar — a weaker dollar usually lifts metal prices.`, `আমেরিকার চাকরি: সর্বশেষ রিপোর্টে <b>${num(nfp.v, 0)}K</b> চাকরি${ur ? `, বেকারত্ব ${num(ur.v, 1)}%` : ""}। বেশি চাকরি → বাড়ি, গাড়ি, যন্ত্রে বেশি খরচ → বেশি ধাতুর চাহিদা। দুর্বল চাকরি Fed-কে সুদ কমাতে ঠেলে, ডলার দুর্বল হয় — দুর্বল ডলারে সাধারণত ধাতুর দাম বাড়ে।`)}</p>` : ""}</div>`;
}
const GEO = [
  {m: ["al"], d: "Mar 2026 →", s: 2, t: L2("Gulf war: smelters hit, Hormuz shipping disrupted", "উপসাগরীয় যুদ্ধ: স্মেল্টারে আঘাত, হরমুজে জাহাজ বাধা"), x: L2("Removed ~3 Mt of aluminium output in 2026; restart under way (EGA Al Taweelah). Keeps aluminium in deficit.", "২০২৬-এ ~৩ Mt অ্যালুমিনিয়াম উৎপাদন বন্ধ; পুনরায় চালু হচ্ছে (EGA Al Taweelah)। অ্যালুমিনিয়ামকে ঘাটতিতে রাখে।"), src: "alu"},
  {m: ["cu"], d: L2("Jan 2027?", "জানু ২০২৭?"), s: 1, t: L2("US tariff on refined copper (Section 232)", "পরিশোধিত তামায় মার্কিন শুল্ক (সেকশন ২৩২)"), x: L2("50% tariff already on semi-finished copper since Aug 2025. Phased 15% (2027) and 30% (2028) on refined copper has been flagged, not confirmed. Pulls metal into the US and drains LME/Asian stocks.", "আধা-তৈরি তামায় আগস্ট ২০২৫ থেকে ৫০% শুল্ক। পরিশোধিত তামায় ধাপে ১৫% (২০২৭) ও ৩০% (২০২৮) ইঙ্গিত দেওয়া হয়েছে, নিশ্চিত নয়। ধাতু আমেরিকায় টানে, LME/এশিয়ার মজুত কমায়।"), src: "cu232"},
  {m: ["li", "co", "ni"], d: L2("until 27 Jan 2027", "২৭ জানু ২০২৭ পর্যন্ত"), s: 1, t: L2("China's export controls (gallium, germanium, antimony, rare earths, graphite)", "চীনের রপ্তানি নিয়ন্ত্রণ (গ্যালিয়াম, জার্মেনিয়াম, অ্যান্টিমনি, রেয়ার আর্থ, গ্রাফাইট)"), x: L2("Bans to the US are suspended to 27 Jan 2027 under the trade truce; China still controls 16 minerals and over half the processing of 16 of 23 critical minerals. Rare-earth magnets matter for India's EV and electronics makers.", "বাণিজ্য বিরতিতে আমেরিকায় নিষেধাজ্ঞা ২৭ জানু ২০২৭ পর্যন্ত স্থগিত; চীন এখনও ১৬টি খনিজ নিয়ন্ত্রণ করে ও ২৩টির মধ্যে ১৬টির অর্ধেকের বেশি প্রক্রিয়াকরণ করে। রেয়ার-আর্থ চুম্বক ভারতের EV ও ইলেকট্রনিক্স নির্মাতাদের জন্য গুরুত্বপূর্ণ।"), src: "cnexp"},
  {m: ["ni"], d: L2("yearly (RKAB)", "বার্ষিক (RKAB)"), s: 1, t: L2("Indonesia's nickel mining quotas", "ইন্দোনেশিয়ার নিকেল খনন কোটা"), x: L2("Indonesia (60%+ of supply) cut 2026 quotas and bans ore exports. The 2027 quota decides whether nickel is in surplus or deficit.", "ইন্দোনেশিয়া (৬০%+ জোগান) ২০২৬-এর কোটা কমিয়েছে ও আকরিক রপ্তানি নিষিদ্ধ। ২০২৭-এর কোটাই ঠিক করবে উদ্বৃত্ত না ঘাটতি।"), src: "insg"},
  {m: ["co"], d: "Oct 2025 →", s: 2, t: L2("Congo cobalt export quotas", "কঙ্গোর কোবাল্ট রপ্তানি কোটা"), x: L2("The DRC replaced its export ban with quotas — the IEA expects a cobalt deficit from 2026.", "DRC রপ্তানি নিষেধাজ্ঞার বদলে কোটা চালু করেছে — IEA ২০২৬ থেকে কোবাল্ট ঘাটতি আশা করে।"), src: "ieacm"},
  {m: ["cu"], d: "2025–2027", s: 1, t: L2("Mine accidents: Grasberg, Kamoa-Kakula, El Teniente", "খনি দুর্ঘটনা: Grasberg, Kamoa-Kakula, El Teniente"), x: L2("Grasberg (4% of world copper) returns to full output only in 2027. These shocks keep concentrate short.", "Grasberg (বিশ্বের ৪% তামা) পুরো উৎপাদনে ফিরবে কেবল ২০২৭-এ। এই ধাক্কায় কনসেনট্রেট কম থাকে।"), src: "sp"}];
const RES = [["🇨🇳", L2("China — State Reserve Bureau", "চীন — রাষ্ট্রীয় রিজার্ভ ব্যুরো"), L2("Biggest metal stockpile in the world. New rules (May 2026) force a 5-year minimum hold; copper reserve being expanded, possibly with concentrates.", "বিশ্বের সবচেয়ে বড় ধাতু মজুত। নতুন নিয়ম (মে ২০২৬) অন্তত ৫ বছর ধরে রাখা বাধ্যতামূলক; তামার রিজার্ভ বাড়ানো হচ্ছে, সম্ভবত কনসেনট্রেট সহ।"), 2, "cnres"],
  ["🇺🇸", L2("US — Defense stockpile + Project Vault", "আমেরিকা — প্রতিরক্ষা মজুত + Project Vault"), L2("Pentagon committed $2 bn for FY2026 purchases (vs $1.3 bn of total assets in 2023); Project Vault is a new $12 bn commercial reserve. Both buy in already tight markets.", "পেন্টাগন FY2026-এ $২০০ কোটি কেনার প্রতিশ্রুতি দিয়েছে (২০২৩-এ মোট সম্পদ $১৩০ কোটি); Project Vault নতুন $১,২০০ কোটির বাণিজ্যিক রিজার্ভ। দুটোই টাইট বাজার থেকে কিনছে।"), 2, "stock"],
  ["🇮🇳", L2("India — National Critical Mineral Mission / stockpile", "ভারত — ন্যাশনাল ক্রিটিক্যাল মিনারেল মিশন / মজুত"), L2("Still at the planning stage (public-private model). KABIL buys lithium/cobalt assets abroad (Argentina, Australia).", "এখনও পরিকল্পনা পর্যায়ে (সরকারি-বেসরকারি মডেল)। KABIL বিদেশে লিথিয়াম/কোবাল্ট সম্পদ কেনে (আর্জেন্টিনা, অস্ট্রেলিয়া)।"), 0, "inres"],
  ["🇯🇵🇪🇺", L2("Japan (JOGMEC) & EU (Critical Raw Materials Act)", "জাপান (JOGMEC) ও ইইউ (ক্রিটিক্যাল কাঁচামাল আইন)"), L2("Also building reserves — more state buyers competing for the same metal.", "এরাও মজুত গড়ছে — একই ধাতুর জন্য আরও বেশি রাষ্ট্রীয় ক্রেতা।"), 1, "stock"]];
function metGeo() {
  const risk = ["cu", "al", "zn", "ni", "li", "co"].map(m => [m, GEO.filter(g => g.m.includes(m)).reduce((s, g) => s + g.s, 0) + (m === "cu" ? 2 : 0)]);
  const mx = Math.max(...risk.map(r => r[1]));
  return `<div class="card"><div class="sh">🛡 ${Ws("Geopolitical supply risk by metal", "ধাতু অনুযায়ী ভূরাজনৈতিক জোগান ঝুঁকি")}</div>${risk.map(([m, v]) => `<div class="hbarrow"><span>${ws(MET_N[m])}</span><i style="width:${v / mx * 100}%;background:${v >= 4 ? "var(--dn)" : v >= 2 ? "#ffd23f" : "var(--up)"}"></i><b>${v >= 4 ? Ws("High", "উচ্চ") : v >= 2 ? Ws("Medium", "মাঝারি") : Ws("Low", "কম")}</b></div>`).join("")}
  <p class="ev-t">${Ws("MacroLens study score: counts the live risks below (2 = in force, 1 = possible), plus state stockpiling for copper. Not an official index.", "MacroLens-এর পড়ার স্কোর: নিচের সক্রিয় ঝুঁকি গোনা (২ = চালু, ১ = সম্ভাব্য), তামায় রাষ্ট্রীয় মজুত যোগ। সরকারি সূচক নয়।")}</p></div>
  <div class="card"><div class="sh">⚠️ ${Ws("What to watch — policy & conflict", "নজর রাখুন — নীতি ও সংঘাত")}</div>${GEO.map(g => `<div class="citem ${g.s >= 2 ? "cneg" : ""}"><div class="csig">${g.s >= 2 ? "🔴" : "🟡"} <b>${ws(g.t)}</b> <small class="ev-t">${typeof g.d === "string" ? g.d : ws(g.d)} · ${g.m.map(m => ws(MET_N[m])).join(", ")}</small></div><div class="cmean">${W(g.x.en, g.x.bn)}</div>${srcL(g.src)}</div>`).join("")}</div>
  <div class="card"><div class="sh">🏦 ${Ws("Strategic reserves — governments buying metal", "কৌশলগত মজুত — সরকার ধাতু কিনছে")}</div>${RES.map(([f, t, x, s, src]) => `<div class="citem ${s >= 2 ? "cpos" : ""}"><div class="csig">${f} <b>${ws(t)}</b></div><div class="cmean">${W(x.en, x.bn)}</div>${srcL(src)}</div>`).join("")}
  <p class="ev-t">${Ws("Why it matters: when governments stockpile, metal leaves the market for years. That supports prices and makes shortages worse during supply shocks.", "কেন গুরুত্বপূর্ণ: সরকার মজুত করলে ধাতু বহু বছর বাজারের বাইরে থাকে। এতে দাম টিকে থাকে, জোগানের ধাক্কায় ঘাটতি বাড়ে।")}</p></div>`;
}
/* conclusions: live numbers -> cause & effect -> Indian sectors */
Object.assign(SEC, {cables: [{en: "Cables & wires", bn: "কেবল ও তার"}, "POLYCAB, KEI, FINCABLES, HAVELLS"], hcopper: [{en: "Copper miner", bn: "তামা খনি"}, "HINDCOPPER"],
  alu: [{en: "Aluminium producers", bn: "অ্যালুমিনিয়াম উৎপাদক"}, "HINDALCO, NATIONALUM, VEDL"], zincp: [{en: "Zinc & lead producer", bn: "দস্তা ও সিসা উৎপাদক"}, "HINDZINC, VEDL"],
  battery: [{en: "Battery makers", bn: "ব্যাটারি নির্মাতা"}, "EXIDEIND, ARE&M"], durables: [{en: "ACs & appliances", bn: "এসি ও যন্ত্রপাতি"}, "VOLTAS, BLUESTARCO, HAVELLS"],
  ironore: [{en: "Iron ore miner", bn: "লৌহ আকরিক খনি"}, "NMDC"], ev: [{en: "EV & auto makers", bn: "EV ও গাড়ি নির্মাতা"}, "TATAMOTORS, M&M"], stainless: [{en: "Stainless steel", bn: "স্টেইনলেস স্টিল"}, "JSL"]});
function cMetSD() {
  const out = [], mom = k => { const m = D.met.mon[k] || [], x = D.met.px[k]; if (!x || m.length < 4 || x.cur !== "USD") return null; return (x.t / m[m.length - 4][1] - 1) * 100; };
  const cu = mom("cu"), al = mom("al"), zn = mom("zn"), ni = mom("ni");
  out.push(CF(cu != null && cu < -5 ? 0 : 1, CL(`Copper: small official surplus (+104 kt 2026) but mines are short${cu != null ? `; price ${cu >= 0 ? "+" : ""}${num(cu, 1)}% vs 3 months ago` : ""}`, `তামা: ছোট সরকারি উদ্বৃত্ত (+১০৪ kt ২০২৬) কিন্তু খনিতে ঘাটতি${cu != null ? `; ৩ মাস আগের তুলনায় দাম ${cu >= 0 ? "+" : ""}${num(cu, 1)}%` : ""}`),
    CL("Copper stays expensive (World Bank: ~$13,000/t average through 2027).", "তামা দামি থাকবে (বিশ্বব্যাংক: ২০২৭ পর্যন্ত গড় ~$১৩,০০০/t)।"), ["hcopper", "metals"], ["cables", "durables"],
    CL("Hindustan Copper sells at LME-linked prices, so high prices lift profit. Cable and AC makers buy copper as raw material — they pass costs on with a lag, so margins get squeezed first.", "হিন্দুস্তান কপার LME-দামে বিক্রি করে, তাই উঁচু দামে লাভ বাড়ে। কেবল ও এসি নির্মাতা তামা কাঁচামাল হিসেবে কেনে — খরচ দেরিতে চাপায়, তাই আগে মার্জিন কমে।")));
  out.push(CF(1, CL("Aluminium: deficit in 2026 (Gulf smelter outages)", "অ্যালুমিনিয়াম: ২০২৬-এ ঘাটতি (উপসাগরের স্মেল্টার বন্ধ)"), CL(`Prices supported${al != null ? ` (${al >= 0 ? "+" : ""}${num(al, 1)}% vs 3 months ago)` : ""}; Indian producers have their own bauxite and power.`, `দাম সমর্থিত${al != null ? ` (৩ মাসে ${al >= 0 ? "+" : ""}${num(al, 1)}%)` : ""}; ভারতীয় উৎপাদকের নিজস্ব বক্সাইট ও বিদ্যুৎ আছে।`),
    ["alu"], ["auto", "durables"], CL("Hindalco, Nalco and Vedanta are low-cost integrated producers: a higher world price goes straight to profit, while Gulf competitors are offline. Car and appliance makers pay more for aluminium parts.", "হিন্ডালকো, নালকো, বেদান্ত কম খরচের সমন্বিত উৎপাদক: বিশ্বে দাম বাড়লে সরাসরি লাভ, যখন উপসাগরের প্রতিযোগী বন্ধ। গাড়ি ও যন্ত্র নির্মাতাকে অ্যালুমিনিয়াম যন্ত্রাংশে বেশি দিতে হয়।")));
  out.push(CF(1, CL(`Zinc: 88 kt deficit in 2026, thin surplus in 2027${zn != null ? `; price ${zn >= 0 ? "+" : ""}${num(zn, 1)}% vs 3 months ago` : ""}`, `দস্তা: ২০২৬-এ ৮৮ kt ঘাটতি, ২০২৭-এ সামান্য উদ্বৃত্ত${zn != null ? `; দাম ৩ মাসে ${zn >= 0 ? "+" : ""}${num(zn, 1)}%` : ""}`), CL("Firm zinc prices now, easing later.", "এখন দস্তার দাম দৃঢ়, পরে নরম।"),
    ["zincp"], ["steel"], CL("Hindustan Zinc is among the world's lowest-cost miners, so it gains most. Galvanised steel makers pay more for coating zinc.", "হিন্দুস্তান জিঙ্ক বিশ্বের সবচেয়ে কম খরচের খনিগুলোর একটি, তাই বেশি লাভবান। গ্যালভানাইজড ইস্পাত নির্মাতাকে প্রলেপের দস্তায় বেশি দিতে হয়।")));
  out.push(CF(-1, CL("Nickel & lead: surplus in 2026 and 2027", "নিকেল ও সিসা: ২০২৬ ও ২০২৭-এ উদ্বৃত্ত"), CL(`No shortage pressure${ni != null ? ` (nickel ${ni >= 0 ? "+" : ""}${num(ni, 1)}% in 3 months)` : ""}.`, `ঘাটতির চাপ নেই${ni != null ? ` (নিকেল ৩ মাসে ${ni >= 0 ? "+" : ""}${num(ni, 1)}%)` : ""}।`),
    ["stainless", "battery"], [], CL("Cheap nickel helps stainless steel makers; cheap lead keeps lead-acid battery costs low for Exide and Amara Raja.", "সস্তা নিকেল স্টেইনলেস নির্মাতাকে সাহায্য করে; সস্তা সিসা Exide ও অমর রাজার ব্যাটারি খরচ কম রাখে।")));
  return out;
}
function cMetMfg() {
  const P = D.met.pmi, v = ["US", "CN", "EU", "IN", "JP"].map(c => P[c] && P[c].v).filter(x => x != null), av = v.reduce((s, x) => s + x, 0) / (v.length || 1), fai = D.met.cons.cn_fai, out = [];
  out.push(av >= 51 ? CF(1, CL(`Global factories expanding (PMI average ${num(av, 1)})`, `বিশ্বের কারখানা বাড়ছে (PMI গড় ${num(av, 1)})`), CL("More orders for metals in the next 2–3 months.", "আগামী ২–৩ মাসে ধাতুর বেশি অর্ডার।"), ["metals", "capgoods", "cables"], [], CL("PMI new orders lead metal consumption by a few months: factories buy copper, aluminium and steel to fill them.", "PMI-র নতুন অর্ডার কয়েক মাস আগে ধাতু ব্যবহারের ইঙ্গিত দেয়: অর্ডার মেটাতে কারখানা তামা, অ্যালুমিনিয়াম, ইস্পাত কেনে।"))
    : CF(-1, CL(`Global factories weak (PMI average ${num(av, 1)})`, `বিশ্বের কারখানা দুর্বল (PMI গড় ${num(av, 1)})`), CL("Metal orders slow.", "ধাতুর অর্ডার কমছে।"), [], ["metals", "steel"], CL("Fewer orders mean less metal bought.", "কম অর্ডার মানে কম ধাতু কেনা।")));
  if (fai && fai.v < 0) out.push(CF(-1, CL(`China fixed investment ${num(fai.v, 1)}% YTD, property −21.6%`, `চীনের স্থায়ী বিনিয়োগ ${num(fai.v, 1)}%, রিয়েল এস্টেট −২১.৬%`), CL("China builds less, so it exports surplus steel cheaply.", "চীন কম নির্মাণ করছে, তাই উদ্বৃত্ত ইস্পাত সস্তায় রপ্তানি করে।"),
    [], ["steel", "ironore"], CL("Weak Chinese construction lowers iron-ore prices (NMDC) and floods Asia with cheap steel, pressuring Tata Steel, JSW and SAIL prices in India despite safeguard duties.", "দুর্বল চীনা নির্মাণ লৌহ আকরিকের দাম কমায় (NMDC) ও এশিয়ায় সস্তা ইস্পাত ভাসায়, সুরক্ষা শুল্ক সত্ত্বেও টাটা স্টিল, JSW, SAIL-এর দামে চাপ।")));
  if (P.IN && P.IN.v >= 55) out.push(CF(1, CL(`India PMI ${num(P.IN.v, 1)} — the strongest of the big economies`, `ভারতের PMI ${num(P.IN.v, 1)} — বড় অর্থনীতিগুলোর মধ্যে সবচেয়ে শক্তিশালী`), CL("India's own metal demand is growing fast.", "ভারতের নিজের ধাতু চাহিদা দ্রুত বাড়ছে।"), ["steel", "cement", "cables", "capgoods"], [], CL("Domestic infrastructure, housing and factories keep Indian steel, cable and capital-goods volumes rising even when China is weak.", "দেশীয় অবকাঠামো, আবাসন ও কারখানা চীন দুর্বল থাকলেও ভারতীয় ইস্পাত, কেবল ও ক্যাপিটাল গুডসের বিক্রি বাড়ায়।")));
  return out;
}
function cMetInd() {
  const li = D.met.px.li, h = D.met.hist.li || [], out = [];
  out.push(CF(1, CL("Lithium prices well below the May 2026 peak; 2027 near balance", "লিথিয়ামের দাম মে ২০২৬-এর শীর্ষের অনেক নিচে; ২০২৭ প্রায় ভারসাম্যে"), CL(`Battery cell costs fall${li ? ` (¥${num(li.v, 0)}/t)` : ""}.`, `ব্যাটারি সেলের খরচ কমছে${li ? ` (¥${num(li.v, 0)}/t)` : ""}।`),
    ["ev", "battery"], [], CL("Cheaper lithium lowers EV and storage-battery costs, helping EV makers' margins and new lithium-cell plants in India.", "সস্তা লিথিয়াম EV ও স্টোরেজ ব্যাটারির খরচ কমায়, EV নির্মাতার মার্জিন ও ভারতের নতুন লিথিয়াম-সেল কারখানাকে সাহায্য করে।")));
  out.push(CF(1, CL("AI data centres & grids: ~0.5 Mt copper in 2026 → ~1.1 Mt by 2030", "AI ডেটা সেন্টার ও গ্রিড: ২০২৬-এ ~০.৫ Mt তামা → ২০৩০-এ ~১.১ Mt"), CL("Structural, price-insensitive demand for copper, aluminium and power equipment.", "তামা, অ্যালুমিনিয়াম ও বিদ্যুৎ সরঞ্জামের কাঠামোগত, দাম-নিরপেক্ষ চাহিদা।"),
    ["cables", "power", "capgoods", "hcopper"], [], CL("Data centres and transmission lines need cables, transformers and switchgear — India's cable makers and T&D companies get the volumes.", "ডেটা সেন্টার ও ট্রান্সমিশন লাইনে কেবল, ট্রান্সফর্মার, সুইচগিয়ার লাগে — ভারতের কেবল ও T&D কোম্পানি বিক্রি পায়।")));
  out.push(CF(-1, CL("LFP batteries replacing nickel/cobalt chemistries", "LFP ব্যাটারি নিকেল/কোবাল্ট রসায়ন সরাচ্ছে"), CL("Slower nickel demand growth.", "নিকেলের চাহিদা বৃদ্ধি ধীর।"), [], ["stainless"], CL("Less battery pull keeps nickel prices capped — good for stainless users, bad for nickel miners (none listed in India).", "ব্যাটারির টান কম থাকায় নিকেলের দাম আটকে থাকে।")));
  return out;
}
function cMetMacro() {
  const w = Object.fromEntries((D.met.world.NGDP_RPCH || {}).WEOWORLD || []), g26 = w[String(yNow())], g27 = w[String(yNow() + 1)], out = [];
  if (g26 != null && g27 != null) out.push(g27 >= g26 ? CF(1, CL(`World growth to pick up: ${num(g26, 1)}% → ${num(g27, 1)}%`, `বিশ্ব বৃদ্ধি বাড়বে: ${num(g26, 1)}% → ${num(g27, 1)}%`), CL("Supports metal demand next year.", "আগামী বছর ধাতুর চাহিদা সমর্থিত।"), ["metals", "alu", "zincp"], [], CL("Faster global growth means more building, cars and machinery, all metal-intensive.", "দ্রুত বিশ্ব বৃদ্ধি মানে বেশি নির্মাণ, গাড়ি ও যন্ত্র — সবই ধাতু-নির্ভর।"))
    : CF(-1, CL(`World growth to slow: ${num(g26, 1)}% → ${num(g27, 1)}%`, `বিশ্ব বৃদ্ধি কমবে: ${num(g26, 1)}% → ${num(g27, 1)}%`), CL("Weaker metal demand ahead.", "সামনে ধাতুর চাহিদা দুর্বল।"), [], ["metals", "steel"], CL("Slower growth cuts metal-intensive spending.", "ধীর বৃদ্ধিতে ধাতু-নির্ভর খরচ কমে।")));
  const nfp = (D.data || []).find(d => d.id === "us_nfp");
  if (nfp && nfp.v < 50) out.push(CF(0, CL(`US jobs weak (${num(nfp.v, 0)}K)`, `আমেরিকার চাকরি দুর্বল (${num(nfp.v, 0)}K)`), CL("Fed more likely to cut → weaker dollar, but weaker US demand.", "Fed-এর সুদ কমানোর সম্ভাবনা → দুর্বল ডলার, কিন্তু মার্কিন চাহিদাও দুর্বল।"), ["metals"], ["it"], CL("A weaker dollar makes dollar-priced metals cheaper for other buyers and lifts prices; at the same time slower US hiring is a risk for Indian IT exporters.", "দুর্বল ডলারে অন্যদের জন্য ধাতু সস্তা হয়, দাম বাড়ে; একই সাথে মার্কিন নিয়োগ ধীর হওয়া ভারতীয় আইটি-র ঝুঁকি।")));
  return out;
}
function cMetGeo() {
  return [CF(1, CL("Gulf aluminium outages + state stockpiling (China, US)", "উপসাগরের অ্যালুমিনিয়াম বন্ধ + রাষ্ট্রীয় মজুত (চীন, আমেরিকা)"), CL("Supply-side support for aluminium and copper prices.", "অ্যালুমিনিয়াম ও তামার দামে জোগান-পক্ষের সমর্থন।"), ["alu", "hcopper", "metals"], ["cables", "auto"], CL("Metal locked in reserves or lost to war is not available to buyers, so producers earn more and users pay more.", "মজুতে আটকে থাকা বা যুদ্ধে হারানো ধাতু ক্রেতার কাছে পৌঁছায় না, তাই উৎপাদক বেশি পায়, ব্যবহারকারী বেশি দেয়।")),
    CF(-1, CL("China's critical-mineral export controls (suspension ends 27 Jan 2027)", "চীনের ক্রিটিক্যাল খনিজ রপ্তানি নিয়ন্ত্রণ (স্থগিতাদেশ শেষ ২৭ জানু ২০২৭)"), CL("Risk of shortages of rare-earth magnets, graphite and gallium.", "রেয়ার-আর্থ চুম্বক, গ্রাফাইট, গ্যালিয়ামের ঘাটতির ঝুঁকি।"), [], ["ev", "electronics"], CL("Indian EV motors and electronics depend on Chinese magnets and inputs; licences can be delayed at any time.", "ভারতীয় EV মোটর ও ইলেকট্রনিক্স চীনা চুম্বক ও উপাদানে নির্ভর; যেকোনো সময় লাইসেন্স আটকে যেতে পারে।")),
    CF(0, CL("Possible US tariff on refined copper from 2027", "২০২৭ থেকে পরিশোধিত তামায় সম্ভাব্য মার্কিন শুল্ক"), CL("Copper flows into the US, tightening supply elsewhere.", "তামা আমেরিকায় যায়, অন্যত্র জোগান কমে।"), ["hcopper"], ["cables"], CL("Metal pulled into US warehouses leaves fewer tonnes for Asia, lifting LME and MCX prices.", "মার্কিন গুদামে টানা ধাতু এশিয়ার জন্য কম রাখে, LME ও MCX দাম বাড়ায়।"))];
}

/* ---------- 6 · supply-disruption news by metal (5T: mining, smelting/refining, production, exports) ---------- */
const MN = {m: "cu", f: "all", st: "all"};
const MN_METALS = ["cu", "al", "zn", "ni", "pb", "sn", "li", "co"];
const MN_STAGE = {mine: ["⛏", {en: "Ore mining", bn: "আকরিক খনন"}], smelt: ["🔥", {en: "Smelting / refining", bn: "গলানো / পরিশোধন"}], prod: ["🏭", {en: "Production / output", bn: "উৎপাদন"}], export: ["🚢", {en: "Export / trade", bn: "রপ্তানি / বাণিজ্য"}]};
const MN_CAUSE = {labour: ["👷", {en: "Labour strike", bn: "শ্রমিক ধর্মঘট"}], weather: ["🌧", {en: "Weather / rain / flood", bn: "আবহাওয়া / বৃষ্টি / বন্যা"}], accident: ["⚠️", {en: "Accident", bn: "দুর্ঘটনা"}],
  power: ["⚡", {en: "Power / energy cost", bn: "বিদ্যুৎ / জ্বালানি খরচ"}], policy: ["📜", {en: "Govt policy / ban / quota", bn: "সরকারি নীতি / নিষেধ / কোটা"}], unrest: ["✊", {en: "Protest / blockade", bn: "বিক্ষোভ / অবরোধ"}],
  war: ["💥", {en: "War / attack", bn: "যুদ্ধ / হামলা"}], tech: ["🔧", {en: "Maintenance / technical", bn: "রক্ষণাবেক্ষণ / যান্ত্রিক"}]};
/* the 5T key countries (from the Base Metals chapter) — a disruption there matters more */
const MN_5T = {cu: ["CL", "PE", "AU", "CA", "CN", "CD", "JP", "ZM", "ID", "PA"], al: ["AU", "GN", "CN", "IN", "RU", "CA", "AE", "BH"], zn: ["CN", "AU", "KR", "IN", "CA", "PE", "BO", "NL", "BE"],
  ni: ["ID", "RU", "CN", "PH", "AU", "BR", "NC"], pb: ["CN", "PE", "MX", "US", "KR", "IN", "AU"], sn: ["CN", "ID", "MM", "PE", "BO", "BR"], li: ["AU", "CL", "CN", "AR", "ZW"], co: ["CD", "ID", "AU", "CN"]};
const MN_5TTXT = {
  cu: L2("Ore: Chile, Peru, Australia, Canada · Refining: China (~45%), Chile, DR Congo, Japan · Exporters: Chile, Peru, Australia, Canada · Companies: Codelco, Glencore · Smelters: Guixi (Jiangxi Copper), Birla Copper (Hindalco)", "আকরিক: চিলি, পেরু, অস্ট্রেলিয়া, কানাডা · পরিশোধন: চীন (~৪৫%), চিলি, DR কঙ্গো, জাপান · রপ্তানিকারক: চিলি, পেরু, অস্ট্রেলিয়া, কানাডা · কোম্পানি: Codelco, Glencore · স্মেল্টার: Guixi, Birla Copper (Hindalco)"),
  al: L2("Bauxite: Australia, Guinea, China · Refining/smelting: China (>50%), India, Russia, Canada · Exporters: Canada, UAE, Russia · Companies: China Hongqiao, Chalco, Rusal, Rio Tinto · Smelters: EGA (Dubai)", "বক্সাইট: অস্ট্রেলিয়া, গিনি, চীন · পরিশোধন: চীন (৫০%+), ভারত, রাশিয়া, কানাডা · রপ্তানিকারক: কানাডা, UAE, রাশিয়া · কোম্পানি: China Hongqiao, Chalco, Rusal, Rio Tinto · স্মেল্টার: EGA (দুবাই)"),
  zn: L2("Ore: China, Australia · Refining: China, South Korea, India, Canada · Exporters: Australia, Peru, Bolivia · Companies: Glencore, Hindustan Zinc · Smelters: Korea Zinc, Nyrstar (Belgium/Netherlands)", "আকরিক: চীন, অস্ট্রেলিয়া · পরিশোধন: চীন, দক্ষিণ কোরিয়া, ভারত, কানাডা · রপ্তানিকারক: অস্ট্রেলিয়া, পেরু, বলিভিয়া · কোম্পানি: Glencore, হিন্দুস্তান জিঙ্ক · স্মেল্টার: Korea Zinc, Nyrstar"),
  ni: L2("Ore: Indonesia, Russia · Refining: Indonesia (over half), China, Russia, Philippines · Exporters: Indonesia, Philippines, Australia · Companies: Vale, Nornickel", "আকরিক: ইন্দোনেশিয়া, রাশিয়া · পরিশোধন: ইন্দোনেশিয়া (অর্ধেকের বেশি), চীন, রাশিয়া, ফিলিপিন্স · রপ্তানিকারক: ইন্দোনেশিয়া, ফিলিপিন্স, অস্ট্রেলিয়া · কোম্পানি: Vale, Nornickel"),
  pb: L2("Ore: China, Peru, Mexico, US · Refining: China (~43%), US, South Korea, India · Exporters: Peru, Mexico, Australia · Companies: Glencore, BHP · Smelters: Glencore, Hindustan Zinc. Mined together with zinc — zinc-mine problems hit lead too.", "আকরিক: চীন, পেরু, মেক্সিকো, আমেরিকা · পরিশোধন: চীন (~৪৩%), আমেরিকা, দ. কোরিয়া, ভারত · রপ্তানিকারক: পেরু, মেক্সিকো, অস্ট্রেলিয়া · কোম্পানি: Glencore, BHP · দস্তার সাথে একসাথে খনন — দস্তা-খনির সমস্যা সিসাতেও লাগে।"),
  sn: L2("Main supply: China, Indonesia, Myanmar (Wa State), Peru, Bolivia, Brazil.", "প্রধান জোগান: চীন, ইন্দোনেশিয়া, মিয়ানমার (Wa রাজ্য), পেরু, বলিভিয়া, ব্রাজিল।"),
  li: L2("Main supply: Australia (hard rock), Chile & Argentina (brine), China (lepidolite + refining), Zimbabwe.", "প্রধান জোগান: অস্ট্রেলিয়া (হার্ড রক), চিলি ও আর্জেন্টিনা (ব্রাইন), চীন (লেপিডোলাইট + পরিশোধন), জিম্বাবুয়ে।"),
  co: L2("Main supply: DR Congo (~70%), Indonesia, Australia; refining mostly in China.", "প্রধান জোগান: DR কঙ্গো (~৭০%), ইন্দোনেশিয়া, অস্ট্রেলিয়া; পরিশোধন বেশির ভাগ চীনে।")};
const MN_STOCK = {cu: [["hcopper"], ["cables", "durables"]], al: [["alu"], ["auto", "durables"]], zn: [["zincp"], ["steel"]], ni: [[], ["stainless", "battery"]], pb: [["zincp"], ["battery"]],
  sn: [[], ["electronics"]], li: [[], ["battery", "ev"]], co: [[], ["battery", "ev"]]};
const flagOf = c => c === "EU" ? "🇪🇺" : c && c.length === 2 ? String.fromCodePoint(...[...c].map(ch => 127397 + ch.charCodeAt(0))) : "";
const ctryName = c => { try { return new Intl.DisplayNames([S.lang === "en" ? "en" : "bn"], {type: "region"}).of(c) || c; } catch (e) { return c; } };
function mnEvents(m) {  // cluster near-identical headlines into one event
  const words = t => new Set(t.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(w => w.length > 3 && !/^(says|said|after|amid|with|from|over|into|this|that|their|will)$/.test(w)));
  const ev = [];
  for (const x of ((D.met && D.met.news) || []).filter(x => x.m.includes(m)).sort((a, b) => b.ts.localeCompare(a.ts))) {
    const w = words(x.t);
    const hit = ev.find(e => { if (e.d !== x.d) return false; let n = 0; for (const z of w) if (e.w.has(z)) n++; return n / Math.min(w.size, e.w.size || 1) >= .5 || (n >= 3 && e.cc.join() === x.cc.join() && e.cc.length); });
    if (hit) { hit.more.push(x); for (const z of w) hit.w.add(z); } else ev.push(Object.assign({}, x, {w, more: []}));
  }
  return ev;
}
function mnScore(m, ev) {
  const now = Date.now(), key = MN_5T[m] || [];
  let sc = 0;
  for (const e of ev) { const age = (now - new Date(e.ts)) / 864e5, w = (age <= 3 ? 1 : age <= 7 ? .7 : .4) * (e.cc.some(c => key.includes(c)) ? 1.3 : 1) * (1 + Math.min(e.more.length, 4) * .15);
    sc += e.d < 0 ? w : e.d > 0 ? -.8 * w : .25 * w; }
  return sc;
}
const mnLevel = sc => sc >= 3 ? ["high", Ws("HIGH supply risk", "জোগান ঝুঁকি বেশি"), "🔴"] : sc >= 1.2 ? ["mid", Ws("MEDIUM supply risk", "জোগান ঝুঁকি মাঝারি"), "🟡"] : sc <= -1 ? ["low", Ws("Supply recovering", "জোগান ফিরছে"), "🟢"] : ["low", Ws("LOW supply risk", "জোগান ঝুঁকি কম"), "🟢"];
function mnSummary(m, ev) {
  const dn = ev.filter(e => e.d < 0), upv = ev.filter(e => e.d > 0), sc = mnScore(m, ev), [cls, lvl, dot] = mnLevel(sc), key = MN_5T[m] || [];
  const cnt = (arr, f) => { const o = {}; arr.forEach(e => [].concat(f(e) || []).forEach(k => { if (k) o[k] = (o[k] || 0) + 1; })); return Object.entries(o).sort((a, b) => b[1] - a[1]); };
  const stg = cnt(dn.length ? dn : ev, e => e.st), cau = cnt(dn.length ? dn : ev, e => e.ca), ctr = cnt(dn.length ? dn : ev, e => e.cc);
  const nm = ws(MET_N[m]), list = (a, f, n = 3) => a.slice(0, n).map(([k, v]) => f(k) + " (" + v + ")").join(", ");
  const stTxt = list(stg, k => MN_STAGE[k][0] + " " + ws(MN_STAGE[k][1]), 2), caTxt = list(cau, k => MN_CAUSE[k][0] + " " + ws(MN_CAUSE[k][1])), ctTxt = list(ctr, k => flagOf(k) + " " + ctryName(k) + (key.includes(k) ? "★" : ""));
  const [pos, neg] = MN_STOCK[m] || [[], []], secs = ks => ks.map(k => SEC[k] ? `${ws(SEC[k][0])} (${SEC[k][1]})` : "").filter(Boolean).join("; ");
  const head = !ev.length ? Ws(`No supply-problem headlines for ${nm} in the last 14 days.`, `গত ১৪ দিনে ${nm}-এর জোগান সমস্যার কোনো খবর নেই।`)
    : W(`Last 14 days: <b>${dn.length}</b> supply-disruption event${dn.length === 1 ? "" : "s"} and <b>${upv.length}</b> restart/recovery event${upv.length === 1 ? "" : "s"} for ${nm}.`, `গত ১৪ দিনে ${nm}-এর <b>${dn.length}</b>টি জোগান-বিঘ্নের ঘটনা ও <b>${upv.length}</b>টি পুনরায় চালু/উদ্ধারের ঘটনা।`);
  const where = ev.length ? `<p>📍 ${Ws("Where in the chain", "শৃঙ্খলের কোথায়")}: ${stTxt || "—"}<br>🌍 ${Ws("Countries", "দেশ")}: ${ctTxt || Ws("not named", "উল্লেখ নেই")}<br>🔎 ${Ws("Causes", "কারণ")}: ${caTxt || Ws("mixed", "মিশ্র")}</p>` : "";
  const mean = cls === "high" || cls === "mid" ? W(`<b>What it means:</b> less ${nm} reaching the market → supply ↓ while demand stays → <b class="up">prices supported (bullish)</b>. A problem in a ★ key 5T country matters most.`, `<b>মানে:</b> বাজারে কম ${nm} আসছে → জোগান ↓, চাহিদা একই → <b class="up">দামে সমর্থন (Bullish)</b>। ★ চিহ্নিত মূল 5T দেশে সমস্যা সবচেয়ে গুরুত্বপূর্ণ।`)
    : sc <= -1 ? W(`<b>What it means:</b> mines/smelters are coming back → supply ↑ → <b class="dn">pressure on prices (bearish)</b>.`, `<b>মানে:</b> খনি/স্মেল্টার আবার চালু হচ্ছে → জোগান ↑ → <b class="dn">দামে চাপ (Bearish)</b>।`)
    : W(`<b>What it means:</b> no major supply shock right now — price follows demand (factories, China, dollar).`, `<b>মানে:</b> এখন বড় জোগান-ধাক্কা নেই — দাম চাহিদা মেনে চলবে (কারখানা, চীন, ডলার)।`);
  const stocks = (cls === "high" || cls === "mid") && (pos.length || neg.length) ? `<p>${pos.length ? `▲ ${Ws("May gain", "লাভ হতে পারে")}: ${secs(pos)}<br>` : ""}${neg.length ? `▼ ${Ws("Cost pressure", "খরচের চাপ")}: ${secs(neg)}` : ""}</p>` : "";
  return `<div class="card mnsum ${cls}"><div class="sh">${dot} ${ws(MET_N[m])} — ${lvl}</div><p>${head}</p>${where}<p>${mean}</p>${stocks}</div>`;
}
function metNews() {
  const M = D.met || {}, m = MN.m, ev = mnEvents(m);
  const chips = `<div class="chips">${MN_METALS.map(k => { const e = mnEvents(k), lv = mnLevel(mnScore(k, e)); return `<button class="chip" aria-pressed="${k === m}" data-mn-m="${k}">${lv[2]} ${ws(MET_N[k])} · ${e.filter(x => x.d < 0).length}</button>`; }).join("")}</div>`;
  const dn = ev.filter(e => e.d < 0), base = dn.length ? dn : ev;
  const stc = Object.keys(MN_STAGE).map(k => [k, base.filter(e => e.st === k).length]), mx = Math.max(1, ...stc.map(x => x[1]));
  const bars = `<div class="card"><div class="sh">🔗 ${Ws("Where the supply chain is hit (5T)", "সরবরাহ শৃঙ্খলের কোথায় আঘাত (5T)")}</div>${stc.map(([k, v]) => `<div class="hbarrow"><span>${MN_STAGE[k][0]} ${ws(MN_STAGE[k][1])}</span><i style="width:${v / mx * 100}%;background:${v ? "var(--dn)" : "var(--line)"}"></i><b>${v}</b></div>`).join("")}
    <div class="mnctry">${(() => { const o = {}; base.forEach(e => e.cc.forEach(c => o[c] = (o[c] || 0) + 1)); return Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([c, n]) => `<span class="chip">${flagOf(c)} ${esc(ctryName(c))}${(MN_5T[m] || []).includes(c) ? " ★" : ""} · ${n}</span>`).join("") || `<span class="ev-t">${Ws("No country named yet", "এখনও কোনো দেশের নাম নেই")}</span>`; })()}</div>
    <p class="ev-t">★ = ${Ws("a key 5T country for this metal (big miner, refiner or exporter)", "এই ধাতুর মূল 5T দেশ (বড় খনি, পরিশোধন বা রপ্তানিকারক)")}</p></div>`;
  const f = ev.filter(e => (MN.f === "all" || (MN.f === "dn" ? e.d < 0 : MN.f === "up" ? e.d > 0 : e.d === 0)) && (MN.st === "all" || e.st === MN.st));
  const fc = (k, v, l) => `<button class="chip" aria-pressed="${MN[k] === v}" data-mn-f="${k}|${v}">${l}</button>`;
  const ago = ts => { const h = (Date.now() - new Date(ts)) / 36e5; return h < 1 ? Ws("just now", "এইমাত্র") : h < 24 ? Ws(Math.round(h) + "h ago", Math.round(h) + " ঘণ্টা আগে") : Ws(Math.round(h / 24) + "d ago", Math.round(h / 24) + " দিন আগে"); };
  const item = e => `<div class="mnitem ${e.d < 0 ? "dn" : e.d > 0 ? "up" : ""}"><div class="mntags"><span class="mnimp">${e.d < 0 ? Ws("▼ supply → price ▲", "▼ জোগান → দাম ▲") : e.d > 0 ? Ws("▲ supply back → price ▼", "▲ জোগান ফিরছে → দাম ▼") : Ws("• watch", "• নজর রাখুন")}</span><span>${MN_STAGE[e.st][0]} ${ws(MN_STAGE[e.st][1])}</span>${e.ca ? `<span>${MN_CAUSE[e.ca][0]} ${ws(MN_CAUSE[e.ca][1])}</span>` : ""}${e.cc.map(c => `<span>${flagOf(c)} ${esc(ctryName(c))}${(MN_5T[m] || []).includes(c) ? " ★" : ""}</span>`).join("")}</div>
    <a href="${esc(e.u)}" target="_blank" rel="noopener" class="mnt">${esc(e.t)} ↗</a><div class="ev-t">${esc(e.s)} · ${ago(e.ts)}${e.more.length ? ` · ${Ws("also reported by", "আরও যারা লিখেছে")} ${e.more.slice(0, 4).map(x => `<a href="${esc(x.u)}" target="_blank" rel="noopener">${esc(x.s)}</a>`).join(", ")}${e.more.length > 4 ? " +" + (e.more.length - 4) : ""}` : ""}</div></div>`;
  return `${chips}<p class="ev-t">${Ws("The number on each metal = supply-disruption events in the last 14 days. Pick a metal to see only its news.", "প্রতিটি ধাতুর সংখ্যা = গত ১৪ দিনে জোগান-বিঘ্নের ঘটনা। শুধু সেই ধাতুর খবর দেখতে ধাতু বাছুন।")}</p>
  ${mnSummary(m, ev)}${bars}
  <div class="card"><div class="sh">📰 ${Ws("Supply news", "জোগানের খবর")} — ${ws(MET_N[m])}</div>
  <div class="chips">${fc("f", "all", Ws("All", "সব") + " · " + ev.length)}${fc("f", "dn", "🔴 " + Ws("Disruptions", "বিঘ্ন") + " · " + dn.length)}${fc("f", "up", "🟢 " + Ws("Restarts", "আবার চালু") + " · " + ev.filter(e => e.d > 0).length)}${fc("f", "w", "• " + Ws("Watch", "নজর") + " · " + ev.filter(e => e.d === 0).length)}</div>
  <div class="chips">${fc("st", "all", Ws("All stages", "সব ধাপ"))}${Object.entries(MN_STAGE).map(([k, v]) => fc("st", k, v[0] + " " + ws(v[1]))).join("")}</div>
  ${f.length ? f.map(item).join("") : `<div class="empty">${Ws("Nothing here for this filter.", "এই ফিল্টারে কিছু নেই।")}</div>`}</div>
  <div class="card"><div class="sh">🗺 ${Ws("5T — where", "5T — কোথা থেকে")} ${ws(MET_N[m])} ${Ws("comes from", "আসে")}</div><p>${MN_5TTXT[m] ? W(MN_5TTXT[m].en, MN_5TTXT[m].bn) : ""}</p><p class="ev-t">${Ws("From your Base Metals chapter. A strike, flood, power cut, accident or export ban in these places cuts supply.", "আপনার Base Metals অধ্যায় থেকে। এসব জায়গায় ধর্মঘট, বন্যা, বিদ্যুৎ বিভ্রাট, দুর্ঘটনা বা রপ্তানি নিষেধ জোগান কমায়।")}</p></div>
  <div class="note">${W(`Headlines are collected automatically every hour from Google News (searches for mine, smelter and refinery strikes, floods, outages, accidents, protests and export bans) and tagged by keywords — tap a headline to read the full story. Updated ${M.news_ts ? fmtT(M.news_ts, {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"}) : "—"}. The tags are automatic, so check the story before trading. For study, not investment advice.`, `শিরোনাম প্রতি ঘণ্টায় Google News থেকে নিজে থেকে সংগ্রহ হয় (খনি, স্মেল্টার ও রিফাইনারিতে ধর্মঘট, বন্যা, বিভ্রাট, দুর্ঘটনা, বিক্ষোভ ও রপ্তানি নিষেধের খোঁজ) এবং কীওয়ার্ড দিয়ে ট্যাগ হয় — পুরো খবর পড়তে শিরোনামে ট্যাপ করুন। আপডেট ${M.news_ts ? fmtT(M.news_ts, {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"}) : "—"}। ট্যাগ স্বয়ংক্রিয়, ট্রেডের আগে খবরটা পড়ে নিন। পড়ার জন্য, বিনিয়োগ পরামর্শ নয়।`)}</div>`;
}

function metalView() {
  const M = D.met;
  if (!M) return `<h2>⛏ ${W("Metals fundamentals", "ধাতুর মৌলিক বিশ্লেষণ")}</h2><div class="empty">${Ws("Metals data is loading for the first time — it appears after the next update (within an hour).", "প্রথমবার ধাতুর ডেটা লোড হচ্ছে — পরের আপডেটে (এক ঘণ্টার মধ্যে) দেখাবে।")}</div>`;
  const tiles = `<div class="mtiles">${Object.keys(MET_N).map(metTile).join("")}</div><p class="ev-t">${W(`Live benchmark prices from Trading Economics (copper converted from $/lb to $/t; lithium and steel in Chinese yuan). Updated ${fmtT(M.updated, {hour: "2-digit", minute: "2-digit", day: "numeric", month: "short"})}. Tap a metal to see its trend.`, `Trading Economics-এর লাইভ দাম (তামা $/lb থেকে $/t-এ রূপান্তর; লিথিয়াম ও ইস্পাত চীনা ইউয়ানে)। আপডেট ${fmtT(M.updated, {hour: "2-digit", minute: "2-digit", day: "numeric", month: "short"})}। প্রবণতা দেখতে ধাতুতে ট্যাপ করুন।`)}</p>`;
  const tabs = `<div class="chips etabs">${MET_V.map(([k, ic, l]) => `<button class="chip" aria-pressed="${MET.view === k}" data-met-v="${k}">${ic} ${ws(l)}</button>`).join("")}</div>`;
  const body = {sd: () => metSD() + conclusionBox(cMetSD(), {en: "Conclusion — supply & demand", bn: "সিদ্ধান্ত — জোগান ও চাহিদা"}),
    mfg: () => metMfg() + conclusionBox(cMetMfg(), {en: "Conclusion — factories & construction", bn: "সিদ্ধান্ত — কারখানা ও নির্মাণ"}),
    ind: () => metInd() + conclusionBox(cMetInd(), {en: "Conclusion — industry trends", bn: "সিদ্ধান্ত — শিল্প প্রবণতা"}),
    macro: () => metMacro() + conclusionBox(cMetMacro(), {en: "Conclusion — global economy & jobs", bn: "সিদ্ধান্ত — বিশ্ব অর্থনীতি ও চাকরি"}),
    geo: () => metGeo() + conclusionBox(cMetGeo(), {en: "Conclusion — geopolitics & reserves", bn: "সিদ্ধান্ত — ভূরাজনীতি ও মজুত"}),
    news: () => metNews()}[MET.view]();
  return `<h2>⛏ ${W("Metals fundamentals", "ধাতুর মৌলিক বিশ্লেষণ")}</h2>${tiles}${tabs}${body}
  <div class="note">${W("Live: metal prices (every update), PMIs and China investment (hourly), monthly prices, US construction and IMF growth (twice a day). Research figures (study-group balances, World Bank forecasts, EV sales, policy events) were collected on 5 Dec 2026 — each one links to its source. For study, not investment advice.", "লাইভ: ধাতুর দাম (প্রতি আপডেটে), PMI ও চীনের বিনিয়োগ (প্রতি ঘণ্টায়), মাসিক দাম, মার্কিন নির্মাণ ও IMF বৃদ্ধি (দিনে দুবার)। গবেষণার সংখ্যা (স্টাডি গ্রুপের ভারসাম্য, বিশ্বব্যাংক পূর্বাভাস, EV বিক্রি, নীতি ঘটনা) ৫ ডিসেম্বর ২০২৬-এ সংগ্রহ — প্রতিটির সূত্রে লিংক আছে। পড়ার জন্য, বিনিয়োগ পরামর্শ নয়।")}</div>`;
}

const V = {
  today() {
    const up = upcoming(), big = up.filter(e => EVENTS[e.id].imp === 3), nx = big[0] || up[0];
    const key = ["rbi_repo", "india_cpi", "india_gdp", "india_pmi", "us_nfp", "us_cpi", "ism_mfg", "china_nbs_pmi", "eia_crude", "eia_gas", "api_crude", "fed_funds"];
    const cards = key.map(id => D.data.find(d => d.id === id)).filter(Boolean);
    let h = "";
    if (nx) { const k = EVENTS[nx.id], q = k.hi.i[0];
      h += `<h2>🎯 ${W("Next big release", "পরের বড় রিলিজ")}</h2><div class="card herocard flip" id="hero"><div class="in"><div class="face"><div class="hero">
        <div class="ring"><svg viewBox="0 0 120 120"><defs><linearGradient id="rg"><stop offset="0" stop-color="#00f0ff"/><stop offset="1" stop-color="#ff2bd6"/></linearGradient></defs><circle cx="60" cy="60" r="52" fill="none" stroke="rgba(0,240,255,.12)" stroke-width="9"/><circle id="arc" cx="60" cy="60" r="52" fill="none" stroke="url(#rg)" stroke-width="9" stroke-linecap="round" stroke-dasharray="327" stroke-dashoffset="327" style="transition:stroke-dashoffset 1s"/></svg><div class="t"><div><b id="cdn" data-ts="${nx.ts}">--:--</b><small>${Ws("until release", "রিলিজ বাকি")}</small></div></div></div>
        <div><div class="ev-t">${fmtT(nx.ts, {weekday: "short", day: "numeric", month: "short"})} · ${hm(nx.ts)} IST ${k.ctry} · ${imp(k.imp)}</div><div class="ev-n">${w(k.n)}</div><div style="font-size:13px;margin:2px 0 6px">${nums(nx).split("<br>").join(" · ")}</div>${chTag(k.ch)} ${ext(k.u, /tradingeconomics/.test(k.u) ? "Trading Economics" : Ws("Official", "অফিসিয়াল"))}</div></div>
        <div class="why" style="margin-top:10px"><b>${Ws("Why it matters", "কেন গুরুত্বপূর্ণ")}:</b> ${w(k.why)}</div>${scBox(nx, true)}
        <div class="ev-t" style="text-align:center;margin-top:8px">🔄 ${Ws("Tap the card to practise", "অনুশীলনের জন্য কার্ডে ট্যাপ করুন")}</div></div>
        <div class="face back"><div><div class="ev-t">🧠 ${Ws("PRACTICE", "অনুশীলন")}</div><div class="ev-n" style="font-size:16px">${Ws(`If ${k.n.en} comes in “${k.hi.en.toLowerCase()}”, what usually happens to ${q[0]}?`, `${k.n.bn} যদি “${k.hi.bn}” হয়, ${q[0]}-এর সাধারণত কী হয়?`)}</div><div class="sg" style="margin-top:10px"><button class="qbtn up" data-ans="${q[1] ? 1 : 0}" data-pick="1">▲ ${Ws("Rises", "বাড়ে")}</button><button class="qbtn dn" data-ans="${q[1] ? 0 : 1}" data-pick="0">▼ ${Ws("Falls", "কমে")}</button></div><div id="qres" class="ev-t" style="margin-top:10px;min-height:2.6em"></div></div></div></div></div>`; }
    // market mood from real moves: equities up / VIX down / rupee firm = risk-on
    const pc = id => (D.prices.find(p => p.id === id) || {}).pct || 0;
    const score = (pc("nifty") + pc("banknifty")) / 2 - pc("vix") / 5 - pc("usdinr") / 2 + pc("copper") / 4 - pc("gold") / 6;
    const ang = Math.max(-80, Math.min(80, score * 45)), mood = score > .3 ? W("Risk-on", "ঝুঁকি নেওয়ার মেজাজ") : score < -.3 ? W("Cautious — risk-off", "সতর্ক — ঝুঁকি এড়ানো") : W("Neutral", "নিরপেক্ষ");
    const arrow = id => { const v = pc(id); return v > 0 ? "▲" : v < 0 ? "▼" : "•"; };
    h = `<div class="dash"><div class="colA">${h}`;
    if (D.prices.length) h += `<div class="row2"><div><h2>🧭 ${W("Market mood", "বাজারের মেজাজ")}</h2><div class="card gauge"><svg viewBox="0 0 200 118"><defs><linearGradient id="gg"><stop offset="0" stop-color="#2dffa2"/><stop offset=".5" stop-color="#ffd23f"/><stop offset="1" stop-color="#ff4d6d"/></linearGradient></defs><path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="url(#gg)" stroke-width="14" stroke-linecap="round"/><g class="needle" id="needle" data-a="${ang}" style="transform:rotate(-80deg)"><line x1="100" y1="100" x2="100" y2="32" stroke="#e8f6ff" stroke-width="3.5" stroke-linecap="round"/><circle cx="100" cy="100" r="7" fill="#e8f6ff"/></g><text x="20" y="116" font-size="10" fill="#8593ab">RISK-OFF</text><text x="180" y="116" font-size="10" fill="#8593ab" text-anchor="end">RISK-ON</text></svg><div style="font-weight:800;color:${score > .3 ? "#ff4d6d" : score < -.3 ? "#2dffa2" : "#ffd23f"}">${mood}</div><div class="ev-t">Nifty ${arrow("nifty")} · VIX ${arrow("vix")} · ${Ws("Rupee", "রুপি")} ${pc("usdinr") > 0 ? "▼" : "▲"} · Gold ${arrow("gold")}</div></div></div>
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
      <label>${Ws("Week ending", "সপ্তাহ শেষ")}<input type="date" id="cW" value="${new Date(Date.now() + 19800000).toISOString().slice(0, 10)}"></label><label>${Ws("Candle result", "ক্যান্ডেল ফল")}<select id="cC"><option value="">—</option><option value="above">${Ws("Price above candle high", "দাম ক্যান্ডেল হাই-এর উপরে")}</option><option value="below">${Ws("Price below candle low", "দাম ক্যান্ডেল লো-এর নিচে")}</option><option value="inside">${Ws("Inside the candle", "ক্যান্ডেলের ভেতরে")}</option></select></label>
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
  fut() {
    if (S.filter.startsWith("sym:")) return futDetail(S.filter.slice(4));
    if (!D.fut) return `<h2>⏳ ${W("Backwardation scanner", "ব্যাকওয়ার্ডেশন স্ক্যানার")}</h2><div class="empty">${Ws("Futures data is loading for the first time…", "প্রথমবার ফিউচার ডেটা লোড হচ্ছে…")}</div>`;
    const all = D.fut.items, list = futList(), nb = all.filter(x => x.st === "back").length, nn = all.filter(isNew).length;
    const ch = (k, v, l) => `<button class="chip" aria-pressed="${FS[k] === v}" data-fs="${k}|${v}">${l}</button>`;
    const th = (k, l) => `<th class="srt${FS.sort === k ? " on" : ""}" data-fsort="${k}">${l}${FS.sort === k ? (FS.dir > 0 ? " ▲" : " ▼") : ""}</th>`;
    return `<h2>⏳ ${W("Backwardation scanner", "ব্যাকওয়ার্ডেশন স্ক্যানার")}</h2>${liveBar()}
    <div class="fkpi card"><div><small>${Ws("In backwardation", "ব্যাকওয়ার্ডেশনে")}</small><b class="up">${nb}</b></div><div><small>${Ws("New today", "আজ নতুন")}</small><b class="warn">${nn}</b></div><div><small>${Ws("Scanned", "স্ক্যান হয়েছে")}</small><b>${all.length}</b></div></div>
    <input class="search" id="fq" type="search" placeholder="${Ws("Search a stock or commodity… (e.g. RELIANCE, CRUDEOIL)", "শেয়ার বা কমোডিটি খুঁজুন… (যেমন RELIANCE, CRUDEOIL)")}" value="${esc(FS.q)}" autocomplete="off">
    <div class="chips">${ch("st", "all", Ws("All", "সব"))}${ch("st", "back", "🟢 " + ws(FST.back))}${ch("st", "cont", ws(FST.cont))}${ch("st", "trade", "🎯 " + Ws("Trade backwardation", "ট্রেড ব্যাকওয়ার্ডেশন") + " (" + all.filter(isTB).length + ")")}<button class="chip" aria-pressed="${FS.ty === "sel"}" data-fs="ty|sel" id="fselChip">☑️ ${Ws("Selected", "বাছাই করা")} (${FSEL.size})</button>${FSEL.size ? `<button class="chip" data-fselclr="1">✕ ${Ws("Clear ticks", "টিক মুছুন")}</button>` : ""}</div>
    <div class="chips">${ch("ty", "all", Ws("All types", "সব ধরন"))}${ch("ty", "stk", Ws("Stocks", "শেয়ার"))}${ch("ty", "idx", Ws("Indices", "ইনডেক্স"))}${ch("ty", "com", Ws("Commodities", "কমোডিটি"))}${ch("ty", "new", "✨ " + Ws("New today", "আজ নতুন"))}<button class="chip" aria-pressed="${FS.liq}" data-fliq="1">💧 ${Ws("Liquid only", "শুধু লিকুইড")}</button></div>
    ${FS.st === "trade" ? `<div class="card tbcard"><div class="sh">🎯 ${Ws("Trade backwardation — only the near month is cheap", "ট্রেড ব্যাকওয়ার্ডেশন — শুধু নিয়ার মাস সস্তা")}</div>
    <p>${W(`Shows instruments where the <b>near future is below spot</b> but the <b>next future is back above ${FS.tbl ? "the near" : "spot"}</b>. Example: spot 1,000 · near <b class="up">960</b> · next 1,020. The backwardation is only in the near month — often from short-term tightness (squeeze, heavy selling or a dividend/event near expiry) — while the market prices normal carry after it.`,
      `যেখানে <b>নিয়ার ফিউচার স্পটের নিচে</b> কিন্তু <b>নেক্সট ফিউচার আবার ${FS.tbl ? "নিয়ারের" : "স্পটের"} উপরে</b>। উদাহরণ: স্পট ১,০০০ · নিয়ার <b class="up">৯৬০</b> · নেক্সট ১,০২০। ব্যাকওয়ার্ডেশন শুধু নিয়ার মাসে — সাধারণত স্বল্পমেয়াদি টানাটানি (স্কুইজ, ভারী বিক্রি বা এক্সপায়ারির কাছে ডিভিডেন্ড/ইভেন্ট) — পরের মাসে বাজার স্বাভাবিক খরচ ধরছে।`)}</p>
    <p class="ev-t">${W("Why traders watch it: at expiry the near future must meet the spot price, so a near month below spot tends to rise toward spot (if spot holds). A common way to trade it is a calendar spread — buy near, sell next — which gains if the gap narrows. Check liquidity, lot size and any dividend/ex-date first.", "কেন নজর রাখা হয়: এক্সপায়ারিতে নিয়ার ফিউচারকে স্পটের সাথে মিলতে হয়, তাই স্পটের নিচের নিয়ার মাস (স্পট স্থির থাকলে) স্পটের দিকে উঠতে চায়। সাধারণ উপায় ক্যালেন্ডার স্প্রেড — নিয়ার কিনুন, নেক্সট বেচুন — ফারাক কমলে লাভ। আগে লিকুইডিটি, লট সাইজ ও ডিভিডেন্ড/এক্স-ডেট দেখে নিন।")} ${Ws("Study tool, not a trade recommendation.", "পড়ার টুল, ট্রেডের পরামর্শ নয়।")}</p>
    <div class="chips"><button class="chip" aria-pressed="${!FS.tbl}" data-ftbl="0">${Ws("Strict: next above spot", "কড়া: নেক্সট স্পটের উপরে")}</button><button class="chip" aria-pressed="${!!FS.tbl}" data-ftbl="1">${Ws("Wider: next above near", "বড়: নেক্সট নিয়ারের উপরে")}</button></div></div>` : ""}
    <div class="card" style="overflow-x:auto;padding:6px 8px"><table class="hist ftab"><thead><tr><th class="fck">☑️</th>${th("s", Ws("Name", "নাম"))}<th>${Ws("Spot", "স্পট")}</th><th>${Ws("Near fut", "নিয়ার")}</th><th>${Ws("Next fut", "নেক্সট")}</th><th>${Ws("Lot size", "লট সাইজ")}</th><th title="${Ws("Profit or loss for 1 lot when the price moves 1 point (₹1)", "দাম ১ পয়েন্ট (₹১) নড়লে ১ লটে লাভ বা ক্ষতি")}">${Ws("₹ per 1 pt", "১ পয়েন্টে ₹")}</th>${th("b", Ws("Basis", "বেসিস"))}${th("ann", Ws("Annual", "বার্ষিক"))}${th("oi", Ws("OI build", "OI বৃদ্ধি"))}<th>${Ws("Status", "অবস্থা")}</th><th>${Ws("20d", "২০দিন")}</th></tr></thead>
    <tbody>${list.slice(0, 300).map(x => `<tr class="frow${FSEL.has(x.s) ? " fsel" : ""}" data-fsym="${esc(x.s)}"><td class="fck" data-fselk="${esc(x.s)}"><input type="checkbox" ${FSEL.has(x.s) ? "checked" : ""} aria-label="${Ws("Select", "বাছুন")} ${esc(x.s)}"></td><td><b>${fname(x)}</b></td><td>${x.spot ? (x.sref ? `<span class="ev-t">≈</span>` : "") + num(x.spot, 2) : "—"}</td><td>${num(x.c[0].p, 2)}</td><td>${x.c[1] ? num(x.c[1].p, 2) : "—"}</td><td>${lotTxt(lotOf(x))}</td><td><b>${ptTxt(lotOf(x))}</b></td><td class="${x.b < 0 ? "up" : "dn"}"><b>${pc2(x.b)}</b></td><td>${x.ann != null ? pc2(x.ann) : "—"}</td><td class="${x.c[0].doi > 0 ? "up" : x.c[0].doi < 0 ? "dn" : ""}">${x.c[0].oi && x.c[0].doi != null ? pc2((x.c[0].doi || 0) / x.c[0].oi * 100) : "—"}</td><td>${stBadge(x)}</td><td>${x.h.length > 1 ? spark(x.h.map(h => h[1]), true, true) : "—"}</td></tr>`).join("")}</tbody></table>
    ${list.length ? "" : `<div class="empty">${FS.ty === "sel" && !FSEL.size ? Ws("No instruments ticked yet. Tick the box beside any instrument to add it here.", "এখনও কিছু টিক দেওয়া হয়নি। যেকোনো ইনস্ট্রুমেন্টের পাশের বক্সে টিক দিলে এখানে আসবে।") : Ws("Nothing matches these filters.", "এই ফিল্টারে কিছু নেই।")}</div>`}</div>
    <div class="note">${W(`<b>Backwardation</b> = futures cheaper than spot (stocks) or the next contract cheaper than the near one (commodities). <b>Contango</b> = the normal opposite. Basis = (Near − Spot) ÷ Spot. Tap a row for the curve and 20-day history.<br><b>₹ per 1 pt</b> = your profit or loss on 1 lot when the price moves 1 point (₹1): lot size × ₹1. Example: 1 lot of a stock with lot 500 moving ₹4 = ₹2,000. Gold is quoted per 10 g, so ₹1 = ₹100 per lot; silver per kg (₹30); MCX lots: crude 100 bbl, natural gas 1,250 mmBtu, copper 2,500 kg, zinc/aluminium/lead 5 MT, nickel 250 kg. NSE lot sizes come from the daily NSE file.<br>Stocks: NSE end-of-day file (${D.fut.nse_date || "—"}), updates after about 7 pm IST. Commodities: MCX, delayed, updated hourly. “Liquid only” hides stocks with under ₹10 cr turnover in the near contract.`, `<b>ব্যাকওয়ার্ডেশন</b> = ফিউচার স্পটের চেয়ে সস্তা (শেয়ার) বা নেক্সট কন্ট্র্যাক্ট নিয়ারের চেয়ে সস্তা (কমোডিটি)। <b>কনট্যাঙ্গো</b> = স্বাভাবিক উল্টো অবস্থা। বেসিস = (নিয়ার − স্পট) ÷ স্পট। কার্ভ ও ২০ দিনের ইতিহাস দেখতে সারিতে ট্যাপ করুন।<br><b>১ পয়েন্টে ₹</b> = দাম ১ পয়েন্ট (₹১) নড়লে ১ লটে আপনার লাভ বা ক্ষতি: লট সাইজ × ₹১। উদাহরণ: লট ৫০০-র শেয়ার ₹৪ নড়লে = ₹২,০০০। সোনার দাম ১০ গ্রাম প্রতি, তাই ₹১ = লটে ₹১০০; রুপো কেজি প্রতি (₹৩০); MCX লট: ক্রুড ১০০ ব্যারেল, ন্যাচারাল গ্যাস ১,২৫০ mmBtu, কপার ২,৫০০ কেজি, জিঙ্ক/অ্যালুমিনিয়াম/লেড ৫ টন, নিকেল ২৫০ কেজি। NSE লট সাইজ NSE-র দৈনিক ফাইল থেকে।<br>শেয়ার: NSE দিনের শেষের ফাইল (${D.fut.nse_date || "—"}), সন্ধ্যা ~৭টার পর আপডেট। কমোডিটি: MCX, বিলম্বিত, প্রতি ঘণ্টায়। “শুধু লিকুইড” নিয়ার কন্ট্র্যাক্টে ₹১০ কোটির কম টার্নওভারের শেয়ার লুকায়।`)}</div>`;
  },
  eco() { return ecoView(); },
  metal() { return metalView(); },
  chart() { return chartView(); },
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
  ["fut", {en: "Futures", bn: "ফিউচার"}, '<path d="M3 17l5-5 4 3 8-8"/><path d="M14 7h6v6"/>'],
  ["eco", {en: "Economy", bn: "অর্থনীতি"}, '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.3 3 14.7 0 18M12 3c-3 3.3-3 14.7 0 18"/>'],
  ["chart", {en: "Live Chart", bn: "লাইভ চার্ট"}, '<path d="M4 19h16"/><path d="M7 16V9M7 9h0M12 14V5M17 17v-6"/><path d="M6 9h2M11 5h2M16 11h2"/>'],
  ["metal", {en: "Metals", bn: "ধাতু"}, '<path d="M4 18l3-9h10l3 9z"/><path d="M8 9l1.5-4h5L16 9"/>'],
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
  const ep = document.getElementById("ecoP"); if (ep) ep.onchange = e => { ECO.p = e.target.value; render(); };
  const ecm = document.getElementById("ecoCm"); if (ecm) ecm.onchange = e => { ECO.cm = e.target.value; render(); };
  const tp = document.getElementById("trdP"); if (tp) tp.onchange = e => { TRD.per = e.target.value; render(); };
  lqStart(); lcStart();
  const mp = document.getElementById("metP"); if (mp) mp.onchange = e => { MET.per = e.target.value; render(); };
  const esp = document.getElementById("ecoSpan"); if (esp) esp.onchange = e => { ECO.span = e.target.value; render(); };
  const fq = document.getElementById("fq");
  if (fq) fq.addEventListener("input", e => { FS.q = e.target.value; const pos = e.target.selectionStart; render(); const n = document.getElementById("fq"); n.focus(); n.setSelectionRange(pos, pos); });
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
  const fk = e.target.closest("[data-fselk]");
  if (fk) { e.stopPropagation(); const k = fk.dataset.fselk, cb = fk.querySelector("input");
    if (e.target !== cb) cb.checked = !cb.checked;
    if (cb.checked) FSEL.add(k); else FSEL.delete(k); saveSel();
    if (FS.ty === "sel" && !cb.checked) { render(); return; }
    fk.closest("tr").classList.toggle("fsel", cb.checked);
    const chip = document.getElementById("fselChip"); if (chip) chip.textContent = "☑️ " + Ws("Selected", "বাছাই করা") + " (" + FSEL.size + ")";
    if (FSEL.size <= 1) render();
    return; }
  if (e.target.closest("[data-fselclr]")) { FSEL.clear(); saveSel(); if (FS.ty === "sel") FS.ty = "all"; render(); return; }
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
  const t = e.target.closest("button,.tli,[data-fsym],[data-fsort],[data-eco-c]"); 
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
  if (t.dataset.fs) { const [k, v] = t.dataset.fs.split("|"); FS[k] = v; render(); return; }
  if (t.dataset.ecoC) { ECO.c = t.dataset.ecoC; ECO.view = "country"; render(); return; }
  if (t.dataset.livesave) { const v = (document.getElementById("liveUrl").value || "").trim(); try { localStorage.setItem("ml-live-url", v); } catch (e) {} D.live = null; pollLive(true); return; }
  if (t.dataset.dst) { DST.c = t.dataset.dst; render(); return; }
  if (t.dataset.dslate) { DST.late = !DST.late; render(); return; }
  if (t.dataset.krc) { KR.c = t.dataset.krc; DST.c = t.dataset.krc; render(); return; }
  if (t.dataset.dsref) { t.disabled = true; t.textContent = "…"; J_BUST = Date.now(); load().then(() => { J_BUST = 0; toast(Ws("Data refreshed", "ডেটা রিফ্রেশ হয়েছে")); }); return; }
  if (t.dataset.fisc) { FISC.scen = t.dataset.fisc; render(); return; }
  if (t.dataset.metV) { MET.view = t.dataset.metV; render(); return; }
  if (t.dataset.mnM) { MN.m = t.dataset.mnM; MN.f = "all"; MN.st = "all"; render(); return; }
  if (t.dataset.mnF) { const [k, v] = t.dataset.mnF.split("|"); MN[k] = v; render(); return; }
  if (t.dataset.metM) { MET.m = t.dataset.metM; if (!MET_BASE.includes(MET.m) && MET.m !== "fe" && MET.view === "sd" && !MET_BAL_K.includes(MET.m)) MET.view = MET.m === "li" || MET.m === "co" ? "ind" : "mfg"; render(); return; }
  if (t.dataset.ecoV) { ECO.view = t.dataset.ecoV; render(); return; }
  if (t.dataset.ecoSel) { const k = t.dataset.ecoSel; ECO.sel = ECO.sel.includes(k) ? ECO.sel.filter(x => x !== k) : [...ECO.sel, k]; if (!ECO.sel.length) ECO.sel = [k]; render(); return; }
  if (t.dataset.futre) { reloadFut(true); return; }
  if (t.dataset.lcs || e.target.dataset.lcdel) {
    const del = e.target.dataset.lcdel;
    if (del) { LCH.mine = LCH.mine.filter(x => x !== del); lcSave(); if (LCH.s === del) LCH.s = "^NSEI"; LCH.data = null; render(); return; }
    LCH.s = t.dataset.lcs; LCH.data = null; render(); return; }
  if (t.dataset.lct) { LCH.type = t.dataset.lct; lsSet("ml-chart-type", LCH.type); const b = document.getElementById("lcbody"); if (b) { b.innerHTML = lcBody(); lcBind(); } document.querySelectorAll("[data-lct]").forEach(x => x.setAttribute("aria-pressed", x.dataset.lct === LCH.type)); return; }
  if (t.dataset.cmpr) { CMP.r = t.dataset.cmpr; render(); return; }
  if (t.dataset.lcr) { LCH.r = t.dataset.lcr; LCH.data = null; render(); return; }
  if (t.dataset.lcadd) { const v = (document.getElementById("lcin").value || "").trim().toUpperCase().replace(/[^A-Z0-9&_-]/g, ""); if (!v) return;
    const s = v + ".NS"; if (!LCH.mine.includes(s)) { LCH.mine.push(s); lcSave(); } LCH.s = s; LCH.data = null; render(); return; }
  if (t.dataset.ftbl) { FS.tbl = t.dataset.ftbl === "1"; render(); return; }
  if (t.dataset.fliq) { FS.liq = !FS.liq; render(); return; }
  if (t.dataset.fsort) { const k = t.dataset.fsort; if (FS.sort === k) FS.dir *= -1; else { FS.sort = k; FS.dir = k === "s" ? 1 : 1; } render(); return; }
  if (t.dataset.fsym) { go("fut", "sym:" + t.dataset.fsym); return; }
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
render(); load(); checkVersion(true);
setInterval(tick, 1000);
setInterval(() => checkVersion(false), 2 * 60000);
/* coming back to the app: if a newer version was published, switch to it straight away */
document.addEventListener("visibilitychange", () => { if (!document.hidden) { load(); checkVersion(true); } });
setInterval(() => { if (!document.hidden && !document.querySelector("details[open]") && !document.getElementById("q") && !document.querySelector(".flip.f") && S.tab !== "sig" && !document.querySelector(".sheet")) render(); }, 60000);   // refresh countdowns
setInterval(() => { if (!document.hidden) load(); }, 15 * 60000);  // pick up the hourly data
// new releases: the server republishes within minutes of a release; check every minute and reload at once
setInterval(async () => {
  if (document.hidden) return;
  try {
    const r = await fetch(`data/status.json?t=${Date.now()}`, {cache: "no-store"}); if (!r.ok) return;
    const st = await r.json();
    if (D.status && st.updated && D.status.updated && st.updated !== D.status.updated) { J_BUST = Date.now(); await load(); J_BUST = 0; toast(Ws("New data arrived — app updated", "নতুন ডেটা এসেছে — অ্যাপ আপডেট হয়েছে")); }
  } catch (e) {}
}, 60000);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js", {updateViaCache: "none"}).then(r => r.update()).catch(() => {});
