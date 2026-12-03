import urllib.request,json,time
d=json.loads(urllib.request.urlopen(f"https://shantanubhoumik66-afk.github.io/Macrolens/data/economy.json?t={int(time.time())}",timeout=20).read())
print("LIVE",d.get("v"),d["updated"],d["countries"]["IN"]["q"]["gdp"][-2:],d["countries"]["US"]["m"]["rate"][-2:])
