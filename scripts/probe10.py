import urllib.parse
import json,urllib.request,time
UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36"
def g(u):
    r=urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":UA}),timeout=25); return r.status,dict(r.headers),r.read()
for u in ["https://macrolens-live.shantanubhoumik66.workers.dev/quote?t=NSE:RELIANCE","https://macrolens-live.shantanubhoumik66.workers.dev/"]:
    try: s,h,b=g(u); print("W",u,s,b[:300])
    except Exception as e: print("WE",u,e)
for s in ["^NSEI","RELIANCE.NS","GC=F","^IXIC","DX-Y.NYB","^TNX","^NSEBANK"]:
    try:
        st,h,b=g(f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(s)}?range=1d&interval=5m")
        d=json.loads(b)["chart"]["result"][0]; m=d["meta"]; c=d["indicators"]["quote"][0]["close"]
        print("Y",s,st,m.get("regularMarketPrice"),m.get("exchangeTimezoneName"),len(d.get("timestamp") or []),c[-3:] if c else None)
    except Exception as e: print("YE",s,e)
