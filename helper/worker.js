/**
 * MacroLens live helper — a free Cloudflare Worker.
 * Every minute during the usual release hours it reads Trading Economics' indicator pages for
 * India, US, China and Japan, keeps the latest figures in KV, and serves them to the app at /latest.
 * Optional: with a GitHub token (secret GH_TOKEN) it also starts the app's full update when a figure changes.
 *
 * Setup: KV binding named LIVE, cron trigger "* * * * *".
 */
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const REPO = "shantanubhoumik66-afk/Macrolens";
// release windows in UTC minutes of the day
const WINDOWS = [
  [4 * 60 + 20, 5 * 60 + 40, ["india"]], [6 * 60 + 10, 7 * 60 + 30, ["india"]], [9 * 60 + 25, 13 * 60 + 5, ["india"]],
  [13 * 60 + 10, 15 * 60 + 40, ["united-states"]], [18 * 60 + 40, 19 * 60 + 50, ["united-states"]],
  [1 * 60 + 10, 2 * 60 + 40, ["china"]], [23 * 60 + 15, 24 * 60, ["japan"]]];
const NAMES = new Set(["GDP Annual Growth Rate", "GDP Growth Rate", "Inflation Rate", "Core Inflation Rate", "Interest Rate", "Unemployment Rate", "Industrial Production",
  "Manufacturing PMI", "Services PMI", "Composite PMI", "Balance of Trade", "Exports", "Imports", "Current Account", "Foreign Exchange Reserves",
  "Producer Prices Change", "Food Inflation", "Loan Growth", "Deposit Growth", "Government Budget Value", "Government Revenues", "Fiscal Expenditure", "Non Farm Payrolls",
  "Retail Sales YoY", "Business Confidence", "Consumer Confidence", "Foreign Direct Investment", "Exports YoY", "Interbank Rate", "WPI Fuel YoY", "WPI Food Index YoY",
  "Inflation Expectations", "Car Registrations", "Total Vehicle Sales", "Construction Output", "Electricity Production", "Steel Production", "Manufacturing Production",
  "Capacity Utilization", "Money Supply M3", "Bank Lending Rate", "Cash Reserve Ratio", "Reverse Repo Rate", "External Debt", "Capital Flows", "Remittances", "Gold Reserves"]);
const clean = s => s.replace(/<[^>]+>|&nbsp;/g, " ").replace(/\s+/g, " ").trim();

async function snap(country) {
  const r = await fetch(`https://tradingeconomics.com/${country}/indicators`, {headers: {"User-Agent": UA}, cf: {cacheTtl: 0}});
  if (!r.ok) throw new Error(`${country} ${r.status}`);
  const h = await r.text(), out = {}, re = /<tr[^>]*>([\s\S]*?)<\/tr>/g;
  let m;
  while ((m = re.exec(h))) {
    const row = m[1]; if (row.indexOf("<td") < 0) continue;
    const c = row.split(/<td[^>]*>/).slice(1).map(x => clean(x.split("</td>")[0]));
    if (c.length >= 4 && NAMES.has(c[0]) && !out[c[0]]) out[c[0]] = {v: c[1], p: c[2], r: c[c.length - 1], u: c.length >= 7 ? c[c.length - 2] : ""};
  }
  return out;
}

async function check(env, countries, force) {
  const store = JSON.parse((await env.LIVE.get("latest")) || '{"countries":{}}'), changed = [];
  for (const c of countries) {
    let cur; try { cur = await snap(c); } catch (e) { store.err = String(e); continue; }
    const old = store.countries[c] || {};
    for (const [k, x] of Object.entries(cur)) {
      const o = old[k];
      if (!o || o.v !== x.v || o.r !== x.r) { x.at = new Date().toISOString(); if (o) changed.push(`${c}: ${k} ${o.v} -> ${x.v} (${x.r})`); }
      else x.at = o.at;
    }
    store.countries[c] = cur;
  }
  store.checked = new Date().toISOString();
  if (changed.length || force) {
    store.updated = store.checked; store.last = changed.slice(0, 20);
    await env.LIVE.put("latest", JSON.stringify(store));  // writes only when something changed (free plan: 1,000 writes a day)
    if (changed.length && env.GH_TOKEN) {
      await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/update.yml/dispatches`, {method: "POST",
        headers: {"Authorization": `Bearer ${env.GH_TOKEN}`, "Accept": "application/vnd.github+json", "User-Agent": "macrolens-live", "Content-Type": "application/json"},
        body: JSON.stringify({ref: "main"})});
    }
  } else if (new Date().getUTCMinutes() % 5 === 0) {
    await env.LIVE.put("checked", store.checked);  // a heartbeat every 5 minutes keeps writes well under the free limit
  }
  return {changed, store};
}

export default {
  async scheduled(ev, env, ctx) {
    const now = new Date(), m = now.getUTCHours() * 60 + now.getUTCMinutes();
    const w = WINDOWS.find(x => m >= x[0] && m < x[1]);
    // inside a release window: check every minute; otherwise once every 15 minutes (catches unscheduled releases)
    if (w) ctx.waitUntil(check(env, w[2]));
    else if (m % 15 === 0) ctx.waitUntil(check(env, [["india", "united-states", "china", "japan"][(m / 15) % 4]]));
  },
  async fetch(req, env, ctx) {
    const url = new URL(req.url), cors = {"Access-Control-Allow-Origin": "*", "Content-Type": "application/json", "Cache-Control": "no-store"};
    if (url.pathname === "/latest") {
      const s = JSON.parse((await env.LIVE.get("latest")) || "{}"); s.checked = (await env.LIVE.get("checked")) || s.checked;
      return new Response(JSON.stringify(s), {headers: cors});
    }
    if (url.pathname === "/init") {  // first run: read all four countries once
      const r = await check(env, ["india", "united-states", "china", "japan"], true);
      return new Response(JSON.stringify({ok: true, countries: Object.keys(r.store.countries), err: r.store.err || null}), {headers: cors});
    }
    if (url.pathname === "/chart") {  // price history for the app's live charts (Yahoo Finance), cached 20 s
      const sym = url.searchParams.get("s") || "", R = {"1d": "5m", "5d": "15m", "1mo": "60m", "6mo": "1d", "1y": "1d", "5y": "1wk"}, rg = url.searchParams.get("r") || "1d";
      if (!/^[A-Za-z0-9^=.&_-]{1,24}$/.test(sym) || !R[rg]) return new Response(JSON.stringify({ok: false, err: "bad symbol or range"}), {status: 400, headers: cors});
      const cache = caches.default, key = new Request("https://chart.cache/" + sym + "/" + rg);
      const hit = await cache.match(key); if (hit) { const r = new Response(hit.body, hit); Object.entries(cors).forEach(([k, v]) => r.headers.set(k, v)); return r; }
      try {
        const yr = rg === "1d" ? "5d" : rg;  // "1d" returns nothing on holidays, so take 5 days and keep the last session
        const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${yr}&interval=${R[rg]}&includePrePost=false`, {headers: {"User-Agent": UA}});
        const j = await r.json(), res = j.chart && j.chart.result && j.chart.result[0];
        if (!res) return new Response(JSON.stringify({ok: false, err: (j.chart && j.chart.error && j.chart.error.description) || "no data"}), {status: 404, headers: cors});
        const q = (res.indicators.quote || [{}])[0], t = res.timestamp || [], rows = [];
        for (let i = 0; i < t.length; i++) if (q.close && q.close[i] != null) rows.push([t[i], q.open[i], q.high[i], q.low[i], q.close[i]]);
        let out = rows;
        if (rg === "1d" && rows.length) { const day = x => new Date((x + (res.meta.gmtoffset || 0)) * 1000).toISOString().slice(0, 10), last = day(rows[rows.length - 1][0]); out = rows.filter(x => day(x[0]) === last); }
        const m = res.meta, body = JSON.stringify({ok: true, s: sym, r: rg, ts: new Date().toISOString(), name: m.longName || m.shortName || sym, cur: m.currency, tz: m.exchangeTimezoneName,
          price: m.regularMarketPrice, prev: rg === "1d" ? (out.length && rows.length > out.length ? rows[rows.length - out.length - 1][4] : m.chartPreviousClose) : m.chartPreviousClose, rows: out});
        const resp = new Response(body, {headers: {...cors, "Content-Type": "application/json", "Cache-Control": "max-age=20"}});
        ctx.waitUntil(cache.put(key, resp.clone()));
        return resp;
      } catch (e) {
        return new Response(JSON.stringify({ok: false, err: String(e)}), {status: 502, headers: cors});
      }
    }
    if (url.pathname === "/quote") {  // live prices for one futures instrument: spot + near + next contracts (TradingView)
      const t = [...new Set((url.searchParams.get("t") || "").split(","))].filter(x => /^(NSE|MCX|NYMEX|COMEX|LME|FX_IDC|TVC):[A-Z0-9_!.]{1,30}$/.test(x)).slice(0, 8);
      if (!t.length) return new Response(JSON.stringify({ok: false, err: "no tickers"}), {status: 400, headers: cors});
      try {
        const r = await fetch("https://scanner.tradingview.com/global/scan", {method: "POST",
          headers: {"User-Agent": UA, "Content-Type": "application/json", "Origin": "https://www.tradingview.com", "Referer": "https://www.tradingview.com/"},
          body: JSON.stringify({symbols: {tickers: t, query: {types: []}}, columns: ["close", "change", "update_mode", "open_interest", "volume", "high", "low"]})});
        const j = await r.json(), q = {};
        for (const row of j.data || []) { const d = row.d || []; q[row.s] = {p: d[0], chg: d[1], mode: d[2], oi: d[3], v: d[4], hi: d[5], lo: d[6]}; }
        return new Response(JSON.stringify({ok: true, ts: new Date().toISOString(), q}), {headers: cors});
      } catch (e) {
        return new Response(JSON.stringify({ok: false, err: String(e)}), {status: 502, headers: cors});
      }
    }
    return new Response(JSON.stringify({ok: true, app: "MacroLens live helper", use: "/latest, /quote?t=NSE:RELIANCE, /chart?s=^NSEI&r=1d"}), {headers: cors});
  }
};
