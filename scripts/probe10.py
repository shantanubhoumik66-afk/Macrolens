import urllib.request,json,time
t=int(time.time())
d=json.loads(urllib.request.urlopen(f"https://shantanubhoumik66-afk.github.io/Macrolens/data/data.json?t={t}",timeout=20).read())
print("LIVE",[(x["id"],x["value"],x["prev"],x["date"]) for x in d["items"] if x["id"].startswith("rbi_")])
e=json.loads(urllib.request.urlopen(f"https://shantanubhoumik66-afk.github.io/Macrolens/data/economy.json?t={t}",timeout=20).read())
print("ECO",e["countries"]["IN"]["m"]["rate"][-3:], e["countries"]["IN"].get("pulse",{}).get("repo"))
