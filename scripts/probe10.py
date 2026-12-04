import urllib.request,json,time
t=int(time.time())
d=json.loads(urllib.request.urlopen(f"https://shantanubhoumik66-afk.github.io/Macrolens/data/data.json?t={t}",timeout=20).read())
print("D",[(x["id"],x["value"],x.get("prev"),x["date"],x.get("src")) for x in d["items"] if x["id"] in ("us_nfp","us_unrate","us_cpi","us_claims","fed_funds","us_gdp")])
c=json.loads(urllib.request.urlopen(f"https://shantanubhoumik66-afk.github.io/Macrolens/data/calendar.json?t={t}",timeout=20).read())
ev=c.get("events",c if isinstance(c,list) else [])
for e in ev:
    if e.get("id")=="us_nfp" and e.get("ts","")[:10]>="2026-12-01": print("E",{k:e.get(k) for k in ("ts","actual","prev","pending","src","act_exact")}); break
s=json.loads(urllib.request.urlopen(f"https://shantanubhoumik66-afk.github.io/Macrolens/data/status.json?t={t}",timeout=20).read())
print("BAD",[k for k,v in s["sources"].items() if not v["ok"]])
