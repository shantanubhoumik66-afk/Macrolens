#!/usr/bin/env python3
"""MacroLens data collector.

Runs on GitHub Actions every hour. Uses only the Python standard library.
Writes JSON files into site/data/ which the app reads.
Each source is independent: if one fails, the others still update and the
last good value is kept (read back from the live site).
"""
import csv, io, json, os, re, sys, time, urllib.parse, urllib.request, zipfile
from datetime import datetime, timedelta, timezone, date
from email.utils import parsedate_to_datetime
from xml.etree import ElementTree as ET
from zoneinfo import ZoneInfo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "site", "data")
os.makedirs(OUT, exist_ok=True)
UTC, IST, NY, CN = timezone.utc, ZoneInfo("Asia/Kolkata"), ZoneInfo("America/New_York"), ZoneInfo("Asia/Shanghai")
NOW = datetime.now(UTC)
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
BOT = "MacroLens study app (github.com/shantanubhoumik66-afk/Macrolens) macrolens-bot@users.noreply.github.com"
LIVE = os.environ.get("LIVE_URL", "").rstrip("/")  # e.g. https://user.github.io/Macrolens
STATUS = {}
FAST = os.environ.get("FAST") == "1"  # quick run around a release: only release data + prices
MANUAL = json.load(open(os.path.join(ROOT, "scripts", "manual.json"), encoding="utf-8"))


def get(url, timeout=25, headers=None, tries=2, ua=None):
    h = {"User-Agent": ua or UA, "Accept": "*/*", "Accept-Language": "en-US,en;q=0.9"}
    h.update(headers or {})
    last = None
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=timeout) as r:
                return r.read()
        except Exception as e:  # noqa
            last = e
            time.sleep(2 + i * 3)
    raise last


def ok(name, msg="ok"):
    STATUS[name] = {"ok": True, "msg": msg}


def bad(name, err):
    STATUS[name] = {"ok": False, "msg": str(err)[:200]}
    print(f"[warn] {name}: {err}", file=sys.stderr)


def load_prev(fn):
    """Last published copy (from the live site) so values survive a failed source."""
    if not LIVE:
        return {}
    try:
        return json.loads(get(f"{LIVE}/data/{fn}?t={int(time.time())}", timeout=15, tries=1))
    except Exception as e:
        print(f"[info] no previous {fn}: {e}", file=sys.stderr)
        return {}


def save(fn, obj):
    with open(os.path.join(OUT, fn), "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))


# --------------------------------------------------------------------------- prices
PRICES = [  # id, name, CNBC symbol, unit, link   (Nifty / Bank Nifty come from NSE)
    ("brent", "Brent crude", "@LCO.1", "$/bbl", "https://www.cnbc.com/quotes/@LCO.1"),
    ("wti", "WTI crude", "@CL.1", "$/bbl", "https://www.cnbc.com/quotes/@CL.1"),
    ("natgas", "Natural gas", "@NG.1", "$/MMBtu", "https://www.cnbc.com/quotes/@NG.1"),
    ("gold", "Gold", "@GC.1", "$/oz", "https://www.cnbc.com/quotes/@GC.1"),
    ("silver", "Silver", "@SI.1", "$/oz", "https://www.cnbc.com/quotes/@SI.1"),
    ("copper", "Copper", "@HG.1", "$/lb", "https://www.cnbc.com/quotes/@HG.1"),
    ("usdinr", "USD/INR", "INR=", "₹", "https://www.cnbc.com/quotes/INR="),
    ("dxy", "Dollar index", ".DXY", "", "https://www.cnbc.com/quotes/.DXY"),
    ("us10y", "US 10Y yield", "US10Y", "%", "https://www.cnbc.com/quotes/US10Y"),
]
NSE = [("nifty", "Nifty 50", "NIFTY 50"), ("banknifty", "Bank Nifty", "NIFTY BANK"), ("vix", "India VIX", "INDIA VIX")]


def fnum(x):
    try:
        return float(str(x).replace(",", "").replace("%", "").replace("+", ""))
    except Exception:
        return None


def fetch_prices():
    old = {p["id"]: p for p in load_prev("prices.json").get("items", [])}
    items = []

    def keep(pid, price, prevclose, url, name, unit, t=None):
        o = old.get(pid, {})
        closes = list(o.get("closes", []))
        # hourly history (kept from the previous published copy), up to 7 days
        if not closes or abs(closes[-1] - price) > 1e-9:
            closes.append(round(price, 4))
        closes = closes[-168:]
        chg = price - prevclose if prevclose else 0
        items.append({"id": pid, "name": name, "unit": unit, "price": round(price, 4), "chg": round(chg, 4),
                      "pct": round(chg / prevclose * 100, 2) if prevclose else 0, "closes": closes,
                      "time": t or NOW.isoformat(), "url": url, "stale": False})

    try:
        syms = "|".join(p[2] for p in PRICES)
        j = json.loads(get("https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=" +
                           urllib.parse.quote(syms, safe="|@.=") + "&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json"))
        q = {x.get("symbol"): x for x in j["FormattedQuoteResult"]["FormattedQuote"]}
        for pid, name, sym, unit, url in PRICES:
            x = q.get(sym, {})
            last, prevc = fnum(x.get("last")), fnum(x.get("previous_day_closing"))
            if last is None:
                bad("price:" + pid, "no quote")
                if pid in old: o = dict(old[pid]); o["stale"] = True; items.append(o)
                continue
            if prevc is None and fnum(x.get("change")) is not None:
                prevc = last - fnum(x.get("change"))
            keep(pid, last, prevc, url, name, unit, x.get("last_time"))
            ok("price:" + pid)
    except Exception as e:
        bad("price:cnbc", e)
        for pid, *_ in PRICES:
            if pid in old: o = dict(old[pid]); o["stale"] = True; items.append(o)
    try:
        j = json.loads(get("https://www.nseindia.com/api/allIndices", headers={"Referer": "https://www.nseindia.com/"}))
        q = {x.get("index"): x for x in j.get("data", [])}
        for pid, name, idx in NSE:
            x = q.get(idx)
            if not x:
                bad("price:" + pid, "not in NSE list"); continue
            keep(pid, float(x["last"]), float(x["previousClose"]), "https://www.nseindia.com/market-data/live-market-indices", name, "")
            ok("price:" + pid)
    except Exception as e:
        bad("price:nse", e)
        for pid, *_ in NSE:
            if pid in old: o = dict(old[pid]); o["stale"] = True; items.append(o)
    save("prices.json", {"updated": NOW.isoformat(), "items": items})
    return {i["id"]: i for i in items}


# --------------------------------------------------------------------------- FRED (no key)
def fred(series, n=40):
    raw = get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={series}", ua=BOT, timeout=30).decode()
    rows = list(csv.reader(io.StringIO(raw)))[1:]
    pts = [(r[0], float(r[1])) for r in rows if len(r) > 1 and r[1] not in (".", "")]
    return pts[-n:]


def yoy(pts):
    d = {p[0]: p[1] for p in pts}
    out = []
    for dt, v in pts:
        y = str(int(dt[:4]) - 1) + dt[4:]
        if y in d:
            out.append((dt, round((v / d[y] - 1) * 100, 2)))
    return out


def diff(pts, scale=1.0):
    return [(pts[i][0], round((pts[i][1] - pts[i - 1][1]) * scale, 1)) for i in range(1, len(pts))]


def thin(pts, step):
    out = pts[::-1][::step][::-1]
    return out


def item(iid, pts, unit, url, src, decimals=2):
    pts = pts[-14:]
    return {"id": iid, "value": round(pts[-1][1], decimals), "prev": round(pts[-2][1], decimals) if len(pts) > 1 else None,
            "date": pts[-1][0], "unit": unit, "hist": [p[1] for p in pts], "url": url, "src": src}


PREV_DATA = {}


def fetch_data():
    prev_pub = {d["id"]: d for d in load_prev("data.json").get("items", [])}
    PREV_DATA.update(prev_pub)
    items = []

    FAST_IDS = {"eia_crude", "eia_gas"}

    def add(iid, fn):
        if FAST and iid not in FAST_IDS:
            if iid in prev_pub: items.append(prev_pub[iid])
            return
        try:
            it = fn()
            if it:
                p = prev_pub.get(iid)
                # remember when the value last changed (used to fill "actual" in the calendar)
                if p and p.get("date") == it["date"] and p.get("value") == it["value"]:
                    it["changed"] = p.get("changed")
                    it["before"] = p.get("before", it.get("prev"))
                else:
                    it["changed"] = NOW.isoformat() if p else None
                    it["before"] = p.get("value") if p else it.get("prev")
                items.append(it); ok("data:" + iid, it["date"])
        except Exception as e:
            bad("data:" + iid, e)
            if iid in prev_pub:
                o = dict(prev_pub[iid]); o["stale"] = True; items.append(o)
        time.sleep(0.3)

    F = "https://fred.stlouisfed.org/series/"
    add("us_nfp", lambda: item("us_nfp", diff(fred("PAYEMS", 16)), "K", "https://www.bls.gov/news.release/empsit.toc.htm", "BLS via FRED", 0))
    add("us_unrate", lambda: item("us_unrate", fred("UNRATE", 14), "%", F + "UNRATE", "BLS via FRED", 1))
    add("us_cpi", lambda: item("us_cpi", yoy(fred("CPIAUCSL", 30)), "%", "https://www.bls.gov/cpi/", "BLS via FRED", 1))
    add("us_core_cpi", lambda: item("us_core_cpi", yoy(fred("CPILFESL", 30)), "%", "https://www.bls.gov/cpi/", "BLS via FRED", 1))
    add("us_gdp", lambda: item("us_gdp", fred("A191RL1Q225SBEA", 12), "%", "https://www.bea.gov/data/gdp/gross-domestic-product", "BEA via FRED", 1))
    add("fed_funds", lambda: item("fed_funds", thin(fred("DFEDTARU", 400), 30), "%", "https://www.federalreserve.gov/monetarypolicy/openmarket.htm", "Federal Reserve via FRED", 2))
    add("us_10y2y", lambda: item("us_10y2y", thin(fred("T10Y2Y", 60), 4), "%", F + "T10Y2Y", "FRED", 2))
    add("us_claims", lambda: item("us_claims", [(d, v / 1000) for d, v in fred("ICSA", 14)], "K", "https://www.dol.gov/ui/data.pdf", "DOL via FRED", 0))
    add("india_10y", lambda: item("india_10y", fred("INDIRLTLT01STM", 14), "%", "https://www.rbi.org.in/", "OECD via FRED (monthly)", 2))
    add("eia_crude", fetch_eia_crude)
    add("eia_gas", fetch_eia_gas)
    for cid, code, nm in COT:
        add("cot_" + cid, lambda code=code, cid=cid: fetch_cot(cid, code))
    # RBI policy rates (kept in scripts/manual.json, updated after each policy)
    for k, v in MANUAL["rbi"].items():
        if isinstance(v, dict) and "value" in v:
            items.append({"id": "rbi_" + k, "value": v["value"], "prev": v.get("prev"), "date": MANUAL["rbi"]["asof"],
                          "unit": "%", "hist": v.get("hist", []), "url": "https://www.rbi.org.in/", "src": "RBI", "manual": True})
    # after a policy meeting, pick up the new repo rate automatically if the manual value is now out of date
    try:
        if not FAST or NOW.astimezone(IST).date().isoformat() in MANUAL["rbi_decisions"]:
            h = get("https://tradingeconomics.com/india/interest-rate", timeout=25).decode("utf-8", "ignore")
            md = re.search(r'<meta id="metaDesc" name="description" content="([^"]+)"', h)
            mv = md and re.search(r"(?:to|at)\s+(\d+(?:\.\d+)?)\s*(?:%|percent)", md.group(1))
            if mv:
                tv = float(mv.group(1))
                if 2 <= tv <= 12 and abs(tv - MANUAL["rbi"]["repo"]["value"]) > 1e-9:
                    for itm in items:
                        if itm["id"] in ("rbi_repo", "rbi_sdf", "rbi_msf"):
                            nv = round(tv + {"rbi_repo": 0, "rbi_sdf": -.25, "rbi_msf": .25}[itm["id"]], 2)
                            itm.update({"prev": itm["value"], "value": nv, "date": NOW.astimezone(IST).date().isoformat(), "hist": (itm["hist"] + [nv])[-10:],
                                        "src": "Trading Economics (auto)", "url": "https://tradingeconomics.com/india/interest-rate", "manual": False})
                    MANUAL["rbi"]["repo"]["value"] = tv
                    bad("rbi:auto", f"repo rate picked up from Trading Economics: {tv}% — update scripts/manual.json")
            ok("rbi:check")
    except Exception as e:
        bad("rbi:check", e)
    # US releases: Trading Economics is the source (it posts within minutes; FRED can lag by hours)
    for iid, path in TE_US.items():
        if FAST and iid not in ("us_nfp", "us_unrate", "us_claims", "us_cpi", "us_core_cpi", "eia_crude", "eia_gas"):
            for itm in items:
                if itm["id"] == iid and prev_pub.get(iid, {}).get("src") == "Trading Economics": itm.update({k: prev_pub[iid][k] for k in ("value", "prev", "date", "src", "url", "hist") if k in prev_pub[iid]})
            continue
        try:
            r = te_rel(path)
            if r["value"] is None: raise RuntimeError("no value")
            itm = next((x for x in items if x["id"] == iid), None)
            if itm is None:
                itm = {"id": iid, "unit": {"us_nfp": "K", "us_claims": "K"}.get(iid, "%"), "hist": []}; items.append(itm)
            newer = str(r["date"]) >= str(itm.get("date", ""))[:10]
            if newer:
                if str(r["date"]) != str(itm.get("date", ""))[:10]: itm["hist"] = (itm.get("hist", []) + [r["value"]])[-14:]
                elif itm.get("hist"): itm["hist"][-1] = r["value"]
                itm.update({"value": r["value"], "prev": r["prev"] if r["prev"] is not None else itm.get("prev"), "date": r["date"],
                            "value_txt": r["value_txt"], "prev_txt": r["prev_txt"]})
                if r["fc_next"]: itm["fc_next"] = r["fc_next"]
                if iid == "eia_crude" and isinstance(itm.get("rows"), list) and not any(x.get("d") == r["date"] for x in itm["rows"]):
                    itm["rows"] = (itm["rows"] + [{"d": r["date"], "a": r["value"], "p": r["prev"]}])[-26:]  # weekly table used by Signals
            itm.update({"src": "Trading Economics", "url": r["url"]})
            p0 = prev_pub.get(iid)
            itm["changed"] = (NOW.isoformat() if p0 and (p0.get("date") != itm["date"] or p0.get("value") != itm["value"]) else (p0 or {}).get("changed"))
            ok("data:te:" + iid, str(r["date"]))
        except Exception as e:
            bad("data:te:" + iid, e)
        time.sleep(1)
    te = fetch_te(prev_pub)
    for iid, it in te.items():
        if iid == "india_cpi_te":
            continue
        p = prev_pub.get(iid)
        if p and p.get("date") == it["date"] and p.get("value") == it["value"]:
            it["changed"] = p.get("changed"); it["before"] = p.get("before", it.get("prev"))
        else:
            it["changed"] = NOW.isoformat() if p else None; it["before"] = p.get("value") if p else it.get("prev")
        items.append(it)
    c = dict(MANUAL["india"]["cpi"])
    t = te.get("india_cpi_te")
    if t and not t.get("stale") and t["date"] >= "2026-11":  # automatic once the next release is out
        c.update({"value": t["value"], "prev": t["prev"], "date": t["date"], "hist": (c["hist"] + [t["value"]])[-14:] if t["date"] != c["date"] else c["hist"],
                  "url": t["url"], "src": "MOSPI via Trading Economics"})
    items.append({"id": "india_cpi", "value": c["value"], "prev": c["prev"], "date": c["date"], "unit": "%", "hist": c["hist"],
                  "url": c["url"], "src": c["src"], "manual": True})
    save("data.json", {"updated": NOW.isoformat(), "items": items})
    return {i["id"]: i for i in items}


def eia_leaf(url):
    """Weekly history table from an EIA 'LeafHandler' page -> [(date, value), ...]"""
    h = get(url, ua=BOT).decode("utf-8", "ignore")
    pts = []
    for yr_mon, body in re.findall(r"class='B6'>(?:&nbsp;)*\s*(\d{4})-\w{3}</td>(.*?)</tr>", h, re.S):
        for md, val in re.findall(r"class='B5'>(\d\d/\d\d)&nbsp;</td>\s*<td class='B3'>([\d,\.]+)", body):
            pts.append((f"{yr_mon}-{md[:2]}-{md[3:]}", float(val.replace(",", ""))))
    pts.sort()
    if len(pts) < 5:
        raise RuntimeError("EIA history table not recognised")
    return pts


def fetch_eia_crude():
    """US commercial crude stocks (excl. SPR), weekly change in million barrels."""
    pts = []
    try:
        pts = eia_leaf("https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=PET&s=WCESTUS1&f=W")[-28:]
    except Exception as e:
        print(f"[info] EIA history page: {e}", file=sys.stderr)
    try:  # official release table — updated the minute the report is out
        raw = get("https://ir.eia.gov/wpsr/table1.csv?t=" + str(int(time.time())), ua=BOT, tries=1).decode("utf-8", "ignore")
        rows = list(csv.reader(io.StringIO(raw)))
        row = next(r for r in rows if r and r[0].strip().startswith("Commercial (Excluding SPR)"))
        d0 = datetime.strptime(rows[0][1].strip(), "%m/%d/%y").date()
        cur, prv = (d0.isoformat(), float(row[1]) * 1000), ((d0 - timedelta(days=7)).isoformat(), float(row[2]) * 1000)
        have = {d for d, _ in pts}
        for p in (prv, cur):
            if p[0] not in have:
                pts.append(p)
        pts.sort()
    except Exception as e:
        print(f"[info] EIA table1: {e}", file=sys.stderr)
    if len(pts) < 2:
        raise RuntimeError("no EIA crude data")
    ch = [(d, round(v / 1000, 3)) for d, v in diff(pts)]
    it = item("eia_crude", ch, "M bbl", "https://www.eia.gov/petroleum/supply/weekly/", "EIA", 3)
    it["level"] = round(pts[-1][1] / 1000, 1)
    it["rows"] = [{"d": ch[i][0], "a": ch[i][1], "p": ch[i - 1][1]} for i in range(1, len(ch))][-26:]
    return it


def fetch_eia_gas():
    """US lower-48 gas storage, weekly net change in Bcf."""
    try:
        pts = eia_leaf("https://www.eia.gov/dnav/ng/hist/LeafHandler.ashx?n=NG&s=NW2_EPG0_SWO_R48_BCF&f=W")[-16:]
    except Exception:
        j = json.loads(get("https://ir.eia.gov/ngs/wngsr.json", ua=BOT).decode("utf-8-sig"))
        tot = next(x for x in j["series"] if "lower 48" in x.get("name", ""))
        cur, prev = tot["data"][0], tot["data"][1]
        pts = [(prev[0], float(prev[1])), (cur[0], float(cur[1]))]
    it = item("eia_gas", diff(pts), "Bcf", "https://ir.eia.gov/ngs/ngs.html", "EIA", 0)
    it["level"] = pts[-1][1]
    return it


COT = [("copper", "085692", "Copper"), ("gold", "088691", "Gold"), ("silver", "084691", "Silver"),
       ("crude", "067651", "WTI crude"), ("natgas", "023651", "Natural gas")]


def fetch_cot(cid, code):
    q = urllib.parse.urlencode({"cftc_contract_market_code": code, "$order": "report_date_as_yyyy_mm_dd DESC", "$limit": 14})
    rows = json.loads(get("https://publicreporting.cftc.gov/resource/6dca-aqww.json?" + q))
    pts = sorted((r["report_date_as_yyyy_mm_dd"][:10],
                  (float(r["noncomm_positions_long_all"]) - float(r["noncomm_positions_short_all"])) / 1000) for r in rows)
    return item("cot_" + cid, pts, "K contracts", "https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm", "CFTC", 1)



# --------------------------------------------------------------------------- Trading Economics pages (latest + previous release)
TE = {  # data id: (page, unit, link label)
    "ism_mfg": "united-states/business-confidence", "ism_svc": "united-states/non-manufacturing-pmi",
    "india_pmi": "india/manufacturing-pmi", "india_svc_pmi": "india/services-pmi",
    "china_nbs_pmi": "china/business-confidence", "china_sp_pmi": "china/manufacturing-pmi",
    "api_crude": "united-states/api-crude-oil-stock-change", "rig_count": "united-states/crude-oil-rigs",
    "india_gdp": "india/gdp-growth-annual", "india_cpi_te": "india/inflation-cpi",
}
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]


def te_page(path):
    h = get("https://tradingeconomics.com/" + path, timeout=25, tries=1).decode("utf-8", "ignore")
    m = re.search(r'<meta id="metaDesc" name="description" content="([^"]+)"', h)
    if not m:
        raise RuntimeError("no summary on page")
    desc = m.group(1)
    sent = desc.split(". ")[0]
    val = re.search(r"\b(?:to|at|by|expanded|grew|contracted|shrank|advanced|increased|decreased|rose|fell)\s+(-?\d[\d,]*\.?\d*)", sent)
    if not val:
        raise RuntimeError("value not found: " + sent[:120])
    prev = re.search(r"\bfrom\s+(-?\d[\d,]*\.?\d*)", sent)
    months = [mo for mo in re.findall(r"\b(" + "|".join(MONTHS) + r")\b", sent)]
    yr = re.findall(r"\b(20\d\d)\b", sent)
    q = re.search(r"\b(first|second|third|fourth) quarter of (20\d\d)", sent)
    ref = None
    if months and yr:
        ref = f"{yr[-1]}-{MONTHS.index(months[0]) + 1:02d}"
    elif q:
        ref = f"{q.group(2)}-Q{['first', 'second', 'third', 'fourth'].index(q.group(1)) + 1}"
    wk = re.search(r"(?:week ending |\bin )(" + "|".join(MONTHS) + r") (\d{1,2})\b(?:,? (20\d\d))?", sent)
    if wk:  # weekly series: "in November 27" / "week ending November 27"
        y = int(wk.group(3) or NOW.year)
        d = date(y, MONTHS.index(wk.group(1)) + 1, int(wk.group(2)))
        if not wk.group(3) and d > (NOW + timedelta(days=3)).date():
            d = date(y - 1, d.month, d.day)
        ref = d.isoformat()
    f = lambda x: float(x.replace(",", ""))
    out = {"value": f(val.group(1)), "prev": f(prev.group(1)) if prev else None, "ref": ref, "text": sent[:220],
           "url": "https://tradingeconomics.com/" + path}
    # exact figures from the page's release table (the summary line is rounded)
    rows = [r for r in re.findall(r"<tr[^>]*>(.*?)</tr>", h, re.S) if 'id="actual"' in r]
    def cell(row, name):
        m2 = re.search(r'id="' + name + r'"[^>]*>(.*?)</td>', row, re.S)
        return re.sub(r"<[^>]+>|&nbsp;", " ", m2.group(1)).strip() if m2 else ""
    rel = [r for r in rows if cell(r, "actual")]
    hist_rows = []
    for r in rel[-12:]:
        ref_txt = cell(r, "reference")
        mm = re.search(r"([A-Z][a-z]{2})/(\d{1,2})", ref_txt)
        n_a = re.sub(r"[^\d\.\-]", "", cell(r, "actual")); n_p = re.sub(r"[^\d\.\-]", "", cell(r, "previous"))
        if mm and n_a and n_p:
            mi = [x[:3] for x in MONTHS].index(mm.group(1)) + 1
            y = NOW.year if mi <= NOW.month + 1 else NOW.year - 1
            hist_rows.append({"d": f"{y}-{mi:02d}-{int(mm.group(2)):02d}", "a": float(n_a), "p": float(n_p),
                              "a_txt": cell(r, "actual"), "p_txt": cell(r, "previous")})
    if hist_rows:
        out["rows"] = hist_rows
    if rel:
        last = rel[-1]
        a_txt, p_txt = cell(last, "actual"), cell(last, "previous")
        num = lambda t: float(re.sub(r"[^\d\.\-]", "", t)) if re.search(r"\d", t) else None
        if num(a_txt) is not None and abs(num(a_txt) - out["value"]) <= max(0.06 * abs(out["value"]), 0.051):
            out.update({"value": num(a_txt), "value_txt": a_txt})
            if p_txt and num(p_txt) is not None:
                out.update({"prev": num(p_txt), "prev_txt": p_txt})
        idx = rows.index(last)
        nxt = rows[idx + 1] if idx + 1 < len(rows) else None
        if nxt:
            fc = cell(nxt, "consensus") or cell(nxt, "forecast")
            if fc:
                out["fc_next"] = fc
    return out


def te_rel(path):
    """Latest release from a Trading Economics page's release table: actual, previous, period, next forecast."""
    h = get("https://tradingeconomics.com/" + path, timeout=25, tries=1).decode("utf-8", "ignore")
    rows = [r for r in re.findall(r"<tr[^>]*>(.*?)</tr>", h, re.S) if 'id="actual"' in r]
    cell = lambda r, n: re.sub(r"\s+", " ", re.sub(r"<[^>]+>|&nbsp;", " ", (re.search(r'id="' + n + r'"[^>]*>(.*?)</td>', r, re.S) or [None, ""])[1])).strip()
    def num(t):
        m = re.search(r"-?\d[\d,]*\.?\d*", t or "")
        return float(m.group(0).replace(",", "")) if m else None
    rel = [r for r in rows if cell(r, "actual")]
    if not rel:
        raise RuntimeError("no release rows")
    last = rel[-1]; dt = re.search(r"(20\d\d)-(\d\d)-(\d\d)", last)
    ref = cell(last, "reference"); ry, rm = (int(dt.group(1)), int(dt.group(2))) if dt else (NOW.year, NOW.month)
    mw, mm, mq = re.match(r"([A-Z][a-z]{2})/(\d{1,2})$", ref), re.match(r"([A-Z][a-z]{2})$", ref), re.match(r"Q([1-4])$", ref)
    if mw:
        mo = [x[:3] for x in MONTHS].index(mw.group(1)) + 1; per = f"{ry - (1 if mo > rm else 0)}-{mo:02d}-{int(mw.group(2)):02d}"
    elif mm:
        mo = [x[:3] for x in MONTHS].index(mm.group(1)) + 1; per = f"{ry - (1 if mo > rm else 0)}-{mo:02d}-01"
    elif mq:
        q = int(mq.group(1)); per = f"{ry - (1 if q * 3 > rm else 0)}-{(q - 1) * 3 + 1:02d}-01"
    elif not ref and dt:  # policy decisions have no reference period: use the decision date
        per = dt.group(0)
    else:
        raise RuntimeError("reference not understood: " + ref)
    i = rows.index(last); nxt = rows[i + 1] if i + 1 < len(rows) else None
    def when(r):  # release date + time from the row's first cells (Trading Economics shows UTC to our server)
        dm = re.search(r"(20\d\d-\d\d-\d\d)</td>\s*<td[^>]*>\s*(\d{1,2}:\d\d\s*[AP]M)?", r or "")
        if not dm: return None
        try:
            t = datetime.strptime(dm.group(1) + " " + (dm.group(2) or "12:00 PM").replace("  ", " "), "%Y-%m-%d %I:%M %p")
            return t.replace(tzinfo=timezone.utc).isoformat()
        except Exception:
            return dm.group(1) + "T12:00:00+00:00"
    return {"rel": when(last), "next": when(nxt), "value": num(cell(last, "actual")), "prev": num(cell(last, "previous")), "date": per, "value_txt": cell(last, "actual"),
            "prev_txt": cell(last, "previous"), "fc_next": (cell(nxt, "consensus") or cell(nxt, "forecast")) if nxt else "", "url": "https://tradingeconomics.com/" + path}


TE_US = {"us_nfp": "united-states/non-farm-payrolls", "us_unrate": "united-states/unemployment-rate", "us_cpi": "united-states/inflation-cpi",
         "us_core_cpi": "united-states/core-inflation-rate", "us_claims": "united-states/jobless-claims", "us_gdp": "united-states/gdp-growth",
         "fed_funds": "united-states/interest-rate", "eia_crude": "united-states/crude-oil-stocks-change", "eia_gas": "united-states/natural-gas-stocks-change"}


def fetch_te(prev_pub):
    out = {}
    for iid, path in TE.items():
        if FAST and iid not in ("api_crude", "rig_count"):
            if iid in prev_pub: out[iid] = prev_pub[iid]
            continue
        try:
            r = te_page(path)
            old = prev_pub.get(iid, {})
            if r["prev"] is None and iid in MANUAL.get("seed_prev", {}) and not old.get("prev"):
                r["prev"] = MANUAL["seed_prev"][iid]
            if r["prev"] is None and old.get("date") != r["ref"]:
                r["prev"] = old.get("value")
            elif r["prev"] is None:
                r["prev"] = old.get("prev")
            hist = list(old.get("hist", []))
            if old.get("date") != r["ref"]:
                if r["prev"] is not None and not hist:
                    hist.append(r["prev"])
                hist.append(r["value"])
            hist = hist[-14:] or [r["value"]]
            unit = {"api_crude": "M bbl", "india_gdp": "%", "india_cpi_te": "%"}.get(iid, "")
            out[iid] = {"id": iid, "value": r["value"], "prev": r["prev"], "date": r["ref"] or "", "unit": unit, "hist": hist,
                        "url": r["url"], "src": "Trading Economics", "note": r["text"],
                        **{k: r[k] for k in ("value_txt", "prev_txt", "fc_next", "rows") if r.get(k)}}
            if r.get("rows"):  # keep a longer history than the page shows
                keep = {x["d"]: x for x in (MANUAL.get("api_rows_seed", []) if iid == "api_crude" else [])}
                keep.update({x["d"]: x for x in old.get("rows", [])}); keep.update({x["d"]: x for x in r["rows"]})
                out[iid]["rows"] = [keep[k] for k in sorted(keep)][-26:]
            ok("data:" + iid, r["ref"] or "")
        except Exception as e:
            bad("data:" + iid, e)
            if iid in prev_pub:
                o = dict(prev_pub[iid]); o["stale"] = True; out[iid] = o
        time.sleep(1.5)
    return out


# --------------------------------------------------------------------------- ForexFactory weekly calendar (forecasts)
FF_MAP = [  # event id, country, title must contain
    ("ism_mfg", "USD", "ISM Manufacturing PMI"), ("ism_svc", "USD", "ISM Services PMI"),
    ("us_nfp", "USD", "Non-Farm Employment Change"), ("us_cpi", "USD", "CPI y/y"), ("eia_crude", "USD", "Crude Oil Inventories"),
    ("eia_gas", "USD", "Natural Gas Storage"), ("us_claims", "USD", "Unemployment Claims"), ("fomc", "USD", "Federal Funds Rate"),
    ("china_nbs_pmi", "CNY", "Manufacturing PMI"), ("china_sp_pmi", "CNY", "RatingDog Manufacturing PMI"),
]


def fetch_ff():
    try:
        rows = json.loads(get("https://nfs.faireconomy.media/ff_calendar_thisweek.json", tries=1))
        ok("calendar:forecasts", f"{len(rows)} events")
        return rows
    except Exception as e:
        bad("calendar:forecasts", e)
        return []


# --------------------------------------------------------------------------- calendar
def at(d, hh, mm, tz):
    return datetime(d.year, d.month, d.day, hh, mm, tzinfo=tz).astimezone(UTC)


def biz_days(y, m):
    d = date(y, m, 1)
    while d.month == m:
        if d.weekday() < 5:
            yield d
        d += timedelta(days=1)


def nth_biz(y, m, n):
    return list(biz_days(y, m))[n - 1]


def last_day(y, m):
    return (date(y + (m == 12), m % 12 + 1, 1) - timedelta(days=1))


def last_biz(y, m):
    return list(biz_days(y, m))[-1]


def bls_dates():
    """NFP and CPI dates from the official BLS release calendar (ICS)."""
    out = {"nfp": [], "us_cpi": []}
    try:
        txt = get("https://www.bls.gov/schedule/news_release/bls.ics", headers={"Accept": "text/calendar"}, ua=BOT, tries=1).decode("utf-8", "ignore")
        txt = re.sub(r"\r?\n[ \t]", "", txt)
        for ev in txt.split("BEGIN:VEVENT")[1:]:
            s = re.search(r"SUMMARY[^:]*:(.*)", ev); d = re.search(r"DTSTART[^:]*:(\d{8})T?(\d{4})?", ev)
            if not s or not d:
                continue
            day = datetime.strptime(d.group(1), "%Y%m%d").date()
            if "Employment Situation" in s.group(1):
                out["nfp"].append(day)
            elif s.group(1).strip().startswith("Consumer Price Index"):
                out["us_cpi"].append(day)
        ok("calendar:bls", f"{len(out['nfp'])} NFP, {len(out['us_cpi'])} CPI dates")
    except Exception as e:
        bad("calendar:bls", e)
    return out


def build_calendar(data):
    start, end = (NOW - timedelta(days=3)).date(), (NOW + timedelta(days=24)).date()
    ev = []

    def E(eid, when, approx=False):
        if start <= when.astimezone(IST).date() <= end:
            ev.append({"id": eid, "ts": when.isoformat(), "approx": approx})

    d = start
    while d <= end:
        wd = d.weekday()
        if wd == 1: E("api_crude", at(d, 16, 30, NY))
        if wd == 2: E("eia_crude", at(d, 10, 30, NY))
        if wd == 3: E("eia_gas", at(d, 10, 30, NY)); E("us_claims", at(d, 8, 30, NY))
        if wd == 4: E("rig_count", at(d, 13, 0, NY)); E("cot", at(d, 15, 30, NY))
        d += timedelta(days=1)
    months = sorted({(start.year, start.month), (end.year, end.month)} | {((start + timedelta(days=k)).year, (start + timedelta(days=k)).month) for k in range(0, 30)})
    bls = {"nfp": [], "us_cpi": []}  # BLS blocks automated calendar downloads; official dates are in manual.json
    for y, m in months:
        E("ism_mfg", at(nth_biz(y, m, 1), 10, 0, NY)); E("ism_svc", at(nth_biz(y, m, 3), 10, 0, NY))
        E("india_pmi", at(nth_biz(y, m, 1), 10, 30, IST)); E("india_svc_pmi", at(nth_biz(y, m, 3), 10, 30, IST))
        E("china_nbs_pmi", at(last_day(y, m), 9, 30, CN)); E("china_sp_pmi", at(nth_biz(y, m, 1), 9, 45, CN))
        d14 = date(y, m, 14)
        while d14.weekday() >= 5: d14 += timedelta(days=1)
        E("india_cpi", at(d14, 16, 0, IST))
        if m in (2, 5, 8, 11): E("india_gdp", at(last_biz(y, m), 16, 0, IST))
        if not bls["nfp"] and not MANUAL.get("us_nfp_dates"):
            fri = next(x for x in biz_days(y, m) if x.weekday() == 4)
            E("us_nfp", at(fri, 8, 30, NY), approx=True)
    nfp = bls["nfp"] or [date.fromisoformat(x) for x in MANUAL.get("us_nfp_dates", [])]
    cpi = bls["us_cpi"] or [date.fromisoformat(x) for x in MANUAL.get("us_cpi_dates", [])]
    for x in nfp: E("us_nfp", at(x, 8, 30, NY))
    for x in cpi: E("us_cpi", at(x, 8, 30, NY))
    for s in MANUAL["rbi_decisions"]: E("rbi_policy", at(date.fromisoformat(s), 10, 0, IST))
    for s in MANUAL["fomc_decisions"]: E("fomc", at(date.fromisoformat(s), 14, 0, NY))
    for x in MANUAL.get("extra_events", []): E(x["id"], datetime.fromisoformat(x["ts"]).astimezone(UTC), x.get("approx", False))

    # attach previous / actual / forecast
    link = {"us_nfp": "us_nfp", "us_cpi": "us_cpi", "eia_crude": "eia_crude", "eia_gas": "eia_gas", "us_claims": "us_claims",
            "cot": "cot_copper", "rbi_policy": "rbi_repo", "fomc": "fed_funds", "india_cpi": "india_cpi",
            "ism_mfg": "ism_mfg", "ism_svc": "ism_svc", "india_pmi": "india_pmi", "india_svc_pmi": "india_svc_pmi",
            "china_nbs_pmi": "china_nbs_pmi", "china_sp_pmi": "china_sp_pmi", "api_crude": "api_crude", "rig_count": "rig_count",
            "india_gdp": "india_gdp"}
    lag = {"us_nfp": 1, "us_cpi": 1, "india_cpi": 1, "ism_mfg": 1, "ism_svc": 1, "india_pmi": 1, "india_svc_pmi": 1, "china_sp_pmi": 1, "china_nbs_pmi": 0}
    weekly = {"eia_crude", "eia_gas", "us_claims", "cot", "api_crude", "rig_count"}

    def released_this_time(eid, ts, di):
        """Does the data we hold belong to this release?"""
        d = str(di.get("date") or "")
        ev_ist = ts.astimezone(IST).date()
        if eid in lag:
            y, m = ev_ist.year, ev_ist.month - lag[eid]
            if m < 1: y, m = y - 1, m + 12
            return d[:7] == f"{y}-{m:02d}"
        if eid in weekly:
            try:
                dd = date.fromisoformat(d[:10])
            except ValueError:
                return False
            return timedelta(days=0) <= (ev_ist - dd) <= timedelta(days=12)
        if eid in ("rbi_policy", "fomc"):
            ch = di.get("changed") or di.get("date")
            return bool(ch) and str(ch)[:10] >= (ev_ist - timedelta(days=1)).isoformat()
        if eid == "india_gdp":
            return True
        ch = datetime.fromisoformat(di["changed"]) if di.get("changed") else None
        return bool(ch and ch >= ts - timedelta(hours=2))

    ff = fetch_ff()
    for e in ev:
        ts = datetime.fromisoformat(e["ts"])
        for eid, cty, title in FF_MAP:
            if eid != e["id"]:
                continue
            for r in ff:
                try:
                    rt = datetime.fromisoformat(r["date"]).astimezone(UTC)
                except Exception:
                    continue
                if r.get("country") == cty and title.lower() in r.get("title", "").lower() and abs((rt - ts).total_seconds()) < 36 * 3600:
                    if eid == "china_nbs_pmi" and "ratingdog" in r["title"].lower():
                        continue
                    if r.get("forecast"): e["fc"] = r["forecast"]
                    if r.get("previous") and "prev_txt" not in e: e["prev_txt"] = r["previous"]
                    if r.get("actual"): e["act_txt"] = r["actual"]
                    break
        di = data.get(link.get(e["id"], ""))
        if not di:
            continue
        e["unit"] = di.get("unit", "")
        e["src"], e["src_url"] = di.get("src", ""), di.get("url", "")
        if ts <= NOW and released_this_time(e["id"], ts, di):
            e["actual"], e["prev"] = di["value"], di.get("prev")
            if di.get("value_txt"): e["act_exact"] = di["value_txt"]
            if di.get("prev_txt"): e["prev_exact"] = di["prev_txt"]
        elif ts <= NOW:
            e["prev"] = di["value"]; e["pending"] = True   # released, our source not updated yet
        else:
            e["prev"] = di["value"]
            if di.get("value_txt"): e["prev_exact"] = di["value_txt"]
            if di.get("fc_next") and not e.get("fc") and not any(x is not e and x["id"] == e["id"] and NOW < datetime.fromisoformat(x["ts"]) < ts for x in ev):
                e["fc"] = di["fc_next"]
    ev.sort(key=lambda e: e["ts"])
    save("calendar.json", {"updated": NOW.isoformat(), "events": ev})


# --------------------------------------------------------------------------- news
NEWS = [  # chapter, Google News query (several topics per query to stay polite)
    ("rbi", "RBI repo rate OR RBI policy OR India CPI inflation"),
    ("macro", "nonfarm payrolls OR US CPI OR Federal Reserve rates OR ISM PMI"),
    ("bond", "India bond yields OR G-sec OR US Treasury yields"),
    ("fx", "rupee dollar OR dollar index OR forex reserves India"),
    ("crude", "crude oil OPEC OR Brent OR EIA inventories OR natural gas prices"),
    ("metal", "copper prices OR LME aluminium OR zinc nickel OR China PMI metals"),
    ("gold", "gold prices OR silver prices"),
]
FEEDS = [  # publisher RSS feeds (work even when Google News is busy)
    ("Economic Times", "https://economictimes.indiatimes.com/markets/commodities/rssfeeds/1808152121.cms"),
    ("Economic Times", "https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms"),
    ("Economic Times", "https://economictimes.indiatimes.com/news/economy/rssfeeds/1373380680.cms"),
    ("Moneycontrol", "https://www.moneycontrol.com/rss/marketreports.xml"),
    ("Moneycontrol", "https://www.moneycontrol.com/rss/economy.xml"),
    ("Mint", "https://www.livemint.com/rss/markets"),
    ("Mint", "https://www.livemint.com/rss/economy"),
    ("Business Standard", "https://www.business-standard.com/rss/markets-106.rss"),
    ("Business Standard", "https://www.business-standard.com/rss/economy-102.rss"),
    ("Mining.com", "https://www.mining.com/feed/"),
    ("OilPrice", "https://oilprice.com/rss/main"),
]
CLASSIFY = [  # first match decides the chapter; headlines that match nothing are dropped
    ("rbi", r"\bRBI\b|repo rate|reserve bank of india|monetary policy committee|\bMPC\b|india('s)? (retail )?inflation|india cpi|\bCRR\b|liquidity deficit"),
    ("gold", r"\bgold\b|\bsilver\b|bullion"),
    ("crude", r"crude|\boil\b|brent|\bWTI\b|opec|petrol|diesel|natural gas|\bLNG\b|henry hub|refiner"),
    ("metal", r"copper|alumin|\bzinc\b|nickel|\blead\b|\bLME\b|\bSHFE\b|smelter|base metal|iron ore|steel|hindalco|vedanta|nalco|hindustan zinc|hindustan copper|5T"),
    ("fx", r"rupee|\bINR\b|dollar index|\bDXY\b|forex|currenc|\byen\b|\beuro\b"),
    ("bond", r"bond|yield|g-sec|gilt|treasur"),
    ("macro", r"\bfed\b|federal reserve|fomc|powell|warsh|payroll|jobs report|unemployment|\bCPI\b|inflation|\bGDP\b|\bPMI\b|recession|economy|tariff|china (econom|stimulus|factory)"),
]
CLASSIFY = [(c, re.compile(p, re.I)) for c, p in CLASSIFY]


def classify(title):
    for c, rx in CLASSIFY:
        if rx.search(title):
            return c
    return None


def parse_rss(raw):
    root = ET.fromstring(raw)
    for it in root.iter("item"):
        title = (it.findtext("title") or "").strip()
        try:
            ts = parsedate_to_datetime(it.findtext("pubDate")).astimezone(UTC).isoformat()
        except Exception:
            ts = NOW.isoformat()
        yield title, (it.findtext("link") or "").strip(), (it.findtext("source") or "").strip(), ts


def fetch_news():
    old = load_prev("news.json").get("items", [])
    if FAST and old:
        save("news.json", {"updated": NOW.isoformat(), "items": old}); return
    seen, items = set(), []

    def add(ch, title, link, src, ts, official=False):
        key = re.sub(r"\W+", "", title.lower())[:70]
        if not title or not link.startswith("http") or key in seen:
            return
        seen.add(key)
        items.append({"ch": ch, "t": title, "u": link, "s": src, "ts": ts, **({"official": True} if official else {})})

    for name, url in FEEDS:
        try:
            n = 0
            for title, link, _, ts in parse_rss(get(url, timeout=20, tries=1)):
                ch = classify(title)
                if ch:
                    add(ch, title, link, name, ts); n += 1
            ok("news:" + name + " " + url.split("/")[2], f"{n} items")
        except Exception as e:
            bad("news:" + name + " " + url.split("/")[2], e)
    for ch, q in NEWS:
        try:
            url = "https://news.google.com/rss/search?" + urllib.parse.urlencode({"q": q + " when:2d", "hl": "en-IN", "gl": "IN", "ceid": "IN:en"})
            n = 0
            for title, link, src, ts in parse_rss(get(url, tries=1)):
                if src and title.endswith(" - " + src):
                    title = title[: -len(src) - 3]
                add(classify(title) or ch, title, link, src or "News", ts); n += 1
            ok("news:google " + ch, f"{n} items")
        except Exception as e:
            bad("news:google " + ch, e)
        time.sleep(2)
    try:  # RBI's own press releases
        skip = re.compile(r"auction|t-bill|treasury bill|cut-off|vrr|vrrr|section 35a|section 56|penalty|imposes|cancels|licence|license|directions under|state government securities|money market operations", re.I)
        for title, link, _, ts in list(parse_rss(get("https://www.rbi.org.in/pressreleases_rss.xml")))[:40]:
            if not skip.search(title):
                add("rbi", title, link, "RBI press release", ts, official=True)
        ok("news:rbi-rss")
    except Exception as e:
        bad("news:rbi-rss", e)
    # keep good older items when sources are thin
    if len(items) < 60:
        for o in old:
            add(o["ch"], o["t"], o["u"], o["s"], o["ts"], o.get("official", False))
    items = [i for i in items if i["ts"] >= (NOW - timedelta(days=4)).isoformat() and i["ts"] <= (NOW + timedelta(hours=1)).isoformat()]
    items.sort(key=lambda i: i["ts"], reverse=True)
    save("news.json", {"updated": NOW.isoformat(), "items": items[:250]})


# --------------------------------------------------------------------------- futures (backwardation scanner)
FO_IDX = {"NIFTY", "BANKNIFTY", "FINNIFTY", "MIDCPNIFTY", "NIFTYNXT50"}
MCX = [("CRUDEOIL", "Crude oil", "crude", "₹/bbl"), ("NATURALGAS", "Natural gas", "crude", "₹/mmBtu"),
       ("GOLD", "Gold", "gold", "₹/10g"), ("GOLDM", "Gold mini", "gold", "₹/10g"),
       ("SILVER", "Silver", "gold", "₹/kg"), ("SILVERM", "Silver mini", "gold", "₹/kg"),
       ("COPPER", "Copper", "metal", "₹/kg"), ("ZINC", "Zinc", "metal", "₹/kg"), ("ALUMINIUM", "Aluminium", "metal", "₹/kg"),
       ("LEAD", "Lead", "metal", "₹/kg"), ("NICKEL", "Nickel", "metal", "₹/kg")]
MON = "FGHJKMNQUVXZ"


def _status(b):
    return "flat" if b is None or abs(b) < 0.02 else ("back" if b < 0 else "cont")


def _hist(old, key, day, b):
    h = [x for x in (old.get(key, {}).get("h") or []) if x[0] != day]
    if b is not None: h.append([day, round(b, 3)])
    return h[-20:]


def _nse_rows(prev):
    """Latest NSE F&O daily file. Re-uses the published copy when nothing newer exists."""
    today = NOW.astimezone(IST).date()
    for k in range(0, 9):
        d = today - timedelta(days=k)
        if d.weekday() >= 5: continue
        if prev.get("nse_date") == d.isoformat() and any(x.get("lot") for x in prev.get("items", []) if x.get("t") != "com"):
            return d, None  # already have the newest file
        url = f"https://nsearchives.nseindia.com/content/fo/BhavCopy_NSE_FO_0_0_0_{d:%Y%m%d}_F_0000.csv.zip"
        try:
            b = get(url, timeout=45, tries=1, headers={"Referer": "https://www.nseindia.com/"})
        except Exception:
            continue
        z = zipfile.ZipFile(io.BytesIO(b))
        return d, list(csv.DictReader(io.StringIO(z.read(z.namelist()[0]).decode("utf-8", "replace"))))
    raise RuntimeError("no NSE F&O file in the last 9 days")


FUT_ONLY = os.environ.get("FUT_ONLY") == "1"
FORCE = os.environ.get("FORCE") == "1"  # started by the release watcher or by hand: skip the "fetched recently" shortcuts
TV_IDX = {"NIFTY": "NIFTY", "BANKNIFTY": "BANKNIFTY", "FINNIFTY": "CNXFINANCE", "MIDCPNIFTY": "NIFTY_MID_SELECT", "NIFTYNXT50": "NIFTYJR"}


def _tv(sym):
    return sym.replace("&", "_").replace("-", "_")


def _mkt_open(kind):
    t = NOW.astimezone(IST)
    if t.weekday() >= 5: return False
    m = t.hour * 60 + t.minute
    return 9 * 60 + 15 <= m <= 15 * 60 + 40 if kind == "nse" else 9 * 60 <= m <= 23 * 60 + 59


def _live_futures(F, nse_only=False):
    """Refresh prices during market hours from TradingView's public scanner (NSE delayed 15 min, MCX real-time)."""
    nse, mcx = _mkt_open("nse"), _mkt_open("mcx") and not nse_only
    if not (nse or mcx): return
    want, tick = [], []
    for x in F.get("items", []):
        if x["t"] == "com" and not mcx: continue
        if x["t"] != "com" and not nse: continue
        ex = "MCX" if x["t"] == "com" else "NSE"
        base = x["s"] if ex == "MCX" else _tv(x["s"])
        spot = None if ex == "MCX" else f"NSE:{TV_IDX.get(x['s'], base)}"
        cs = [f"{ex}:{base}{MON[int(c['x'][5:7]) - 1]}{c['x'][:4]}" for c in x["c"]]
        want.append((x, spot, cs)); tick += ([spot] if spot else []) + cs
    if not tick: return
    try:
        body = json.dumps({"symbols": {"tickers": tick, "query": {"types": []}}, "columns": ["close", "update_mode", "open_interest", "volume"]}).encode()
        req = urllib.request.Request("https://scanner.tradingview.com/global/scan", data=body, headers={"User-Agent": UA, "Content-Type": "application/json", "Origin": "https://www.tradingview.com", "Referer": "https://www.tradingview.com/"})
        got = {r["s"]: r["d"] for r in json.loads(urllib.request.urlopen(req, timeout=30).read())["data"]}
    except Exception as e:
        bad("futures:live", e); return
    today, n = NOW.astimezone(IST).date(), 0
    for x, spot, cs in want:
        hit = False
        if spot and got.get(spot) and got[spot][0]:
            x["spot"] = got[spot][0]; hit = True
        for c, t in zip(x["c"], cs):
            d = got.get(t)
            if d and d[0]:
                c["p"] = d[0]; hit = True
                if d[2]: c["oi"] = int(d[2])
                if d[3] is not None: c["v"] = int(d[3])
                c["tk"] = t
        if not hit: continue
        n += 1
        x["lt"] = NOW.isoformat(); x["lm"] = (got.get(cs[0]) or got.get(spot) or [0, ""])[1]
        cs_ = x["c"]; x["dte"] = max(1, (date.fromisoformat(cs_[0]["x"]) - today).days)
        nx = (cs_[1]["p"] - cs_[0]["p"]) / cs_[0]["p"] * 100 if len(cs_) > 1 else None
        if x["t"] == "com":
            x["b"] = x["cv"] = round(nx, 3) if nx is not None else x["b"]
            if x.get("spot"): x["sb"] = round((cs_[0]["p"] - x["spot"]) / x["spot"] * 100, 3)
        else:
            b = (cs_[0]["p"] - x["spot"]) / x["spot"] * 100
            x["b"], x["ann"], x["cv"] = round(b, 3), round(b * 365 / x["dte"], 2), None if nx is None else round(nx, 3)
        x["st"] = _status(x["b"])
    F["live_ts"] = NOW.isoformat(); F["live_nse"] = nse; F["live_mcx"] = _mkt_open("mcx")
    ok("futures:live", f"{n} instruments refreshed")


def fetch_futures():
    prev = load_prev("futures.json")
    old = {x["s"]: x for x in prev.get("items", [])}
    if (FAST or FUT_ONLY) and prev:
        _live_futures(prev); save("futures.json", prev); return
    out = {"updated": NOW.isoformat(), "nse_date": prev.get("nse_date"), "mcx_ts": prev.get("mcx_ts"), "items": []}
    keep = lambda t: [x for x in prev.get("items", []) if x["t"] in t]
    # ---- NSE stock + index futures
    try:
        d, rows = _nse_rows(prev)
        if rows is None:
            out["items"] += keep(("stk", "idx")); ok("futures:nse", f"{d} (no newer file yet)")
        else:
            day, grp = d.isoformat(), {}
            for r in rows:
                if r.get("FinInstrmTp") not in ("STF", "IDF"): continue
                grp.setdefault(r["TckrSymb"], []).append(r)
            for sym, rs in grp.items():
                rs.sort(key=lambda r: r["XpryDt"])
                spot = fnum(rs[0].get("UndrlygPric"))
                cs = []
                for r in rs[:3]:
                    px = fnum(r.get("SttlmPric")) or fnum(r.get("ClsPric"))
                    if not px: continue
                    cs.append({"x": r["XpryDt"][:10], "p": px, "oi": int(fnum(r.get("OpnIntrst")) or 0), "doi": int(fnum(r.get("ChngInOpnIntrst")) or 0),
                               "v": int(fnum(r.get("TtlTradgVol")) or 0), "tv": round((fnum(r.get("TtlTrfVal")) or 0) / 1e7, 2)})
                if not cs or not spot: continue
                b = (cs[0]["p"] - spot) / spot * 100
                dte = max(1, (date.fromisoformat(cs[0]["x"]) - d).days)
                cv = (cs[1]["p"] - cs[0]["p"]) / cs[0]["p"] * 100 if len(cs) > 1 else None
                o = old.get(sym, {})
                lot = int(fnum(rs[0].get("NewBrdLotQty")) or 0) or None
                out["items"].append({"s": sym, "t": "idx" if rs[0]["FinInstrmTp"] == "IDF" else "stk", "spot": spot, "c": cs, "lot": lot,
                                     "b": round(b, 3), "ann": round(b * 365 / dte, 2), "cv": None if cv is None else round(cv, 3), "dte": dte,
                                     "st": _status(b), "was": o.get("st") if o.get("d") != day else o.get("was"), "d": day,
                                     "h": _hist(old, sym, day, b)})
            out["nse_date"] = day
            ok("futures:nse", f"{day} · {len(grp)} symbols")
    except Exception as e:
        bad("futures:nse", e); out["items"] += keep(("stk", "idx"))
    # ---- MCX commodity futures (prices via TradingView's public scanner)
    try:
        ist = NOW.astimezone(IST); y, m = ist.year, ist.month
        months = [(y + (m - 1 + k) // 12, (m - 1 + k) % 12) for k in range(0, 8)]
        tick = [f"MCX:{s}{MON[mm]}{yy}" for s, *_ in MCX for yy, mm in months]
        REF = ["FX_IDC:USDINR", "NYMEX:CL1!", "NYMEX:NG1!", "LME:CA1!", "LME:AH1!", "LME:ZS1!", "LME:PB1!", "LME:NI1!"]
        tick += REF
        body = json.dumps({"symbols": {"tickers": tick, "query": {"types": []}}, "columns": ["close", "volume", "expiration", "open_interest"]}).encode()
        req = urllib.request.Request("https://scanner.tradingview.com/global/scan", data=body, headers={"User-Agent": UA, "Content-Type": "application/json", "Origin": "https://www.tradingview.com", "Referer": "https://www.tradingview.com/"})
        res = json.loads(urllib.request.urlopen(req, timeout=30).read())["data"]
        by, ref = {}, {}
        for r in res:
            cl, vol, ex, oi = r["d"]
            if r["s"] in REF:
                ref[r["s"]] = cl; continue
            if not cl or not ex: continue
            ex = str(int(ex)); x = f"{ex[:4]}-{ex[4:6]}-{ex[6:]}"
            if x < ist.date().isoformat(): continue
            base = r["s"].split(":")[1][:-5]
            by.setdefault(base, []).append({"x": x, "p": cl, "oi": int(oi or 0), "v": int(vol or 0)})
        day, n = ist.date().isoformat(), 0
        # spot references: IBJA (Indian bullion spot) for gold/silver, world price x USD/INR for the rest
        spots, fxr = {}, ref.get("FX_IDC:USDINR")
        try:
            hb = get("https://ibjarates.com/", timeout=25).decode("utf-8", "replace")
            best = None
            for m in re.finditer(r'data-label="(AM|PM)"><strong>(\d\d)/(\d\d)/(\d{4})</strong></td>(.*?)</tr>', hb, re.S):
                k = (m.group(4) + m.group(3) + m.group(2), m.group(1))
                g = re.search(r'data-label="Gold 995">\s*([\d.]+)', m.group(5)); sv = re.search(r'data-label="Silver 999">\s*([\d.]+)', m.group(5))
                if g and sv and (best is None or k > best[0]): best = (k, float(g.group(1)), float(sv.group(1)))
            if best:
                (dk, ap), g995, s999 = best
                lab = f"IBJA {dk[6:]}/{dk[4:6]} {ap}"
                for sy in ("GOLD", "GOLDM"): spots[sy] = (g995, lab, False)
                for sy in ("SILVER", "SILVERM"): spots[sy] = (s999, lab, False)
        except Exception as e:
            bad("futures:ibja", e)
        else:
            ok("futures:ibja", "ok" if spots else "no rates")
        if fxr:
            for sy, rk, k in [("CRUDEOIL", "NYMEX:CL1!", 1), ("NATURALGAS", "NYMEX:NG1!", 1), ("COPPER", "LME:CA1!", .001), ("ALUMINIUM", "LME:AH1!", .001),
                              ("ZINC", "LME:ZS1!", .001), ("LEAD", "LME:PB1!", .001), ("NICKEL", "LME:NI1!", .001)]:
                if ref.get(rk): spots[sy] = (round(ref[rk] * fxr * k, 2), ("NYMEX" if "NYMEX" in rk else "LME") + " × USD/INR", True)
        for s, name, ch, unit in MCX:
            cs = sorted(by.get(s, []), key=lambda c: c["x"])
            cs = [c for c in cs if c["oi"] > 0 or c["v"] > 0][:4]
            if len(cs) < 2: continue
            b = (cs[1]["p"] - cs[0]["p"]) / cs[0]["p"] * 100  # next vs near: negative = backwardation
            dte = max(1, (date.fromisoformat(cs[0]["x"]) - ist.date()).days)
            act = max(range(len(cs)), key=lambda i: cs[i]["v"])
            o = old.get(s, {}); n += 1
            sp = spots.get(s, (None, None, None))
            out["items"].append({"s": s, "name": name, "t": "com", "ch": ch, "unit": unit, "spot": sp[0], "ssrc": sp[1], "sref": sp[2],
                                 "sb": round((cs[0]["p"] - sp[0]) / sp[0] * 100, 3) if sp[0] else None, "c": cs, "b": round(b, 3), "cv": round(b, 3),
                                 "ann": None, "dte": dte, "act": act, "st": _status(b), "was": o.get("st") if o.get("d") != day else o.get("was"), "d": day,
                                 "h": _hist(old, s, day, b)})
        if not n: raise RuntimeError("no MCX contracts returned")
        out["mcx_ts"] = NOW.isoformat(); ok("futures:mcx", f"{n} commodities")
    except Exception as e:
        bad("futures:mcx", e); out["items"] += keep(("com",))
    _live_futures(out, nse_only=True)
    save("futures.json", out)


# --------------------------------------------------------------------------- economy view (India, US, China, Japan)
ECO_C = {"IN": ("IND", "India"), "US": ("USA", "United States"), "CN": ("CHN", "China"), "JP": ("JPN", "Japan")}
ECO_START = "2016"


def _ym_add(k, n):
    y, m = int(k[:4]), int(k[5:7]) - 1 + n
    return f"{y + m // 12}-{m % 12 + 1:02d}"


def _yoy_m(pts):  # [(YYYY-MM, v)] -> YoY %; a missing year-ago month (e.g. the Oct-2025 US shutdown gap) uses the average of its neighbours
    d = dict(pts)
    def base(k):
        b = _ym_add(k, -12)
        if d.get(b): return d[b]
        a, c = d.get(_ym_add(b, -1)), d.get(_ym_add(b, 1))
        return (a + c) / 2 if a and c else None
    return [(k, round((v / base(k) - 1) * 100, 2)) for k, v in pts if base(k)]


def _fred_m(sid):
    raw = get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={sid}", ua=BOT, timeout=40).decode()
    return [(r[0][:7], float(r[1])) for r in list(csv.reader(io.StringIO(raw)))[1:] if len(r) > 1 and r[1] not in (".", "") and r[0][:4] >= str(int(ECO_START) - 1)]


def _imf_cpi_yoy():
    u = ("https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/CPI/+/IND+CHN+JPN+USA.CPI._T.YOY_PCH_PA_PT.M"
         f"?c%5BTIME_PERIOD%5D=ge:{ECO_START}-01&dimensionAtObservation=TIME_PERIOD")
    d = json.loads(get(u, timeout=60))["data"]
    st = d["structures"][0]["dimensions"]
    sdims, tvals = st["series"], st["observation"][0]["values"]
    ai = [i for i, x in enumerate(sdims) if x["id"] in ("COUNTRY", "REF_AREA")][0]
    out = {}
    for key, ser in d["dataSets"][0]["series"].items():
        iso = sdims[ai]["values"][int(key.split(":")[ai])]["id"]
        pts = []
        for oi, ob in ser["observations"].items():
            t = tvals[int(oi)].get("value") or tvals[int(oi)].get("id")
            if ob[0] is None: continue
            t = t.replace("-M", "-")
            pts.append((t[:7], round(float(ob[0]), 2)))
        out[iso] = sorted(pts)
    return out


def _bis_policy():
    raw = get(f"https://stats.bis.org/api/v2/data/dataflow/BIS/WS_CBPOL/1.0/M.IN+US+CN+JP?startPeriod={ECO_START}-01&format=csv", timeout=60).decode()
    out = {}
    for r in csv.DictReader(io.StringIO(raw)):
        if r.get("OBS_VALUE") not in (None, "", "NaN"):
            out.setdefault(r["REF_AREA"], []).append((r["TIME_PERIOD"][:7], float(r["OBS_VALUE"])))
    return {k: sorted(v) for k, v in out.items()}


def _oecd_gdp():
    u = ("https://sdmx.oecd.org/public/rest/data/OECD.SDD.NAD,DSD_NAMAIN1@DF_QNA_EXPENDITURE_GROWTH_G20,/"
         f"Q.Y.IND+USA+CHN+JPN.S1.S1.B1GQ._Z._Z._Z.PC.L.GY.?startPeriod={ECO_START}-Q1&format=csvfile")
    out = {}
    for r in csv.DictReader(io.StringIO(get(u, timeout=60).decode("utf-8", "replace"))):
        if r.get("OBS_VALUE"): out.setdefault(r["REF_AREA"], []).append((r["TIME_PERIOD"], round(float(r["OBS_VALUE"]), 2)))
    return {k: sorted(v) for k, v in out.items()}


def _imf_weo():
    out = {}
    for ind in ("NGDP_RPCH", "PCPIPCH", "LUR", "GGXWDG_NGDP", "BCA_NGDPD", "GGXCNL_NGDP", "NGDPDPC"):
        v = json.loads(get(f"https://www.imf.org/external/datamapper/api/v1/{ind}/IND/USA/CHN/JPN", timeout=40, ua="Mozilla/5.0 (compatible; MacroLensBot/1.0; +https://github.com/shantanubhoumik66-afk/Macrolens)"))["values"][ind]
        for iso, ys in v.items():
            if iso in ("IND", "USA", "CHN", "JPN"):
                out.setdefault(iso, {})[ind] = sorted((y, round(x, 2)) for y, x in ys.items() if x is not None and y >= ECO_START)
    return out


def fetch_economy():
    prev = load_prev("economy.json")
    try:
        age = (NOW - datetime.fromisoformat(prev["updated"])).total_seconds() / 3600 if prev.get("updated") else 99
    except Exception:
        age = 99
    if prev and (FAST or (age < 0.9 and not FORCE)) and prev.get("v") == 3:
        save("economy.json", prev); return
    E = {"updated": NOW.isoformat(), "v": 3, "countries": {}}
    old = prev.get("countries", {})
    for c, (iso, name) in ECO_C.items():
        E["countries"][c] = {"name": name, "m": {}, "q": {}, "a": {}, "src": {}}

    def put(c, f, k, pts, src):
        if pts:
            E["countries"][c][f][k] = [list(p) for p in pts]; E["countries"][c]["src"][k] = src

    def step(name, fn):
        try:
            fn(); ok("economy:" + name)
        except Exception as e:
            bad("economy:" + name, e)
            for c in E["countries"]:  # keep yesterday's numbers for this source
                for f in ("m", "q", "a"):
                    for k, v in old.get(c, {}).get(f, {}).items():
                        if k not in E["countries"][c][f] and old[c].get("src", {}).get(k, "").startswith(name):
                            E["countries"][c][f][k] = v; E["countries"][c]["src"][k] = old[c]["src"][k]

    def us_fred():
        put("US", "m", "cpi", _yoy_m(_fred_m("CPIAUCSL")), "FRED · BLS CPI-U, YoY")
        put("US", "m", "core", _yoy_m(_fred_m("CPILFESL")), "FRED · BLS core CPI, YoY")
        put("US", "m", "unemp", _fred_m("UNRATE"), "FRED · BLS unemployment rate")
        put("US", "m", "y10", _fred_m("GS10"), "FRED · US 10-year Treasury")
        put("US", "m", "ip", _yoy_m(_fred_m("INDPRO")), "FRED · Fed industrial production, YoY")
        put("US", "m", "fx", _fred_m("TWEXBGSMTH"), "FRED · broad US dollar index")
        put("JP", "m", "unemp", _fred_m("LRUN64TTJPM156S"), "FRED · OECD Japan unemployment rate")
        put("JP", "m", "y10", _fred_m("IRLTLT01JPM156N"), "FRED · OECD Japan 10-year JGB yield")
        for c, sid in (("IN", "EXINUS"), ("CN", "EXCHUS"), ("JP", "EXJPUS")):
            put(c, "m", "fx", _fred_m(sid), f"FRED · Fed H.10 ({sid}), per US$")
        for c, iso in (("IN", "IN"), ("US", "US"), ("CN", "CN"), ("JP", "JP")):
            put(c, "m", "exp", _yoy_m(_fred_m(f"XTEXVA01{iso}M667S")), "FRED · OECD merchandise exports (US$), YoY")
    step("FRED", us_fred)

    def imf_cpi():
        d = _imf_cpi_yoy()
        for c, (iso, _) in ECO_C.items():
            if c != "US": put(c, "m", "cpi", d.get(iso), "IMF CPI · national CPI, YoY")
    step("IMF CPI", imf_cpi)

    def bis():
        d = _bis_policy()
        names = {"IN": "RBI repo rate", "US": "Fed funds target", "CN": "PBoC 1-yr loan prime rate", "JP": "BoJ policy rate"}
        if d.get("US"):  # BIS gives the middle of the Fed's target range; Trading Economics quotes the upper bound
            d["US"] = [(k, round(v + .125, 3)) for k, v in d["US"]]; names["US"] = "Fed funds target (upper bound)"
        for c in ECO_C: put(c, "m", "rate", d.get(c), "BIS · " + names[c])
    step("BIS", bis)

    def india_latest():  # newer official India figures already tracked elsewhere in the app
        cin = E["countries"]["IN"]
        try:
            it = next((x for x in json.load(open(os.path.join(OUT, "data.json")))["items"] if x["id"] == "india_cpi"), None)
        except Exception:
            it = None
        cands = [(MANUAL["india"]["cpi"]["date"][:7], MANUAL["india"]["cpi"]["value"], MANUAL["india"]["cpi"].get("src", "MOSPI"))]
        if it and re.match(r"\d{4}-\d{2}", str(it.get("date", ""))) and it.get("value") is not None:
            cands.append((it["date"][:7], float(it["value"]), "MOSPI (latest release)"))
        k, v, src = max(cands)
        cp = cin["m"].get("cpi")
        if cp and k > cp[-1][0]:
            cp.append([k, v]); cin["src"]["cpi"] += f" · {k} from {src}"
        rp, rbi = cin["m"].get("rate"), MANUAL["rbi"]
        if rp:
            k, last = rp[-1][0], NOW.astimezone(IST).strftime("%Y-%m")
            if rbi["asof"][:7] > k:
                while k < last:
                    k = _ym_add(k, 1)
                    rp.append([k, rbi["repo"]["value"] if k >= rbi["asof"][:7] else rp[-1][1]])
                cin["src"]["rate"] += " · latest from RBI"
    step("India latest", india_latest)

    def oecd():
        d = _oecd_gdp()
        for c, (iso, _) in ECO_C.items(): put(c, "q", "gdp", d.get(iso), "OECD · real GDP growth, YoY")
    step("OECD", oecd)

    def weo():
        d = _imf_weo()
        for c, (iso, _) in ECO_C.items():
            for k, v in d.get(iso, {}).items(): put(c, "a", k, v, "IMF World Economic Outlook")
    step("IMF WEO", weo)

    TE_SLUG = {"IN": "india", "US": "united-states", "CN": "china", "JP": "japan"}
    TE_KEYS = {"GDP Annual Growth Rate": ("gdp", "q"), "Inflation Rate": ("cpi", "m"), "Core Inflation Rate": ("core", "m"), "Interest Rate": ("rate", "m"),
               "Unemployment Rate": ("unemp", "m"), "Industrial Production": ("ip", "m"), "Exports YoY": ("exp", "m"), "Currency": ("fx", "m"),
               "Government Bond 10Y": ("y10", "m"), "Manufacturing PMI": ("pmi", "m")}

    def te_period(ref, f):
        m = re.match(r"([A-Z][a-z]{2})/(\d{2})$", ref or "")
        if not m: return None
        y, mo = 2000 + int(m.group(2)), [x[:3] for x in MONTHS].index(m.group(1)) + 1
        return f"{y}-Q{(mo - 1) // 3 + 1}" if f == "q" else f"{y}-{mo:02d}"

    def te_prev(p):
        if "Q" in p:
            y, q = int(p[:4]), int(p[-1]) - 1
            return f"{y - 1}-Q4" if q == 0 else f"{y}-Q{q}"
        return _ym_add(p, -1)

    PULSE = {"Loan Growth": "loan", "Deposit Growth": "dep", "Interbank Rate": "ib", "Reverse Repo Rate": "rrr", "Cash Reserve Ratio": "crr", "Bank Lending Rate": "blr",
             "Money Supply M3": "m3", "Services PMI": "spmi", "Composite PMI": "cpmi", "Manufacturing PMI": "mpmi", "Car Registrations": "cars", "Total Vehicle Sales": "veh",
             "Electricity Production": "elec", "Steel Production": "steel", "Construction Output": "cons", "Capacity Utilization": "cu", "Business Confidence": "bconf",
             "Consumer Confidence": "cconf", "Retail Sales YoY": "retail", "Producer Prices Change": "wpi", "WPI Fuel YoY": "wpif", "WPI Food Index YoY": "wpifood",
             "Food Inflation": "food", "Inflation Expectations": "infexp", "Inflation Rate": "cpi", "Interest Rate": "repo", "Foreign Direct Investment": "fdi", "Capital Flows": "capf",
             "Remittances": "remit", "External Debt": "extdebt", "Gold Reserves": "gold", "Government Budget Value": "fisc", "Government Revenues": "rev",
             "Fiscal Expenditure": "spend", "Government Debt to GDP": "gdebt", "Industrial Production": "iip", "Manufacturing Production": "mfg"}

    def te_ref(ref):  # "Oct/26" -> 2026-10
        m = re.match(r"([A-Z][a-z]{2})/(\d{2})$", ref or "")
        return f"{2000 + int(m.group(2))}-{[x[:3] for x in MONTHS].index(m.group(1)) + 1:02d}" if m else None

    def te():
        fails = []
        for c, slug in TE_SLUG.items():
            C = E["countries"][c]
            store = old.get(c, {}).get("te", {})  # every value ever read from Trading Economics, kept between runs
            try:
                h = get(f"https://tradingeconomics.com/{slug}/indicators", timeout=30).decode("utf-8", "ignore")
            except Exception as e:
                h = ""; fails.append(f"{slug}: {e}")
            seen = set()
            pulse = old.get(c, {}).get("pulse", {}) if c == "IN" else None
            pseen = set()
            for r in re.findall(r"<tr[^>]*>(.*?)</tr>", h, re.S):
                cells = [re.sub(r"\s+", " ", re.sub(r"<[^>]+>|&nbsp;", " ", x)).strip() for x in re.findall(r"<td[^>]*>(.*?)</td>", r, re.S)]
                if pulse is not None and len(cells) >= 4 and cells[0] in PULSE and cells[0] not in pseen:
                    pseen.add(cells[0])
                    pid, per = PULSE[cells[0]], te_ref(cells[-1])
                    v, pv = fnum(cells[1]), fnum(cells[2])
                    if v is not None and per:
                        x = pulse.setdefault(pid, {"h": {}})
                        x.update({"n": cells[0], "v": v, "p": pv, "u": cells[-2] if len(cells) >= 7 else "", "r": per})
                        x["h"][per] = v
                if len(cells) < 4 or cells[0] not in TE_KEYS or cells[0] in seen: continue
                key, f = TE_KEYS[cells[0]]
                if key == "fx" and c == "US": continue  # TE shows the DXY; the app charts the broad dollar index
                per = te_period(cells[-1], f)
                try: last, prv = fnum(cells[1]), fnum(cells[2])
                except Exception: continue
                if per is None or last is None: continue
                seen.add(cells[0]); d = store.setdefault(key, {})
                d[per] = last
                if prv is not None: d[te_prev(per)] = prv
            for key, d in store.items():
                f = "q" if key == "gdp" else "m"
                ser = dict(map(tuple, C[f].get(key, [])))
                ser.update(d)
                C[f][key] = [[k, v] for k, v in sorted(ser.items())]
                base = C["src"].get(key, "")
                C["src"][key] = "Trading Economics (latest releases)" + (" · earlier history: " + base.split(" · ")[0] if base and not base.startswith("Trading") else "")
            C["te"] = store
            if pulse is not None:
                try:  # India 10-year government bond yield (market page, daily)
                    bp = te_page("india/government-bond-yield")
                    day = NOW.astimezone(IST).date().isoformat()
                    x = pulse.setdefault("y10", {"h": {}})
                    old_v = x.get("v")
                    x.update({"n": "India 10Y bond yield", "v": bp["value"], "p": x["h"].get(sorted(x["h"])[-1]) if x["h"] and sorted(x["h"])[-1] != day else x.get("p", old_v), "u": "percent", "r": day})
                    x["h"][day] = bp["value"]
                except Exception as e:
                    fails.append(f"bond: {e}")
                for x in pulse.values():
                    x["h"] = dict(sorted(x["h"].items())[-60:])
                C["pulse"] = pulse
            time.sleep(1)
        if fails: raise RuntimeError("; ".join(fails))
    step("Trading Economics", te)
    save("economy.json", E)


# --------------------------------------------------------------------------- India trade, current account and forex reserves
def _te_money(t):
    m = re.search(r"(-?)\$?\s*(-?[\d,]*\.?\d+)\s*([TBMK]?)", (t or "").replace(" ", ""))
    if not m or not m.group(2): return None
    v = float(m.group(2).replace(",", "")) * (-1 if m.group(1) else 1)
    return round(v * {"T": 1000, "B": 1, "M": .001, "K": 1e-6, "": 1}[m.group(3)], 4)


def _te_releases(path):
    """Release rows from a Trading Economics page -> [(period, actual, previous)], period YYYY-MM, YYYY-Qn or YYYY-MM-DD."""
    h = get("https://tradingeconomics.com/" + path, timeout=30).decode("utf-8", "ignore")
    out = []
    for r in re.findall(r"<tr[^>]*>(.*?)</tr>", h, re.S):
        if 'id="actual"' not in r: continue
        cell = lambda n: re.sub(r"\s+", " ", re.sub(r"<[^>]+>|&nbsp;", " ", (re.search(r'id="' + n + r'"[^>]*>(.*?)</td>', r, re.S) or [None, ""])[1])).strip()
        a, ref = cell("actual"), cell("reference")
        dt = re.search(r"(20\d\d)-(\d\d)-(\d\d)", r)
        if not a or not dt: continue
        ry, rm = int(dt.group(1)), int(dt.group(2))
        mq, mw, mm = re.match(r"Q([1-4])$", ref), re.match(r"([A-Z][a-z]{2})/(\d{1,2})$", ref), re.match(r"([A-Z][a-z]{2})$", ref)
        if mq:
            q = int(mq.group(1)); per = f"{ry - (1 if q * 3 > rm else 0)}-Q{q}"
        elif mw:
            mo = [x[:3] for x in MONTHS].index(mw.group(1)) + 1; per = f"{ry - (1 if mo > rm else 0)}-{mo:02d}-{int(mw.group(2)):02d}"
        elif mm:
            mo = [x[:3] for x in MONTHS].index(mm.group(1)) + 1; per = f"{ry - (1 if mo > rm else 0)}-{mo:02d}"
        else:
            continue
        out.append((per, _te_money(a), _te_money(cell("previous"))))
    return out


def _te_breakdown(path, n=12):
    h = get("https://tradingeconomics.com/" + path, timeout=30).decode("utf-8", "ignore")
    rows, total, year = [], None, None
    for r in re.findall(r"<tr[^>]*>(.*?)</tr>", h, re.S):
        c = [re.sub(r"\s+", " ", re.sub(r"<[^>]+>|&nbsp;", " ", x)).strip() for x in re.findall(r"<td[^>]*>(.*?)</td>", r, re.S)]
        if len(c) < 3 or not re.match(r"20\d\d$", c[-1]): continue
        v = _te_money(c[1])
        if v is None: continue
        if c[0] == "Total": total, year = v, int(c[-1])
        elif len(rows) < n: rows.append([c[0], v])
    return {"total": total, "year": year, "rows": rows}


def _imf_one(flow, key, start="2015"):
    u = (f"https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/{flow}/+/{key}?c%5BTIME_PERIOD%5D=ge:{start}"
         "&dimensionAtObservation=TIME_PERIOD&attributes=none&measures=all")
    d = json.loads(get(u, timeout=90))["data"]
    tv = d["structures"][0]["dimensions"]["observation"][0]["values"]
    ser = next(iter(d["dataSets"][0]["series"].values()))
    out = []
    for i, o in (ser.get("observations") or {}).items():
        t = tv[int(i)].get("value") or tv[int(i)].get("id")
        if o[0] not in (None, ""): out.append((t.replace("-M", "-"), float(o[0]) / 1e9))
    return sorted(out)


def fetch_trade():
    prev = load_prev("trade.json")
    try:
        age = (NOW - datetime.fromisoformat(prev["updated"])).total_seconds() / 3600 if prev.get("updated") else 99
    except Exception:
        age = 99
    if prev and (FAST or (age < 0.9 and not FORCE)):
        save("trade.json", prev); return
    T = {"updated": NOW.isoformat(), "m": {}, "q": {}, "w": {}, "src": {}, "bd": prev.get("bd", {}), "bd_ts": prev.get("bd_ts")}
    store = prev.get("te", {})  # Trading Economics releases, kept between runs (they override older history)

    def tr(name, fn):
        try:
            fn(); ok("trade:" + name)
        except Exception as e:
            bad("trade:" + name, e)
            for f in ("m", "q", "w"):
                for k, v in prev.get(f, {}).items():
                    if k not in T[f] and prev.get("src", {}).get(k, "").startswith(name): T[f][k] = v; T["src"][k] = prev["src"][k]

    def hist():
        for k, sid in (("exp", "XTEXVA01INM667S"), ("imp", "XTIMVA01INM667S")):
            T["m"][k] = [[p, round(v / 1e9, 3)] for p, v in _fred_m(sid) if p >= "2015"]; T["src"][k] = "FRED · OECD India merchandise trade (US$)"
    tr("FRED", hist)

    def imf():
        T["q"]["ca"] = [[p, round(v, 3)] for p, v in _imf_one("BOP", "IND.NETCD_T.CAB.USD.Q")]; T["src"]["ca"] = "IMF · balance of payments"
        T["q"]["gs"] = [[p, round(v, 3)] for p, v in _imf_one("BOP", "IND.NETCD_T.GS.USD.Q")]; T["src"]["gs"] = "IMF · balance of payments"
        T["m"]["res"] = [[p, round(v, 2)] for p, v in _imf_one("IRFCL", "IND.IRFCLDT1_IRFCL65_USD.S1XS1311.M")]; T["src"]["res"] = "IMF · international reserves (IRFCL)"
    tr("IMF", imf)

    def te():
        fails = []
        for key, f, path in (("exp", "m", "india/exports"), ("imp", "m", "india/imports"), ("bal", "m", "india/balance-of-trade"),
                             ("ca", "q", "india/current-account"), ("res", "w", "india/foreign-exchange-reserves")):
            try:
                rel = _te_releases(path)
            except Exception as e:
                fails.append(f"{path}: {e}"); rel = []
            d = store.setdefault(key, {})
            for per, a, _ in rel:
                if a is not None: d[per] = a
            time.sleep(1)
        for key, d in store.items():
            f = "q" if key == "ca" else "w" if key == "res" else "m"
            ser = dict(map(tuple, T[f].get(key, [])))
            ser.update(d)
            T[f][key] = [[k, v] for k, v in sorted(ser.items())]
            sk = "resw" if f == "w" else key
            T["src"][sk] = "Trading Economics" + (" · earlier history: " + T["src"][sk].split(" · ")[0] if T["src"].get(sk) and not T["src"][sk].startswith("Trading") else "")
        T["te"] = store
        if fails: raise RuntimeError("; ".join(fails))
    tr("Trading Economics", te)
    # trade balance = exports - imports wherever both exist (Trading Economics' own balance figures win)
    ex, im = dict(map(tuple, T["m"].get("exp", []))), dict(map(tuple, T["m"].get("imp", [])))
    bal = {k: round(ex[k] - im[k], 3) for k in ex if k in im}
    bal.update(store.get("bal", {}))
    T["m"]["bal"] = [[k, v] for k, v in sorted(bal.items())]
    if not T["bd_ts"] or (NOW - datetime.fromisoformat(T["bd_ts"])).total_seconds() > 86400:
        try:
            T["bd"] = {k: _te_breakdown("india/" + p) for k, p in (("exp_cat", "exports-by-category"), ("exp_cty", "exports-by-country"),
                                                                  ("imp_cat", "imports-by-category"), ("imp_cty", "imports-by-country"))}
            T["bd_ts"] = NOW.isoformat(); ok("trade:breakdown")
        except Exception as e:
            bad("trade:breakdown", e)
    save("trade.json", T)


MET_TE = {"cu": ("commodity/copper", "Copper"), "al": ("commodity/aluminum", "Aluminium"), "zn": ("commodity/zinc", "Zinc"),
          "ni": ("commodity/nickel", "Nickel"), "pb": ("commodity/lead", "Lead"), "sn": ("commodity/tin", "Tin"),
          "li": ("commodity/lithium", "Lithium carbonate"), "co": ("commodity/cobalt", "Cobalt"),
          "fe": ("commodity/iron-ore", "Iron ore"), "st": ("commodity/steel", "Steel rebar")}
MET_FRED = {"cu": "PCOPPUSDM", "al": "PALUMUSDM", "zn": "PZINCUSDM", "ni": "PNICKUSDM", "pb": "PLEADUSDM", "sn": "PTINUSDM", "fe": "PIORECRUSDM"}
MET_PMI = {"US": "united-states/manufacturing-pmi", "CN": "china/manufacturing-pmi", "EU": "euro-area/manufacturing-pmi",
           "IN": "india/manufacturing-pmi", "JP": "japan/manufacturing-pmi", "CNN": "china/business-confidence"}


# ---------- metal supply-disruption news (5T: mining, smelting/refining, production, exports) ----------
_DIS = "(strike OR flood OR rain OR halt OR shutdown OR outage OR accident OR protest OR \"force majeure\" OR blockade OR suspend OR curtail OR closure OR landslide OR power)"
MNEWS_Q = {
    "cu": ["copper (mine OR smelter OR refinery OR concentrate) " + _DIS, "copper (export OR tariff OR quota OR ban) (Chile OR Peru OR Congo OR Zambia OR Indonesia OR Panama)"],
    "al": ["(aluminium OR aluminum OR alumina OR bauxite) (smelter OR refinery OR mine OR potline) " + _DIS, "(aluminium OR aluminum OR bauxite) (export ban OR sanction OR rationing OR Guinea)", "(aluminium OR aluminum) (Hormuz OR Gulf OR EGA OR Alba OR Rusal OR Chalco OR Hongqiao OR Hindalco OR Nalco OR Vedanta) (halt OR restore OR outage OR cut OR restart OR damage)"],
    "zn": ["zinc (mine OR smelter OR refinery) " + _DIS],
    "ni": ["nickel (mine OR smelter OR ore OR refinery) " + _DIS, "nickel (quota OR RKAB OR export ban OR sanction)"],
    "pb": ["(\"lead smelter\" OR \"lead mine\" OR \"lead-zinc\" OR \"zinc and lead\") " + _DIS],
    "sn": ["tin (mine OR smelter OR mining) " + _DIS],
    "li": ["lithium (mine OR refinery OR lepidolite OR brine) " + _DIS],
    "co": ["cobalt (mine OR export OR quota OR ban OR Congo) " + _DIS]}
MNEWS_METAL = {"cu": r"\bcopper\b", "al": r"\b(alumin(i)?um|alumina|bauxite)\b", "zn": r"\bzinc\b", "ni": r"\bnickel\b",
               "pb": r"\blead[- ](zinc|smelter|mine|concentrate|output|production|refinery)|\bzinc[- ](and[- ])?lead\b|\blead and zinc\b|\blead prices?\b",
               "sn": r"\btin\b", "li": r"\blithium\b", "co": r"\bcobalt\b"}
MNEWS_STAGE = [("smelt", r"smelt|refin|alumina\b|cathode|potline|roaster|processing plant|hpal"), ("mine", r"\bmin(e|es|ing)\b|\bore\b|bauxite|concentrate|\bpit\b|deposit|lepidolite|brine"),
               ("export", r"export|import|tariff|quota|\bban\b|shipment|shipping|\bport\b|sanction|duty|customs|rkab"), ("prod", r"output|production|produc|guidance")]
MNEWS_CAUSE = [("war", r"missile|drone|military|airstrike|air strike|\bwar\b|attack|iranian strike|bomb|shelling"), ("labour", r"strike|union|worker|labou?r|walkout|wage"), ("weather", r"rain|flood|storm|cyclone|typhoon|drought|landslide|monsoon|snow|earthquake|wildfire|weather|mudslide"),
               ("accident", r"accident|collapse|fire\b|explosion|fatal|killed|death|leak|safety|tailings"), ("power", r"power|electricity|energy|blackout|rationing|gas shortage"),
               ("policy", r"\bban\b|quota|tariff|permit|licen[cs]e|royalt|government|regulat|sanction|nationali|rkab|ministry|court"),
               ("unrest", r"protest|blockade|community|roadblock|unrest|conflict|\bwar\b|attack|militia|rebel|clash"), ("tech", r"maintenance|technical|equipment|upgrade|malfunction")]
MNEWS_DOWN = r"halt|suspend|shut|closure|clos(e|es|ed|ing)\b|\bstop|\bcut|curtail|disrupt|outage|force majeure|strike|flood|\bban|block|lower|reduc|delay|declar|\bfall|drop|plung|damage|evacuat|threat|warn|idle|slash"
MNEWS_UP = r"resum\w* (production|operation|output|mining|export|shipment|work|smelting)|(production|operations?|output|exports?|mining|shipments?|smelting) (resum|restart)|restart|reopen|restor|end(s|ed)? (the |a )?strike|strike end|back online|ramp(s|ed)? up|record (output|production)|lift(s|ed)? (the )?(export )?ban|start(s|ed)? production|wage deal|deal (reached|to end)|agreement (reached|to end)"
MNEWS_CTRY = {"Chile": "CL", "Peru": "PE", "Congo": "CD", "DRC": "CD", "Zambia": "ZM", "Indonesia": "ID", "Philippines": "PH", "Australia": "AU", "China": "CN", "Chinese": "CN", "India": "IN",
              "Russia": "RU", "Kazakhstan": "KZ", "Mexico": "MX", "Canada": "CA", "Panama": "PA", "Mongolia": "MN", "Bolivia": "BO", "Argentina": "AR", "Zimbabwe": "ZW", "Guinea": "GN",
              "Brazil": "BR", "United States": "US", "U.S.": "US", "US ": "US", "Iran": "IR", "UAE": "AE", "Emirates": "AE", "Bahrain": "BH", "Saudi": "SA", "Oman": "OM", "Qatar": "QA",
              "Norway": "NO", "Iceland": "IS", "South Africa": "ZA", "New Caledonia": "NC", "Myanmar": "MM", "Korea": "KR", "Japan": "JP", "Germany": "DE", "Belgium": "BE",
              "Netherlands": "NL", "Dutch": "NL", "Chilean": "CL", "Peruvian": "PE", "Indonesian": "ID", "Congolese": "CD", "Australian": "AU", "Canadian": "CA", "Russian": "RU",
              "Zambian": "ZM", "Mexican": "MX", "Brazilian": "BR", "Guinean": "GN", "Philippine": "PH", "Europe": "EU", "EU ": "EU", "Burkina Faso": "BF", "Colombia": "CO", "Thailand": "TH", "Spain": "ES", "Malaysia": "MY", "Vietnam": "VN", "Namibia": "NA", "Tanzania": "TZ", "Ghana": "GH", "Sweden": "SE", "Finland": "FI", "Serbia": "RS", "Ecuador": "EC"}
MNEWS_CO = {"Codelco": "CL", "Escondida": "CL", "El Teniente": "CL", "Antofagasta": "CL", "Collahuasi": "CL", "Grasberg": "ID", "Freeport": "ID", "Kamoa": "CD", "Ivanhoe": "CD",
            "Cobre Panama": "PA", "First Quantum": "PA", "Las Bambas": "PE", "Antamina": "PE", "Southern Copper": "PE", "Cerro Verde": "PE", "Rusal": "RU", "Nornickel": "RU", "Norilsk": "RU",
            "EGA": "AE", "Emirates Global": "AE", "Alba": "BH", "Hindustan Zinc": "IN", "Vedanta": "IN", "Hindalco": "IN", "Nalco": "IN", "Hindustan Copper": "IN", "Korea Zinc": "KR",
            "Nyrstar": "BE", "Chalco": "CN", "Hongqiao": "CN", "Tsingshan": "ID", "Weda Bay": "ID", "Morowali": "ID", "Oyu Tolgoi": "MN", "Mutanda": "CD", "Tenke": "CD", "Mopani": "ZM",
            "Konkola": "ZM", "Glencore": "", "BHP": "", "Rio Tinto": "", "Anglo American": "", "Teck": "", "Vale": "", "Boliden": "SE", "Trafigura": "", "Pilbara": "AU", "Albemarle": "",
            "SQM": "CL", "CATL": "CN", "Yichun": "CN", "Jiangxi Copper": "CN", "Zijin": "CN", "Alcoa": "", "South32": "", "Century Aluminum": "US", "Highland Valley": "CA", "Aurubis": "DE", "Budel": "NL", "Kakula": "CD", "Mount Isa": "AU", "Olympic Dam": "AU", "Simandou": "GN", "Bauxite Hills": "AU"}


_MRX = {k: re.compile(v, re.I) for k, v in MNEWS_METAL.items()}


def mnews_classify(title):
    """Is this headline about a physical supply problem (or its end) for a metal? Returns tags or None."""
    ms = [x for x, r in _MRX.items() if r.search(title)]
    if not ms: return None  # the metal must be named in the headline
    if re.search(r"\bprice|futures|\bETF|stocks? to (buy|watch)|shares (rise|fall|jump)|rall(y|ies)|outlook|forecast|week ahead", title, re.I) and not re.search(r"strike|flood|halt|ban|shut|suspend|outage|disrupt|force majeure|blockade|accident|quota", title, re.I):
        return None  # price commentary, not a supply event
    st = next((a for a, r in MNEWS_STAGE if re.search(r, title, re.I)), None)
    ca = next((a for a, r in MNEWS_CAUSE if re.search(r, title, re.I)), None)
    d = 1 if re.search(MNEWS_UP, title, re.I) else (-1 if re.search(MNEWS_DOWN, title, re.I) else 0)
    if d == 0 and ca not in ("labour", "weather", "accident", "power", "war", "unrest"): return None
    if not st and not ca: return None
    cc = sorted({c for n_, c in MNEWS_CTRY.items() if re.search(r"(?<![A-Za-z])" + re.escape(n_.strip()) + r"(?![a-z])", title)})
    co = next((n_ for n_ in MNEWS_CO if re.search(r"(?<![A-Za-z])" + re.escape(n_) + r"(?![a-z])", title)), None)
    if co and MNEWS_CO[co] and MNEWS_CO[co] not in cc: cc.append(MNEWS_CO[co])
    return {"m": ms, "st": st or "prod", "ca": ca, "d": d, "cc": cc, "co": co}


def fetch_metal_news(M):
    old = {}
    for x in M.get("news", []):  # re-check kept headlines with the current rules
        c = mnews_classify(x["t"]) if (NOW - datetime.fromisoformat(x["ts"])).days <= 21 else None
        if c: x.update(c); old[x["k"]] = x
    n_ok = 0
    for m, qs in MNEWS_Q.items():
        for q in qs:
            try:
                url = "https://news.google.com/rss/search?" + urllib.parse.urlencode({"q": q + " when:14d", "hl": "en-IN", "gl": "IN", "ceid": "IN:en"})
                for title, link, src, ts in parse_rss(get(url, tries=1)):
                    if src and title.endswith(" - " + src): title = title[: -len(src) - 3]
                    k = re.sub(r"[^a-z0-9]", "", title.lower())[:90]
                    if not k or not link.startswith("http"): continue
                    c = mnews_classify(title)
                    if not c: continue
                    it = old.get(k) or {"k": k, "t": title, "u": link, "s": src or "News", "ts": ts}
                    c["m"] = sorted(set(it.get("m", [])) | set(c["m"])); it.update(c)
                    old[k] = it
                n_ok += 1
            except Exception as e:
                bad("metals:news " + m, e)
            time.sleep(.5)
    items = sorted(old.values(), key=lambda x: x["ts"], reverse=True)
    keep, cnt = [], {}
    for x in items:
        if all(cnt.get(m, 0) >= 45 for m in x["m"]): continue
        for m in x["m"]: cnt[m] = cnt.get(m, 0) + 1
        keep.append(x)
    M["news"] = keep; M["news_ts"] = NOW.isoformat()
    ok("metals:news", f"{len(keep)} supply headlines from {n_ok} searches")


# ---------- key releases by country (Economy → Data status): previous, current, next release ----------
KR_IND = [("mpmi", "manufacturing-pmi"), ("spmi", "services-pmi"), ("jobs", {"US": "non-farm-payrolls", "*": "unemployment-rate"}), ("cpi", "consumer-price-index-cpi"),
          ("core_mom", "core-inflation-rate-mom"), ("core_yoy", "core-inflation-rate"), ("infl_mom", "inflation-rate-mom"), ("infl_yoy", "inflation-cpi"),
          ("gdp", {"IN": "gdp-growth-annual", "*": "gdp-growth"}), ("rate", "interest-rate"), ("cars", {"US": "total-vehicle-sales", "*": "car-registrations"})]
KR_C = {"IN": "india", "US": "united-states", "CN": "china", "JP": "japan"}
KR_SIB = {"cpi": "infl_yoy", "core_mom": "core_yoy", "core_yoy": "infl_yoy", "infl_mom": "infl_yoy"}  # released together


def _bizday(y, m, n):  # n-th weekday of a month
    d, k = date(y, m, 1), 0
    while True:
        if d.weekday() < 5:
            k += 1
            if k == n: return d
        d += timedelta(days=1)


def _kr_estimate(key, c, per, rel=None):
    """Next release when the page has no calendar row: rule of thumb from the usual schedule (marked approximate)."""
    if rel and key not in ("mpmi", "spmi", "cars", "rate"):  # same day next month (quarterly: +3 months)
        t = datetime.fromisoformat(rel); q = bool(per and ("Q" in per or key == "gdp")); n = 3 if q else 1
        while t <= NOW:
            mo = t.month - 1 + n; y = t.year + mo // 12; mo = mo % 12 + 1
            t = t.replace(year=y, month=mo, day=min(t.day, 28))
        return t.isoformat()
    if not per or len(per) < 7 or "Q" in per: return None
    y, m = int(per[:4]), int(per[5:7]); y2, m2 = (y + (m == 12), m % 12 + 1)  # month after the reference month = release month of the latest figure
    y3, m3 = (y2 + (m2 == 12), m2 % 12 + 1)  # the next figure comes out one month later
    if key == "mpmi": d = _bizday(y3, m3, 1)
    elif key == "spmi": d = _bizday(y3, m3, 3)
    elif key == "cars": d = date(y3, m3, {"IN": 7, "CN": 10, "JP": 1}.get(c, 3))
    else: return None
    return datetime(d.year, d.month, d.day, 5, 0, tzinfo=timezone.utc).isoformat()


def fetch_keyrel():
    prev = load_prev("keyrel.json") or {}
    K = {"updated": NOW.isoformat(), "c": prev.get("c", {})}
    n_chk = n_fail = 0
    for c, slug in KR_C.items():
        rows = K["c"].setdefault(c, {})
        for key, pg in KR_IND:
            path = slug + "/" + (pg if isinstance(pg, str) else pg.get(c, pg["*"]))
            r0 = rows.get(key) or {}
            due = FORCE or not r0.get("chk") or (NOW - datetime.fromisoformat(r0["chk"])).total_seconds() > 6 * 3600
            nx = r0.get("next")
            if nx and not due:
                ts = datetime.fromisoformat(nx)
                due = ts - timedelta(minutes=2) <= NOW <= ts + timedelta(days=2) and (NOW - datetime.fromisoformat(r0["chk"])).total_seconds() > 150
            if not due: continue
            if FAST and not (nx and datetime.fromisoformat(nx) - timedelta(minutes=2) <= NOW <= datetime.fromisoformat(nx) + timedelta(days=2)): continue
            n_chk += 1
            try:
                try:
                    r = te_rel(path)
                    row = {"v": r["value"], "vt": r["value_txt"], "p": r["prev"], "pt": r["prev_txt"], "per": r["date"], "rel": r.get("rel"), "next": r.get("next"),
                           "fc": r.get("fc_next") or "", "est": False}
                except Exception:
                    r = te_page(path)
                    row = {"v": r["value"], "vt": None, "p": r["prev"], "pt": None, "per": r["ref"], "rel": None, "next": None, "fc": "", "est": True}
                row.update({"url": "https://tradingeconomics.com/" + path, "chk": NOW.isoformat()})
                if r0.get("v") is not None and (r0.get("v") != row["v"] or r0.get("per") != row["per"]):
                    row["chg"] = NOW.isoformat()  # a new figure arrived
                else:
                    row["chg"] = r0.get("chg")
                rows[key] = row
            except Exception as e:
                n_fail += 1
                if r0: r0["chk"] = NOW.isoformat()
                else: rows[key] = {"na": True, "chk": NOW.isoformat(), "url": "https://tradingeconomics.com/" + path}
            time.sleep(.6)
        for key, row in rows.items():  # fill missing next-release dates
            if row.get("na") or (row.get("next") and not row.get("nest")): continue
            sib = rows.get(KR_SIB.get(key, ""), {})
            if sib.get("next") and not sib.get("nest"): row["next"], row["nest"] = sib["next"], False
            else:
                e = _kr_estimate(key, c, row.get("per"), row.get("rel"))
                if e: row["next"], row["nest"] = e, True
    save("keyrel.json", K)
    ok("keyrel", f"{n_chk} checked, {n_fail} unavailable")


# ---------- charts for the Today tab (server copy; the live helper's /chart route is faster and covers any stock) ----------
CHART_SYMS = ["^NSEI", "^NSEBANK", "^BSESN", "GC=F", "^IXIC", "DX-Y.NYB", "^TNX", "SI=F", "CL=F"]


def _yahoo_chart(sym, rg, iv):
    u = f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(sym)}?range={'5d' if rg == '1d' else rg}&interval={iv}"
    res = json.loads(get(u, timeout=20, tries=1))["chart"]["result"][0]
    q, t, m = res["indicators"]["quote"][0], res.get("timestamp") or [], res["meta"]
    rows = [[t[i], q["open"][i], q["high"][i], q["low"][i], q["close"][i]] for i in range(len(t)) if q.get("close") and q["close"][i] is not None]
    rows = [[r[0]] + [round(x, 4) if x is not None else None for x in r[1:]] for r in rows]
    prev = m.get("chartPreviousClose")
    if rg == "1d" and rows:
        off = m.get("gmtoffset") or 0
        day = lambda x: datetime.fromtimestamp(x + off, timezone.utc).date()
        last = day(rows[-1][0]); keep = [r for r in rows if day(r[0]) == last]
        if len(rows) > len(keep): prev = rows[len(rows) - len(keep) - 1][4]
        rows = keep
    return {"ok": True, "s": sym, "r": rg, "ts": NOW.isoformat(), "name": m.get("longName") or m.get("shortName") or sym, "cur": m.get("currency"),
            "tz": m.get("exchangeTimezoneName"), "price": m.get("regularMarketPrice"), "prev": prev, "rows": rows}


def fetch_charts():
    prev = load_prev("charts.json") or {}
    C = {"updated": NOW.isoformat(), "c": prev.get("c", {})}
    nf = 0
    for s_ in CHART_SYMS:
        for rg, iv in (("1d", "5m"), ("6mo", "1d")):
            k = s_ + "|" + rg
            if rg == "6mo" and k in C["c"] and (NOW - datetime.fromisoformat(C["c"][k]["ts"])).total_seconds() < 6 * 3600 and not FORCE: continue
            try:
                C["c"][k] = _yahoo_chart(s_, rg, iv)
            except Exception as e:
                nf += 1
            time.sleep(.3)
    save("charts.json", C)
    (bad if nf > 6 else ok)("charts", f"{len(CHART_SYMS) * 2 - nf} chart series")


def fetch_metals():
    prev = load_prev("metals.json")
    try:
        age = (NOW - datetime.fromisoformat(prev["updated"])).total_seconds() / 3600 if prev.get("updated") else 99
    except Exception:
        age = 99
    M = {"updated": NOW.isoformat(), "px": prev.get("px", {}), "hist": prev.get("hist", {}), "mon": prev.get("mon", {}),
         "pmi": prev.get("pmi", {}), "pmih": prev.get("pmih", {}), "cons": prev.get("cons", {}), "cnh": prev.get("cnh", {}),
         "world": prev.get("world", {}), "slow_ts": prev.get("slow_ts"), "news": prev.get("news", []), "news_ts": prev.get("news_ts")}
    if prev and FAST:
        save("metals.json", prev); return

    def live():  # Trading Economics spot/benchmark prices: every run (hourly, more often around releases)
        fails = []
        for k, (path, name) in MET_TE.items():
            try:
                r = te_page(path)
                t = r["text"]; um = re.search(r"\b(USD|CNY)/(T|Lbs|MT|DMT)\b", t); cur, u = (um.group(1), um.group(2)) if um else ("USD", "T")
                ch = re.search(r"(up|down) (\d+\.?\d*)%", t)
                dm = re.search(r"on (" + "|".join(MONTHS) + r") (\d{1,2}), (20\d\d)", t)
                d = date(int(dm.group(3)), MONTHS.index(dm.group(1)) + 1, int(dm.group(2))).isoformat() if dm else NOW.date().isoformat()
                v = r["value"]; per_t = v * 2204.62 if u == "Lbs" else v
                M["px"][k] = {"v": v, "unit": f"{cur}/{u}", "t": round(per_t, 2), "cur": cur, "chg": (float(ch.group(2)) * (1 if ch.group(1) == "up" else -1)) if ch else None,
                              "d": d, "url": r["url"], "name": name}
                h = dict(map(tuple, M["hist"].get(k, []))); h[d] = round(per_t, 2)
                M["hist"][k] = [[a, b] for a, b in sorted(h.items())][-260:]
            except Exception as e:
                fails.append(f"{k}: {e}")
            time.sleep(.6)
        if len(fails) > 4: raise RuntimeError("; ".join(fails))
    try:
        live(); ok("metals:prices")
    except Exception as e:
        bad("metals:prices", e)

    if not prev or age >= 0.9 or FORCE or not M.get("news"):
        try:
            fetch_metal_news(M)
        except Exception as e:
            bad("metals:news", e)
    if not prev or age >= 0.9 or FORCE:
        def pmis():
            for c, path in MET_PMI.items():
                try:
                    r = te_page(path)
                    M["pmi"][c] = {"v": r["value"], "p": r["prev"], "ref": r["ref"], "url": r["url"]}
                    h = M["pmih"].setdefault(c, {})
                    if r["ref"]:
                        h[r["ref"]] = r["value"]
                        if r["prev"] is not None and len(r["ref"]) == 7: h.setdefault(_ym_add(r["ref"], -1), r["prev"])
                except Exception as e:
                    bad("metals:pmi " + c, e)
                time.sleep(.6)
            ok("metals:pmi")
        pmis()
        def china():
            for k, path in (("fai", "china/fixed-asset-investment"), ("house", "china/housing-index")):
                r = te_page(path)
                if re.search(r"(decreased|fell|dropped|declined) by", r["text"]) and r["value"] > 0: r["value"] = -r["value"]
                M["cons"]["cn_" + k] = {"v": r["value"], "p": r["prev"], "ref": r["ref"], "url": r["url"], "text": r["text"]}
                h = M["cnh"].setdefault(k, {})
                if r["ref"]: h[r["ref"]] = r["value"]
                time.sleep(.6)
        try:
            china(); ok("metals:china construction")
        except Exception as e:
            bad("metals:china construction", e)
    # slow series (monthly IMF prices, US construction, world growth): twice a day
    if not M["slow_ts"] or (NOW - datetime.fromisoformat(M["slow_ts"])).total_seconds() > 43200 or FORCE:
        try:
            for k, sid in MET_FRED.items():
                M["mon"][k] = [[p, round(v, 2)] for p, v in _fred_m(sid) if p >= "2015"]
            for k, sid in (("houst", "HOUST"), ("ttlcons", "TTLCONS")):
                M["cons"][k] = [[p, round(v / (1000 if k == "ttlcons" else 1), 1)] for p, v in _fred_m(sid) if p >= "2015"]
            ok("metals:FRED")
        except Exception as e:
            bad("metals:FRED", e)
        try:
            for ind in ("NGDP_RPCH", "PCPIPCH"):
                v = json.loads(get(f"https://www.imf.org/external/datamapper/api/v1/{ind}/WEOWORLD/ADVEC/OEMDC", timeout=40, ua="Mozilla/5.0 (compatible; MacroLensBot/1.0)"))["values"][ind]
                M["world"][ind] = {g: sorted((y, round(x, 2)) for y, x in ys.items() if x is not None and "2015" <= y <= str(NOW.year + 3)) for g, ys in v.items() if g in ("WEOWORLD", "ADVEC", "OEMDC")}
            ok("metals:IMF world")
            M["slow_ts"] = NOW.isoformat()
        except Exception as e:
            bad("metals:IMF world", e)
    save("metals.json", M)


if __name__ == "__main__":
    if FUT_ONLY:  # 5-minute market-hours run: refresh futures prices only, republish everything else as it is
        keep = {fn: load_prev(fn) for fn in ("prices.json", "data.json", "calendar.json", "news.json", "economy.json", "trade.json", "metals.json", "keyrel.json", "status.json")}
        if all(keep.values()):
            for fn, v in keep.items():
                if fn != "status.json": save(fn, v)
            fetch_futures()
            try:
                fetch_charts()
            except Exception as e:
                bad("charts", e)
            st = keep["status.json"]; st.setdefault("sources", {}).update(STATUS); save("status.json", st)
            print("done: futures live refresh"); sys.exit(0)
        FUT_ONLY = False
    prices = fetch_prices()
    data = fetch_data()
    build_calendar(data)
    fetch_news()
    fetch_futures()
    fetch_economy()
    fetch_trade()
    fetch_metals()
    try:
        fetch_keyrel()
    except Exception as e:
        bad("keyrel", e)
    try:
        fetch_charts()
    except Exception as e:
        bad("charts", e)
    if FAST:
        st = load_prev("status.json").get("sources", {}); st.update(STATUS); STATUS.clear(); STATUS.update(st)
    save("status.json", {"updated": NOW.isoformat(), "sources": STATUS, "fast": FAST})
    good = sum(1 for s in STATUS.values() if s["ok"])
    print(f"done: {good}/{len(STATUS)} sources ok")
