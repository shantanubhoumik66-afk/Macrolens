"""Release watcher: during the hours when economic data is usually published, check Trading Economics
every 1-2 minutes and, as soon as any figure changes, start the main update so the app shows it within minutes.

Runs from .github/workflows/watch.yml. Uses only the Python standard library."""
import datetime as dt, os, re, subprocess, sys, time, urllib.request

UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
# (start, end) in UTC minutes of the day -> which country pages to watch and how often (seconds)
WINDOWS = [
    ((4 * 60 + 20, 5 * 60 + 40), ["india"], 75, "India morning (PMI 10:30, RBI 10:00 IST)"),
    ((6 * 60 + 10, 7 * 60 + 30), ["india"], 90, "India noon (WPI 12:00 IST)"),
    ((9 * 60 + 25, 13 * 60 + 5), ["india"], 75, "India afternoon (CPI, IIP, GDP, trade, fiscal 4-6 pm IST)"),
    ((13 * 60 + 10, 15 * 60 + 40), ["united-states"], 75, "US (CPI, jobs, retail, ISM 6:30-9:30 pm IST)"),
    ((18 * 60 + 40, 19 * 60 + 50), ["united-states"], 90, "Fed decision (00:30 IST)"),
    ((1 * 60 + 10, 2 * 60 + 40), ["china"], 90, "China (7:00-8:00 IST)"),
    ((23 * 60 + 15, 24 * 60), ["japan"], 90, "Japan (5:00 IST)"),
]
NAMES = {"GDP Annual Growth Rate", "GDP Growth Rate", "Inflation Rate", "Core Inflation Rate", "Interest Rate", "Unemployment Rate", "Industrial Production",
         "Manufacturing PMI", "Services PMI", "Composite PMI", "Balance of Trade", "Exports", "Imports", "Current Account", "Foreign Exchange Reserves",
         "Producer Prices Change", "Food Inflation", "Loan Growth", "Deposit Growth", "Government Budget Value", "Non Farm Payrolls", "Retail Sales YoY",
         "Business Confidence", "Consumer Confidence", "Wholesale Prices YoY", "Foreign Direct Investment", "Exports YoY", "Infrastructure Output"}


def snap(country):
    req = urllib.request.Request(f"https://tradingeconomics.com/{country}/indicators", headers={"User-Agent": UA})
    h = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "ignore")
    out = {}
    for r in re.findall(r"<tr[^>]*>(.*?)</tr>", h, re.S):
        c = [re.sub(r"\s+", " ", re.sub(r"<[^>]+>|&nbsp;", " ", x)).strip() for x in re.findall(r"<td[^>]*>(.*?)</td>", r, re.S)]
        if len(c) >= 4 and c[0] in NAMES and c[0] not in out:
            out[c[0]] = (c[1], c[-1])  # latest value and its reference period
    return out


def trigger(why):
    print("TRIGGER:", why, flush=True)
    r = subprocess.run(["gh", "workflow", "run", "update.yml", "-R", os.environ["GITHUB_REPOSITORY"]], capture_output=True, text=True)
    print(r.stdout, r.stderr, flush=True)


def main():
    if os.environ.get("WATCH_TEST") == "1":  # started by hand: check the page reads, then start one update
        for c in ("india", "united-states", "china", "japan"):
            print("read", c, len(snap(c)), "indicators", flush=True)
        trigger("manual self-test"); return
    now = dt.datetime.now(dt.timezone.utc)
    m = now.hour * 60 + now.minute
    win = next((w for w in WINDOWS if w[0][0] - 5 <= m < w[0][1]), None)
    if not win:
        print("no release window now"); return
    (s, e), countries, every, name = win
    end = now.replace(hour=0, minute=0, second=0, microsecond=0) + dt.timedelta(minutes=e)
    print("watching:", name, "until", end.isoformat(), flush=True)
    base = {}
    for c in countries:
        try: base[c] = snap(c)
        except Exception as ex: print("first read failed", c, ex); base[c] = {}
    last_trigger = 0
    while dt.datetime.now(dt.timezone.utc) < end:
        time.sleep(every)
        for c in countries:
            try:
                cur = snap(c)
            except Exception as ex:
                print("read failed", c, ex, flush=True); continue
            changed = [f"{c}: {k} {base[c].get(k, ('—', ''))[0]} -> {v[0]} ({v[1]})" for k, v in cur.items() if base[c].get(k) and base[c][k] != v]
            if changed:
                print("CHANGED", changed, flush=True)
                if time.time() - last_trigger > 150:
                    trigger("; ".join(changed)); last_trigger = time.time()
                base[c] = cur


if __name__ == "__main__":
    main()
